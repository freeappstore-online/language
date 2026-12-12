import { StrictMode, useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { DictionarySheet } from './DictionarySheet.tsx'

const props = { uiLang: 'en', displayText: 'вода', targetLang: 'ru', nativeMeaning: 'water', nativeLang: 'en', defaultView: 'dictionary' as const, status: 'loading' as const, data: null, error: null }

function DictionaryExample() {
  const [open, setOpen] = useState(false)
  return <>
    <button onClick={() => setOpen(true)}>Open meaning</button>
    <button>Background answer</button>
    {open && <DictionarySheet {...props} onClose={() => setOpen(false)} />}
  </>
}

function openSheet() {
  render(<DictionaryExample />)
  const trigger = screen.getByRole('button', { name: 'Open meaning' })
  trigger.focus()
  fireEvent.click(trigger)
  return trigger
}

it('wraps Tab and Shift+Tab inside the dialog rather than reaching practice controls', () => {
  openSheet()
  const first = screen.getByRole('button', { name: 'Close' })
  const last = screen.getByRole('link', { name: 'FreeDictionaryAPI.com' })
  expect(first).toHaveFocus()
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })
  expect(last).toHaveFocus()
  fireEvent.keyDown(last, { key: 'Tab' })
  expect(first).toHaveFocus()
})

it('keeps programmatic background focus out and leaves focused controls alone after lookup updates', () => {
  const close = vi.fn()
  const view = render(<><button>Background answer</button><DictionarySheet {...props} onClose={close} /></>)
  const first = screen.getByRole('button', { name: 'Close' })
  screen.getByRole('button', { name: 'Background answer' }).focus()
  expect(first).toHaveFocus()
  const translation = screen.getByRole('button', { name: 'Translation' })
  translation.focus()
  view.rerender(<><button>Background answer</button><DictionarySheet {...props} status="ready" onClose={close} /></>)
  expect(translation).toHaveFocus()
})

it.each(['Escape', 'close button', 'backdrop'])('restores the trigger after closing by %s', method => {
  const trigger = openSheet()
  const focus = vi.spyOn(trigger, 'focus')
  if (method === 'Escape') fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  else if (method === 'close button') fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  else fireEvent.click(screen.getByRole('dialog'))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(trigger).toHaveFocus()
  expect(focus).toHaveBeenCalledWith({ preventScroll: true })
})

it('recovers focus if lookup completion replaces the focused placeholder source', async () => {
  const onClose = vi.fn()
  const view = render(<DictionarySheet {...props} onClose={onClose} />)
  screen.getByRole('link', { name: 'FreeDictionaryAPI.com' }).focus()
  view.rerender(<DictionarySheet {...props} status="ready" onClose={onClose} data={{
    queryWord: 'вода', queryLang: 'ru', definitionLanguageCode: 'ru', definitionLanguageName: 'Russian',
    entries: [], sources: [{ id: 'wiktionary', label: 'Wiktionary', url: 'https://ru.wiktionary.org/' }],
  }} />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus())
})

it('restores the original trigger through Strict Mode effect cleanup', () => {
  render(<StrictMode><DictionaryExample /></StrictMode>)
  const trigger = screen.getByRole('button', { name: 'Open meaning' })
  trigger.focus()
  fireEvent.click(trigger)
  expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  expect(trigger).toHaveFocus()
})

it('does not restore focus to a trigger removed with its lookup context', () => {
  const onClose = vi.fn()
  const view = render(<><button key="original">Open meaning</button></>)
  const trigger = screen.getByRole('button', { name: 'Open meaning' })
  trigger.focus()
  const focus = vi.spyOn(trigger, 'focus')
  view.rerender(<><button key="original">Open meaning</button><DictionarySheet {...props} onClose={onClose} /></>)
  view.rerender(<button key="next">Next meaning</button>)
  expect(trigger.isConnected).toBe(false)
  expect(focus).not.toHaveBeenCalled()
})
