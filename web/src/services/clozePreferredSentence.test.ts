import { afterEach, expect, it, vi } from 'vitest'
import level3 from '../data/sentences3.ts'
import { createClozeRound } from './cloze.ts'

const selected = level3.find(sentence => sentence.id === 's3_14')!
afterEach(() => vi.restoreAllMocks())

it('honors an eligible selected single-word translation while multiword work remains', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const round = createClozeRound({ sentences: level3, targetLang: 'es', prePickedSentence: selected, isWordEligible: () => true })
  expect(round).toMatchObject({ sentence: selected, fullText: 'Mírame', missingWord: 'Mírame', maskedText: '▢▢▢▢▢▢' })
})

it('also honors a selected playable translation without a mastery filter', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  expect(createClozeRound({ sentences: level3, targetLang: 'es', prePickedSentence: selected }).sentence).toBe(selected)
})

it('does not revive a selected word once it is mastered', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const round = createClozeRound({ sentences: level3, targetLang: 'es', prePickedSentence: selected,
    isWordEligible: word => word.toLocaleLowerCase() !== 'mírame' })
  expect(round?.sentence).not.toBe(selected)
  expect(round?.missingWord.toLocaleLowerCase()).not.toBe('mírame')
})

it('ignores an empty selected translation and preserves ordinary multiword selection', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const empty = { id: 'empty', emoji: '', text: { es: '…' } }
  const round = createClozeRound({ sentences: [...level3, empty], targetLang: 'es', prePickedSentence: empty })
  expect(round.sentence).toBe(level3[0])
  expect(createClozeRound({ sentences: level3, targetLang: 'es' }).sentence).toBe(level3[0])
})
