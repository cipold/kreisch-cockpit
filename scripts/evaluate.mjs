// Runs scripts/evaluate.ts with Vite, so that it can import the code of the app.
import { runnerImport } from 'vite'

const { module } = await runnerImport(new URL('./evaluate.ts', import.meta.url).pathname)
module.evaluate(process.argv.slice(2))
