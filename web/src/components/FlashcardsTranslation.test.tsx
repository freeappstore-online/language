import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('../services/sharedSpeech.ts', () => ({
  lookupSharedSpeech: vi.fn().mockResolvedValue(null), warmSharedSpeechProfiles: vi.fn(), getKnownSharedSpeech: vi.fn().mockReturnValue(null),
}))

beforeEach(() => localStorage.clear())

it('shows the native meaning directly with the target word and reading when practicing pronunciation', async () => {
  const { FlashcardsTab } = await import('./FlashcardsTab.tsx')
  const props = {
    nativeLang: 'en', targetLang: 'ru', audioEnabled: false,
    dictionaryDefaultView: 'dictionary' as const, uiLang: 'en',
    level: 1, initialItem: 'water', listenOnly: false,
  }
  const { container, rerender } = render(<FlashcardsTab {...props} inputMode="speak" />)
  await screen.findByRole('button', { name: 'Open meaning' })
  const translation = container.querySelector('[data-word-translation]')!
  expect(translation).toBeVisible()
  expect(translation).toHaveTextContent(/^water$/)
  expect(translation).toHaveAttribute('lang', 'en')
  expect(translation).toHaveClass('card-text-answer')
  expect(container.querySelector('.card-text-prompt')).toHaveTextContent('вода')
  expect(container.querySelector('.card-text-reading')).toHaveTextContent('voda')

  rerender(<FlashcardsTab {...props} inputMode="speak" listenOnly />)
  expect(container.querySelector('.card-text-prompt')).toBeNull()
  expect(translation).toBeVisible()

  rerender(<FlashcardsTab {...props} inputMode="keyboard" />)
  await screen.findByRole('button', { name: 'Open meaning' })
  expect(container.querySelector('[data-word-translation]')).toBeNull()
  expect(container.querySelectorAll('.card-text-choices')).toHaveLength(2)
})

it('uses the chosen native language and automatic text direction for the visible meaning', async () => {
  const { FlashcardsTab } = await import('./FlashcardsTab.tsx')
  const { container } = render(<FlashcardsTab nativeLang="ar" targetLang="ru" audioEnabled={false}
    dictionaryDefaultView="dictionary" uiLang="en" level={1} initialItem="water" listenOnly={false} inputMode="speak" />)
  await screen.findByRole('button', { name: 'Open meaning' })
  const translation = container.querySelector('[data-word-translation]')!
  expect(translation).toHaveTextContent(/^ماء$/)
  expect(translation).toHaveAttribute('lang', 'ar')
  expect(translation).toHaveAttribute('dir', 'auto')
})

it('keeps the answer hidden before a response in the separate spoken-translation exercise', async () => {
  const { FlashcardsTab } = await import('./FlashcardsTab.tsx')
  const { container } = render(<FlashcardsTab nativeLang="en" targetLang="ru" audioEnabled={false}
    dictionaryDefaultView="dictionary" uiLang="en" level={1} initialItem="water" listenOnly={false}
    inputMode="speak" speechExercise="meaning" />)
  await screen.findByRole('button', { name: 'Open meaning' })
  expect(container.querySelector('[data-word-translation]')).toBeNull()
})
