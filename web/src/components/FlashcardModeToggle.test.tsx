import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { FlashcardModeSwitch } from './FlashcardModeSwitch.tsx'

it('shows one toggle that flips between touch and speak', () => {
  const onChange = vi.fn()
  const { rerender } = render(<FlashcardModeSwitch toggle value="keyboard" uiLang="en" onChange={onChange} />)
  expect(screen.getAllByRole('button')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Touch ⇄ Speak' }))
  expect(onChange).toHaveBeenLastCalledWith('speak')
  rerender(<FlashcardModeSwitch toggle value="speak" uiLang="en" onChange={onChange} />)
  fireEvent.click(screen.getByRole('button', { name: 'Speak ⇄ Touch' }))
  expect(onChange).toHaveBeenLastCalledWith('keyboard')
})
