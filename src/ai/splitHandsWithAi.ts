import type { CompactMidiPayload, HandSplitIds } from '../types/midi.ts'
import { ensureAppCheckToken, explainAiError, getModel } from './firebase.ts'

const INSTRUCTIONS = [
  'Separa las notas de piano en mano izquierda y derecha.',
  'Criterios: 1) registro/tesitura (graves y acompañamiento a la izquierda, melodía y agudos a la derecha; permite cruces ocasionales por contexto);',
  '2) continuidad melódica, conducción de voces y patrones (arpegios, bajo Alberti, acordes en bloque);',
  '3) simultaneidad y alcance físico razonable de cada mano.',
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
