import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InterfaceLanguagePicker } from './InterfaceLanguagePicker.tsx'
import { LanguagePicker } from './LanguagePicker.tsx'

const onChange = vi.fn()
const practiceShortcut = vi.fn()
beforeEach(() => { vi.clearAllMocks(); window.addEventListener('keydown', practiceShortcut) })
afterEach(() => window.removeEventListener('keydown', practiceShortcut))

describe.each([
  ['compact', /^Learn: Russian/, () => <LanguagePicker compact label="Learn" value="ru" onChange={onChange} />],
  ['full', /^Learn: Russian/, () => <LanguagePicker label="Learn" value="ru" onChange={onChange} />],
  ['interface', /Русский|Russian/, () => <InterfaceLanguagePicker value="ru" onChange={onChange} />],
] as const)('%s language picker', (_name, label, view) => {
  const open = () => {
    render(view())
    const trigger = screen.getByRole('button', { name: label })
    fireEvent.click(trigger)
    return trigger
  }

  it('focuses the current language, moves with the keyboard and wraps', () => {
    open()
    const items = screen.getAllByRole('menuitemradio')
    const selected = items.findIndex(item => item.getAttribute('aria-checked') === 'true')
    expect(items[selected]).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(items[selected + 1]).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'Home' })
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
    expect(items.at(-1)).toHaveFocus()
  })

  it.each(['Escape', 'Tab'])('closes with %s and returns focus', key => {
    const trigger = open()
    fireEvent.keyDown(document.activeElement!, { key })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('keeps every key away from the practice card behind it', () => {
    const trigger = open()
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowDown', ' ', 'Escape']) fireEvent.keyDown(document.activeElement!, { key })
    fireEvent.keyDown(trigger, { key: 'ArrowRight' })
    expect(practiceShortcut).not.toHaveBeenCalled()
  })

  it('selects a language and returns focus', () => {
    const trigger = open()
    fireEvent.click(screen.getAllByRole('menuitemradio')[0])
    expect(onChange).toHaveBeenCalledExactlyOnceWith('en')
    expect(trigger).toHaveFocus()
  })
})
