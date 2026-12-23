import type { CompactMidiPayload, HandSplitIds } from '../types/midi.ts'
import { ensureAppCheckToken, explainAiError, getModel } from './firebase.ts'

const INSTRUCTIONS = [
  'Eres un pianista que arregla esta pieza para dos manos. Separa las notas en mano izquierda y derecha.',
  'Método: primero recorre toda la pieza e identifica dos capas: ACOMPAÑAMIENTO (bajo y acordes cortos que repiten un patrón rítmico) y MELODÍA (la voz superior, con ritmo propio). Luego asigna por capa, no nota por nota.',
  'Reglas, en orden de prioridad:',
  '1) Todo el acompañamiento va a la izquierda, aunque incluya Do central (m=60) o notas más agudas.',
  '2) No existe un punto de corte fijo: nunca separes las manos solo porque m<60 o m>=60.',
  '3) Las notas que empiezan juntas, con duración corta similar y forman un acorde repetido (ej. m=57 y m=60) van a la MISMA mano.',
  '4) La melodía va a la derecha, incluidas sus segundas voces en terceras u octavas.',
  '5) Si una figura de acompañamiento se asignó a una mano, mantenla en esa mano cada vez que se repita.',
  '6) Cada mano abarca como máximo una octava (12 semitonos) en notas simultáneas.',
  'Ejemplo: [m=53, m=65] y luego [57,60,69], [57,60,71], [57,60] => izquierda: 53,57,60,57,60,57,60; derecha: 65,69,71.',
  'Cada id de notes debe aparecer exactamente una vez en leftHandIds o rightHandIds.',
  'Campos: ts=compás, bpm, notes[id,s=inicio en negras,d=duración en negras,m=nota MIDI,v=velocidad].',
  'Responde solo {"leftHandIds":[],"rightHandIds":[]}.',
].join(' ')

function toIdArray(v: unknown): number[] {
  if (!Array.isArray(v)) throw new Error('La respuesta de la IA no contiene arreglos de IDs válidos.')
  return v.filter((x): x is number => Number.isInteger(x))
}

export function parseHandSplitResponse(text: string): HandSplitIds {
  let data: unknown
  try {
    data = JSON.parse(text.trim())
  } catch {
    throw new Error('La IA devolvió una respuesta que no es JSON válido.')
  }
  const o = data as Record<string, unknown>
  return { leftHandIds: toIdArray(o?.leftHandIds), rightHandIds: toIdArray(o?.rightHandIds) }
}

export async function splitHandsWithAi(payload: CompactMidiPayload): Promise<HandSplitIds> {
  const prompt = `${INSTRUCTIONS}\n${JSON.stringify(payload)}`.trim()
  await ensureAppCheckToken()
  try {
    const result = await getModel().generateContent(prompt)
    return parseHandSplitResponse(result.response.text())
  } catch (err) {
    throw new Error(explainAiError(err))
  }
}
