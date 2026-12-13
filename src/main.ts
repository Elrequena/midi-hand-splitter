import './style.css'
import { splitHandsWithAi } from './ai/splitHandsWithAi.ts'
import { getMissingEnvVars } from './ai/firebase.ts'
import { downloadHandsJson, downloadSplitMidi } from './midi/exportMidi.ts'
import { parseMidiFile } from './midi/parseMidi.ts'
import { rebuildHands } from './midi/rebuildHands.ts'
import { renderApp, type AppState } from './ui/renderApp.ts'

const root = document.querySelector<HTMLDivElement>('#app')!
const state: AppState = { parsed: null, result: null, loading: false, error: null, jsonView: 'pretty', jsonSource: 'input', search: '' }

const render = () => renderApp(root, state, handlers)

const handlers = {
  async onFile(file: File) {
    state.parsed = null
    state.result = null
    state.error = null
    state.jsonSource = 'input'
    try {
      state.parsed = await parseMidiFile(file)
    } catch (e) {
      state.error = e instanceof Error ? e.message : String(e)
    }
    render()
  },
  async onSplit() {
    if (!state.parsed || state.loading) return
    const missing = getMissingEnvVars()
    if (missing.length) {
      state.error = `Faltan variables de entorno en .env: ${missing.join(', ')}.`
      render()
      return
    }
    state.loading = true
    state.error = null
    state.result = null
    render()
    try {
      const ids = await splitHandsWithAi(state.parsed.payload)
      state.result = rebuildHands(state.parsed.notes, ids)
    } catch (e) {
      state.error = e instanceof Error ? e.message : String(e)
    } finally {
      state.loading = false
      render()
    }
  },
  onJsonView(v: 'compact' | 'pretty') {
    state.jsonView = v
    render()
  },
  onJsonSource(v: 'input' | 'result') {
    state.jsonSource = v
    render()
  },
  onSearch(q: string) {
    state.search = q
  },
  onDownloadJson(compact: boolean) {
    if (state.parsed && state.result) downloadHandsJson(state.parsed.fileName, state.result, compact)
  },
  onDownloadMidi() {
    if (state.parsed && state.result) downloadSplitMidi(state.parsed.fileName, state.parsed.header, state.result)
  },
}

render()
