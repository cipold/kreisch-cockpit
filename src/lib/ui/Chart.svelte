<script lang="ts">
  import { onMount } from 'svelte'
  import uPlot from 'uplot'
  import 'uplot/dist/uPlot.min.css'
  import { COLORS } from './canvas'

  interface Props {
    title: string
    color: string
    xRange: [number, number]
    yRange: [number, number]
    unit: string
    /** Draws thresholds and markers over the chart. */
    overlay?: (chart: uPlot) => void
    onpick?: (x: number) => void
  }
  let { title, color, xRange, yRange, unit, overlay, onpick }: Props = $props()

  let element: HTMLDivElement
  let chart: uPlot | undefined

  export function setData(x: number[], y: (number | null)[]) {
    chart?.setData([x, y])
  }

  // Not an $effect: the ranges change with every picture and must not rebuild the chart.
  onMount(() => {
    const axis = { stroke: COLORS.muted, grid: { stroke: COLORS.track, width: 1 }, ticks: { stroke: COLORS.track }, font: '12px sans-serif' }
    const created = new uPlot(
      {
        width: element.clientWidth,
        height: element.clientHeight,
        legend: { show: false },
        cursor: { drag: { x: false, y: false }, points: { show: false } },
        scales: { x: { time: false, range: () => xRange }, y: { range: () => yRange } },
        axes: [
          { ...axis, values: (_, values) => values.map(String) },
          { ...axis, size: 60, values: (_, values) => values.map((value) => `${value} ${unit}`) },
        ],
        series: [{}, { stroke: color, width: 2, points: { show: false } }],
        hooks: { draw: [(self) => overlay?.(self)] },
      },
      [[], []],
      element,
    )
    chart = created
    const observer = new ResizeObserver(() => created.setSize({ width: element.clientWidth, height: element.clientHeight }))
    observer.observe(element)
    return () => {
      observer.disconnect()
      created.destroy()
      chart = undefined
    }
  })

  function pick(event: PointerEvent) {
    if (!chart || !onpick || (event.type === 'pointermove' && event.buttons === 0)) return
    onpick(chart.posToVal(event.clientX - chart.over.getBoundingClientRect().left, 'x'))
  }
</script>

<div class="frame">
  <h3 style:color>{title}</h3>
  <div class="chart" data-testid="chart" bind:this={element} role="presentation" onpointerdown={pick} onpointermove={pick}></div>
</div>

<style>
  .frame {
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
    padding: 0.5rem 0.8rem;
    border-radius: 1rem;
    background: var(--panel);
  }
  h3 {
    margin: 0;
    font-size: 1.2rem;
  }
  .chart {
    flex: 1;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }
</style>
