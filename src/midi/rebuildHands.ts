import type { HandSplitIds, OriginalNote, SeparatedHandsResult } from '../types/midi.ts'

const SPLIT_POINT = 60

/** Respaldo determinista por tesitura. */
const handByPitch = (n: OriginalNote): 'left' | 'right' => (n.midi < SPLIT_POINT ? 'left' : 'right')

export function rebuildHands(notes: OriginalNote[], ids: HandSplitIds): SeparatedHandsResult {
  const byId = new Map(notes.map((n) => [n.id, n]))
  const assigned = new Map<number, 'left' | 'right'>()
  let duplicateCount = 0

  const seenIn = new Map<number, 'left' | 'right'>()
  const dupes = new Set<number>()
  const scan = (list: number[], hand: 'left' | 'right') => {
    for (const id of list) {
      if (!byId.has(id)) continue
      if (seenIn.has(id)) {
        dupes.add(id)
        continue
      }
      seenIn.set(id, hand)
    }
  }
  scan(ids.leftHandIds, 'left')
  scan(ids.rightHandIds, 'right')

  for (const [id, hand] of seenIn) {
    if (dupes.has(id)) {
      duplicateCount++
      assigned.set(id, handByPitch(byId.get(id)!))
    } else {
      assigned.set(id, hand)
    }
  }

  let fallbackCount = 0
  for (const n of notes) {
    if (!assigned.has(n.id)) {
      fallbackCount++
      assigned.set(n.id, handByPitch(n))
    }
  }

  const cmp = (a: OriginalNote, b: OriginalNote) => a.ticks - b.ticks || a.midi - b.midi
  const leftHand = notes.filter((n) => assigned.get(n.id) === 'left').sort(cmp)
  const rightHand = notes.filter((n) => assigned.get(n.id) === 'right').sort(cmp)
  return { leftHand, rightHand, fallbackCount, duplicateCount }
}
