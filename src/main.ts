import '@fontsource/orbitron/latin-700.css'
import '@fontsource/orbitron/latin-900.css'
import '@fontsource/baloo-2/latin-600.css'
import '@fontsource/baloo-2/latin-800.css'
import '@fontsource/baloo-2/latin-ext-600.css'
import '@fontsource/baloo-2/latin-ext-800.css'
import { mount } from 'svelte'
import App from './App.svelte'
import './app.css'

// A canvas does not trigger the loading of fonts, so load them up front.
for (const font of ['700 1em Orbitron', '900 1em Orbitron', '800 1em "Baloo 2"']) void document.fonts.load(font)

mount(App, { target: document.getElementById('app')! })
