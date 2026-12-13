import { Midi } from '@tonejs/midi'
import type { CompactNote, OriginalNote, ParsedMidi } from '../types/midi.ts'

const round3 = (n: number) => Math.round(n * 1000) / 1000

export function hasMidiExtension(name: string): boolean {
  return /\.midi?$/i.test(name.trim())
}

export async function parseMidiFile(file: File): Promise<ParsedMidi> {
  const fileName = file.name.trim()
  if (!hasMidiExtension(fileName)) {
    throw new Error('El archivo debe tener extensión .mid o .midi.')
  }

  let midi: Midi
  try {
    midi = new Midi(await file.arrayBuffer())
  } catch {
    throw new Error('No se pudo leer el archivo MIDI: formato inválido o dañado.')
  }

  const ppq = midi.header.ppq
  const raw: Omit<OriginalNote, 'id'>[] = []
  midi.tracks.forEach((track, trackIndex) => {
    for (const n of track.notes) {
      if (n.durationTicks <= 0) continue
      raw.push({
        startBeat: n.ticks / ppq,
        durBeats: n.durationTicks / ppq,
        midi: n.midi,
        name: n.name.trim(),
        vel: Math.round(n.velocity * 127),
        ticks: n.ticks,
        durationTicks: n.durationTicks,
        trackIndex,
      })
    }
  })

  if (raw.length === 0) throw new Error('El archivo MIDI no contiene notas.')

  raw.sort((a, b) => a.ticks - b.ticks || a.midi - b.midi)
  const notes: OriginalNote[] = raw.map((n, i) => ({ id: i + 1, ...n }))

  const ts = midi.header.timeSignatures[0]?.timeSignature
  const timeSignature: [number, number] = [ts?.[0] ?? 4, ts?.[1] ?? 4]
  const bpm = Math.round(midi.header.tempos[0]?.bpm ?? 120)

  const compact: CompactNote[] = notes.map((n) => ({
    id: n.id,
    s: round3(n.startBeat),
    d: round3(n.durBeats),
    m: n.midi,
    v: n.vel,
  }))
  const payload = { ts: timeSignature, bpm, notes: compact }

  return {
    fileName,
    notes,
    payload,
    payloadJson: JSON.stringify(payload),
    header: midi.header.toJSON(),
  }
}
