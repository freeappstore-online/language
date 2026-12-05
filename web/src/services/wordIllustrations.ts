import floor from '../assets/illustrations/floor.svg'

/** Curated meanings, not English word keys: one spelling may have several senses. */
export const WORD_ILLUSTRATIONS = {
  'floor-surface': {
    src: floor,
    meaning: 'The surface of a room that people walk on',
    creator: 'Steve Lee / Mulberry Symbols',
    license: 'CC-BY-SA-4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://github.com/mulberrysymbols/mulberry-symbols/blob/fa94a93ca1b5357c0b6e0d9f8a81c426a1dfefdf/EN/floor.svg',
    modified: false,
  },
} as const

export type WordIllustrationId = keyof typeof WORD_ILLUSTRATIONS
