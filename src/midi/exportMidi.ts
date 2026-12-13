import { Midi } from '@tonejs/midi'
import type { HeaderJSON } from '@tonejs/midi/dist/Header'
import type { OriginalNote, SeparatedHandsResult } from '../types/midi.ts'

function baseName(fileName: string): string {
  return fileName.trim().replace(/\.midi?$/i, '') || 'midi'
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadHandsJson(fileName: string, result: SeparatedHandsResult, compact: boolean) {
  const data = { leftHand: result.leftHand, rightHand: result.rightHand }
  const text = compact ? JSON.stringify(data) : JSON.stringify(data, null, 2)
  download(new Blob([text], { type: 'application/json' }), `${baseName(fileName)}-hands.json`)
}

export function downloadSplitMidi(fileName: string, header: HeaderJSON, result: SeparatedHandsResult) {
  const out = new Midi()
  out.header.fromJSON(header)

  const addTrack = (name: string, notes: OriginalNote[]) => {
    const track = out.addTrack()
    track.name = name
    for (const n of notes) {
      track.addNote({
        midi: n.midi,
        ticks: n.ticks,
        durationTicks: n.durationTicks,
        velocity: n.vel / 127,
      })
    }
  }
  addTrack('Right Hand', result.rightHand)
  addTrack('Left Hand', result.leftHand)

  const bytes = out.toArray()
  download(new Blob([bytes as BlobPart], { type: 'audio/midi' }), `${baseName(fileName)}-split.mid`)
}
