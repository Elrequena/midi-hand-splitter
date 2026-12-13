import type { HeaderJSON } from '@tonejs/midi/dist/Header'

export interface OriginalNote {
  id: number
  startBeat: number
  durBeats: number
  midi: number
  name: string
  vel: number
  ticks: number
  durationTicks: number
  trackIndex: number
}

/** Claves cortas para ahorrar tokens. */
export interface CompactNote {
  id: number
  /** startBeat (3 decimales) */
  s: number
  /** durBeats (3 decimales) */
  d: number
  /** nota MIDI 0-127 */
  m: number
  /** velocidad 0-127 */
  v: number
}

export interface CompactMidiPayload {
  ts: [number, number]
  bpm: number
  notes: CompactNote[]
}

export interface HandSplitIds {
  leftHandIds: number[]
  rightHandIds: number[]
}

export interface SeparatedHandsResult {
  leftHand: OriginalNote[]
  rightHand: OriginalNote[]
  fallbackCount: number
  duplicateCount: number
}

export interface ParsedMidi {
  fileName: string
  notes: OriginalNote[]
  payload: CompactMidiPayload
  /** JSON compacto (sin espacios) que se envía a la IA. */
  payloadJson: string
  header: HeaderJSON
}
