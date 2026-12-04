import type { AlphabetCard } from './alphabet.ts'

// Beginner consonant-vowel blending follows this original Grade 1 lesson:
// https://infourok.ru/konspekt-uroka-obucheniya-gramote-po-teme-zvuki-m-m-bukvy-m-m-6118242.html
// It contrasts ма/мо/му/мы with ми/ме. These curated rows extend that pattern
// to common Russian syllables. Readings are transliterations, not IPA.
const russianSyllables: readonly AlphabetCard[] = [
  ['ма', 'ma'], ['мо', 'mo'], ['му', 'mu'], ['мы', 'my'], ['ми', 'mi'],
  ['ме', 'me'], ['мя', 'mya'], ['мё', 'myo'], ['мю', 'myu'],
  ['на', 'na'], ['но', 'no'], ['ну', 'nu'], ['ны', 'ny'], ['ни', 'ni'],
  ['не', 'ne'], ['ня', 'nya'], ['нё', 'nyo'], ['ню', 'nyu'],
  ['ла', 'la'], ['ло', 'lo'], ['лу', 'lu'], ['лы', 'ly'], ['ли', 'li'],
  ['ле', 'le'], ['ля', 'lya'], ['лё', 'lyo'], ['лю', 'lyu'],
  ['ра', 'ra'], ['ро', 'ro'], ['ру', 'ru'], ['ры', 'ry'], ['ри', 'ri'],
  ['ре', 're'], ['ря', 'rya'], ['рё', 'ryo'], ['рю', 'ryu'],
  ['са', 'sa'], ['со', 'so'], ['су', 'su'], ['сы', 'sy'], ['си', 'si'],
  ['се', 'se'], ['ся', 'sya'], ['сё', 'syo'], ['сю', 'syu'],
  ['та', 'ta'], ['то', 'to'], ['ту', 'tu'], ['ты', 'ty'], ['ти', 'ti'],
  ['те', 'te'], ['тя', 'tya'], ['тё', 'tyo'], ['тю', 'tyu'],
  ['жи', 'zhi'], ['ши', 'shi'], ['ча', 'cha'], ['ща', 'shcha'],
  ['чу', 'chu'], ['щу', 'shchu'],
].map(([letter, reading]) => ({ letter, pronunciation: letter, reading }))

export function getSyllables(lang: string): readonly AlphabetCard[] {
  return lang === 'ru' ? russianSyllables : []
}
