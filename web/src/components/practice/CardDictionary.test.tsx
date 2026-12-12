import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { CardDictionary } from './CardDictionary.tsx'
import { lookupCardDictionary, type DictionaryLookupResult } from '../../services/dictionary.ts'

vi.mock('../../services/dictionary.ts', () => ({ lookupCardDictionary: vi.fn() }))

const props = {
  englishWord: 'floor', displayText: 'пол', targetLang: 'ru', nativeMeaning: 'floor', nativeLang: 'en',
  emoji: '🟫', uiLang: 'en', defaultView: 'dictionary' as const,
}
function result(definition: string): DictionaryLookupResult {
  return { queryWord: 'word', queryLang: 'ru', definitionLanguageCode: 'ru', definitionLanguageName: 'Russian',
    entries: [{ languageCode: 'ru', languageName: 'Russian', partOfSpeech: 'noun', synonyms: [], forms: [],
      senses: [{ definition, examples: [], synonyms: [], translations: [] }] }], sources: [] }
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Open meaning' }))
const close = () => fireEvent.click(screen.getByRole('button', { name: 'Close' }))

beforeEach(() => { vi.mocked(lookupCardDictionary).mockReset() })

it.each([
  { name: 'displayed form', patch: { displayText: 'этаж' } },
  { name: 'target language', patch: { targetLang: 'uk' } },
  { name: 'English lookup identity', patch: { englishWord: 'storey' } },
])('isolates ready data when the mounted $name changes', async ({ patch }) => {
  vi.mocked(lookupCardDictionary).mockResolvedValueOnce(result('Original definition')).mockResolvedValueOnce(result('Current definition'))
  const view = render(<CardDictionary {...props} />)
  open()
  await screen.findByText('Original definition')
  view.rerender(<CardDictionary {...props} {...patch} />)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  open()
  await screen.findByText('Current definition')
  expect(screen.queryByText('Original definition')).not.toBeInTheDocument()
  expect(lookupCardDictionary).toHaveBeenCalledTimes(2)
  expect(lookupCardDictionary).toHaveBeenLastCalledWith({
    englishWord: patch.englishWord ?? props.englishWord,
    targetWord: patch.displayText ?? props.displayText,
    targetLang: patch.targetLang ?? props.targetLang,
  })
})

it.each(['before', 'after'])('ignores the old result completing %s the current lookup', async (completionOrder) => {
  const old = deferred<DictionaryLookupResult | null>()
  const current = deferred<DictionaryLookupResult | null>()
  vi.mocked(lookupCardDictionary).mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
  const view = render(<CardDictionary {...props} />)
  open()
  await waitFor(() => expect(lookupCardDictionary).toHaveBeenCalledTimes(1))
  view.rerender(<CardDictionary {...props} displayText="этаж" />)
  open()
  await waitFor(() => expect(lookupCardDictionary).toHaveBeenCalledTimes(2))
  if (completionOrder === 'before') {
    await act(async () => { old.resolve(result('Superseded definition')) })
    expect(screen.queryByText('Superseded definition')).not.toBeInTheDocument()
  }
  await act(async () => { current.resolve(result('Current definition')) })
  await screen.findByText('Current definition')
  if (completionOrder === 'after') {
    await act(async () => { old.resolve(result('Superseded definition')) })
  }
  expect(screen.getByRole('dialog', { name: 'этаж' })).toHaveTextContent('Current definition')
  expect(screen.queryByText('Superseded definition')).not.toBeInTheDocument()
})

it('reuses pending and completed data after closing and reopening the same context', async () => {
  const request = deferred<DictionaryLookupResult | null>()
  vi.mocked(lookupCardDictionary).mockReturnValue(request.promise)
  render(<CardDictionary {...props} />)
  open()
  await waitFor(() => expect(lookupCardDictionary).toHaveBeenCalledTimes(1))
  close()
  open()
  expect(lookupCardDictionary).toHaveBeenCalledTimes(1)
  await act(async () => { request.resolve(result('Retained definition')) })
  await screen.findByText('Retained definition')
  close()
  open()
  expect(screen.getByText('Retained definition')).toBeInTheDocument()
  expect(lookupCardDictionary).toHaveBeenCalledTimes(1)
})

it('allows a failed lookup to retry after reopening', async () => {
  vi.mocked(lookupCardDictionary).mockRejectedValueOnce(new Error('Offline lookup')).mockResolvedValueOnce(result('Recovered definition'))
  render(<CardDictionary {...props} />)
  open()
  await screen.findByText('Offline lookup')
  close()
  open()
  await screen.findByText('Recovered definition')
  expect(lookupCardDictionary).toHaveBeenCalledTimes(2)
})
