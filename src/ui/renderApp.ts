import type { ParsedMidi, SeparatedHandsResult } from '../types/midi.ts'

export interface AppState {
  parsed: ParsedMidi | null
  result: SeparatedHandsResult | null
  loading: boolean
  error: string | null
  jsonView: 'compact' | 'pretty'
  jsonSource: 'input' | 'result'
  search: string
}

export interface AppHandlers {
  onFile: (file: File) => void
  onSplit: () => void
  onJsonView: (v: 'compact' | 'pretty') => void
  onJsonSource: (v: 'input' | 'result') => void
  onSearch: (q: string) => void
  onDownloadJson: (compact: boolean) => void
  onDownloadMidi: () => void
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function renderApp(root: HTMLElement, state: AppState, h: AppHandlers) {
  const { parsed, result, loading, error } = state
  const bytes = parsed ? new TextEncoder().encode(parsed.payloadJson).length : 0

  root.innerHTML = `
  <main class="container">
    <header>
      <h1>MIDI Hand Splitter</h1>
      <p class="muted">El MIDI se procesa localmente en tu navegador; solo un JSON compacto de notas se envía a la IA para separar las manos.</p>
    </header>

    <div class="dropzone" id="dropzone" tabindex="0" role="button" aria-label="Seleccionar archivo MIDI">
      <p><strong>Arrastra un archivo .mid / .midi</strong> o haz clic para seleccionarlo</p>
      <p class="muted small">Se procesa un archivo a la vez; uno nuevo reemplaza al anterior.</p>
      <input type="file" id="fileInput" accept=".mid,.midi" hidden />
    </div>

    ${error ? `<div class="card error" role="alert">${esc(error)}</div>` : ''}

    ${
      parsed
        ? `
    <section class="card">
      <div class="viewer-head">
        <h2>Visor JSON</h2>
        <div class="toggle" role="tablist">
          <button data-source="input" class="${state.jsonSource === 'input' ? 'active' : ''}">Entrada</button>
          <button data-source="result" class="${state.jsonSource === 'result' ? 'active' : ''}" ${result ? '' : 'disabled'}>Resultado</button>
        </div>
        <div class="toggle" role="tablist">
          <button data-view="pretty" class="${state.jsonView === 'pretty' ? 'active' : ''}">Sin compactar</button>
          <button data-view="compact" class="${state.jsonView === 'compact' ? 'active' : ''}">Compactado</button>
        </div>
      </div>
      <div class="search-row">
        <input type="search" id="jsonSearch" placeholder="Buscar en el JSON…" value="${esc(state.search)}" autocomplete="off" />
        <span class="muted small" id="matchInfo"></span>
      </div>
      <pre class="json-view" id="jsonView" tabindex="0"></pre>
    </section>

    <section class="card">
      <h2>${esc(parsed.fileName)}</h2>
      <dl class="stats">
        <div><dt>Notas</dt><dd>${parsed.notes.length}</dd></div>
        <div><dt>BPM</dt><dd>${parsed.payload.bpm}</dd></div>
        <div><dt>Compás</dt><dd>${parsed.payload.ts[0]}/${parsed.payload.ts[1]}</dd></div>
        <div><dt>JSON compacto</dt><dd>${parsed.payloadJson.length.toLocaleString()} car. · ${bytes.toLocaleString()} B</dd></div>
      </dl>
      <div class="actions end">
        <button id="splitBtn" class="primary" ${loading ? 'disabled' : ''}>
          ${loading ? '<span class="spinner"></span>Separando con IA…' : 'Separar manos con IA'}
        </button>
      </div>
    </section>
`
        : ''
    }

    ${
      result
        ? `<section class="card">
      <h2>Resultado</h2>
      <dl class="stats">
        <div><dt>Mano derecha</dt><dd>${result.rightHand.length}</dd></div>
        <div><dt>Mano izquierda</dt><dd>${result.leftHand.length}</dd></div>
        ${result.fallbackCount ? `<div><dt>Ajustadas por respaldo</dt><dd>${result.fallbackCount}</dd></div>` : ''}
        ${result.duplicateCount ? `<div><dt>IDs duplicados</dt><dd>${result.duplicateCount}</dd></div>` : ''}
      </dl>
      <div class="actions">
        <button id="dlJson" class="secondary">Descargar .json</button>
        <button id="dlJsonCompact" class="secondary">.json compacto</button>
        <button id="dlMidi" class="secondary">Descargar .mid separado</button>
      </div>
    </section>`
        : ''
    }
  </main>`

  const dz = root.querySelector<HTMLElement>('#dropzone')!
  const input = root.querySelector<HTMLInputElement>('#fileInput')!
  dz.addEventListener('click', () => input.click())
  dz.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      input.click()
    }
  })
  input.addEventListener('change', () => {
    const f = input.files?.[0]
    if (f) h.onFile(f)
  })
  dz.addEventListener('dragover', (e) => {
    e.preventDefault()
    dz.classList.add('over')
  })
  dz.addEventListener('dragleave', () => dz.classList.remove('over'))
  dz.addEventListener('drop', (e) => {
    e.preventDefault()
    dz.classList.remove('over')
    const f = e.dataTransfer?.files?.[0]
    if (f) h.onFile(f)
  })

  const pre = root.querySelector<HTMLElement>('#jsonView')
  const search = root.querySelector<HTMLInputElement>('#jsonSearch')
  const info = root.querySelector<HTMLElement>('#matchInfo')
  if (pre && search && info && parsed) {
    const data =
      state.jsonSource === 'result' && result
        ? { leftHand: result.leftHand, rightHand: result.rightHand }
        : parsed.payload
    const text = state.jsonView === 'compact' ? JSON.stringify(data) : JSON.stringify(data, null, 2)
    let marks: HTMLElement[] = []
    let current = -1
    const focusMatch = (i: number) => {
      if (!marks.length) return
      marks[current]?.classList.remove('current')
      current = (i + marks.length) % marks.length
      marks[current].classList.add('current')
      marks[current].scrollIntoView({ block: 'center' })
      info.textContent = `${current + 1} / ${marks.length}`
    }
    const paint = () => {
      const q = search.value
      pre.textContent = ''
      marks = []
      current = -1
      if (!q) {
        pre.textContent = text
        info.textContent = ''
        return
      }
      const lt = text.toLowerCase()
      const lq = q.toLowerCase()
      let pos = 0
      let i: number
      const frag = document.createDocumentFragment()
      while ((i = lt.indexOf(lq, pos)) !== -1) {
        frag.append(text.slice(pos, i))
        const m = document.createElement('mark')
        m.textContent = text.slice(i, i + q.length)
        marks.push(m)
        frag.append(m)
        pos = i + q.length
      }
      frag.append(text.slice(pos))
      pre.append(frag)
      info.textContent = marks.length ? `${marks.length} coincidencias` : 'Sin coincidencias'
    }
    paint()
    search.addEventListener('input', () => {
      h.onSearch(search.value)
      paint()
    })
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        focusMatch(current + (e.shiftKey ? -1 : 1))
      }
    })
  }
  root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) =>
    b.addEventListener('click', () => h.onJsonView(b.dataset.view as 'compact' | 'pretty')),
  )
  root.querySelectorAll<HTMLButtonElement>('[data-source]').forEach((b) =>
    b.addEventListener('click', () => h.onJsonSource(b.dataset.source as 'input' | 'result')),
  )

  root.querySelector('#splitBtn')?.addEventListener('click', h.onSplit)
  root.querySelector('#dlJson')?.addEventListener('click', () => h.onDownloadJson(false))
  root.querySelector('#dlJsonCompact')?.addEventListener('click', () => h.onDownloadJson(true))
  root.querySelector('#dlMidi')?.addEventListener('click', h.onDownloadMidi)
}
