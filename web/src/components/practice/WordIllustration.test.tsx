import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import level2 from '../../data/level2.ts'
import level10 from '../../data/level10.ts'
import { WORD_ILLUSTRATIONS } from '../../services/wordIllustrations.ts'
import { WordIllustration } from './WordIllustration.tsx'
import { CardDictionary } from './CardDictionary.tsx'

vi.mock('../../services/dictionary.ts', () => ({ lookupCardDictionary: vi.fn().mockResolvedValue(null) }))

it('maps both floor surface cards to the reviewed floor illustration, not a crane or house', () => {
  for (const level of [level2, level10]) {
    const floor = level.find(card => card.word === 'floor')!
    expect(floor.translations.ru).toBe('пол')
    expect(floor.illustration).toBe('floor-surface')
    expect(['🏗️', '🏠']).not.toContain(floor.emoji)
  }
})

it('renders licensed artwork with the card image scale and an accessible dictionary button', () => {
  const { container } = render(<CardDictionary englishWord="floor" emoji="🟫" illustration="floor-surface"
    displayText="пол" nativeMeaning="floor" nativeLang="en" targetLang="ru" uiLang="en" defaultView="dictionary" />)
  const button = screen.getByRole('button', { name: 'Open meaning' })
  const image = button.querySelector('img')!
  expect(image).toHaveAttribute('src', WORD_ILLUSTRATIONS['floor-surface'].src)
  expect(image).toHaveAttribute('alt', '')
  expect(image.style.width).toContain('var(--card-image-scale, 1)')
  expect(container).not.toHaveTextContent('🏗️')
})

it('retains the existing emoji fallback for words without a reviewed illustration', () => {
  const { container } = render(<WordIllustration emoji="🐈" size={1} />)
  expect(container).toHaveTextContent('🐈')
  expect(container.querySelector('img')).toBeNull()
})

it('uses the neutral fallback if an illustration fails to load', () => {
  const { container } = render(<WordIllustration emoji="🟫" illustration="floor-surface" />)
  fireEvent.error(container.querySelector('img')!)
  expect(container.querySelector('img')).toBeNull()
  expect(container).toHaveTextContent('🟫')
  expect(container).not.toHaveTextContent('🏗️')
})

it('keeps dictionary access without revealing the word illustration', async () => {
  render(<CardDictionary englishWord="floor" emoji="🟫" illustration="floor-surface" showIllustration={false}
    displayText="пол" nativeMeaning="floor" nativeLang="en" targetLang="ru" uiLang="en" defaultView="dictionary" />)
  const button = screen.getByRole('button', { name: 'Open meaning' })
  expect(button.querySelector('img')).toBeNull()
  expect(button).not.toHaveTextContent('🟫')
  fireEvent.click(button)
  expect(await screen.findByRole('dialog', { name: 'пол' })).toHaveTextContent('floor')
})
