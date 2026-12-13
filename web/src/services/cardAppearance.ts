export const CARD_TEXT_ROLES = ['prompt', 'reading', 'choices', 'answer', 'feedback'] as const
export type CardTextRole = typeof CARD_TEXT_ROLES[number]

export const CARD_FONTS = {
  default: '',
  sans: '"Manrope Variable", system-ui, sans-serif',
  serif: '"Fraunces Variable", Georgia, serif',
  mono: 'ui-monospace, monospace',
}
export type CardFont = keyof typeof CARD_FONTS

export type CardAppearance = Record<CardTextRole, { font: CardFont; size: number }> & { imageSize: number }

export const DEFAULT_CARD_APPEARANCE: CardAppearance = {
  prompt: { font: 'default', size: 100 },
  reading: { font: 'default', size: 100 },
  choices: { font: 'default', size: 100 },
  answer: { font: 'default', size: 100 },
  feedback: { font: 'default', size: 100 },
  imageSize: 100,
}

// Card sizes use the default 16px baseline, independent of the root UI label size.
const CARD_BASE_PX = 16

export function cardTextStyle(role: CardTextRole, baseSize: number) {
  return {
    fontSize: `calc(${baseSize * CARD_BASE_PX}px * var(--content-scale, 1) * var(--card-${role}-scale, 1))`,
  }
}

export function cardImageSize(baseSize: number) {
  return `calc(${baseSize * CARD_BASE_PX}px * var(--content-scale, 1) * var(--card-image-scale, 1))`
}
