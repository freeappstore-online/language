import type { AlphabetCard } from './alphabet.ts'

// Beginner consonant-vowel blending follows this original Grade 1 lesson:
// https://infourok.ru/konspekt-uroka-obucheniya-gramote-po-teme-zvuki-m-m-bukvy-m-m-6118242.html
// It contrasts ма/мо/му/мы with ми/ме. These curated rows extend that pattern
// to common Russian syllables. Readings are transliterations, not IPA.
const russianSyllables: readonly AlphabetCard[] = [
  ['ма', 'ma', 'мама'], ['мо', 'mo', 'море'], ['му', 'mu', 'муха'], ['мы', 'my', 'мыло'], ['ми', 'mi', 'мишка'],
  ['ме', 'me', 'менять'], ['мя', 'mya', 'мяч'], ['мё', 'myo', 'мёд'], ['мю', 'myu', 'мюсли'],
  ['на', 'na', 'наша'], ['но', 'no', 'нос'], ['ну', 'nu', 'нужный'], ['ны', 'ny', 'нырять'], ['ни', 'ni', 'нитка'],
  ['не', 'ne', 'небо'], ['ня', 'nya', 'няня'], ['нё', 'nyo', 'нёс'], ['ню', 'nyu', 'нюхать'],
  ['ла', 'la', 'лапа'], ['ло', 'lo', 'ложка'], ['лу', 'lu', 'луна'], ['лы', 'ly', 'лыжи'], ['ли', 'li', 'лиса'],
  ['ле', 'le', 'лес'], ['ля', 'lya', 'лягушка'], ['лё', 'lyo', 'лёд'], ['лю', 'lyu', 'люди'],
  ['ра', 'ra', 'рама'], ['ро', 'ro', 'рот'], ['ру', 'ru', 'рука'], ['ры', 'ry', 'рыба'], ['ри', 'ri', 'рис'],
  ['ре', 're', 'река'], ['ря', 'rya', 'ряд'], ['рё', 'ryo', 'рёв'], ['рю', 'ryu', 'рюкзак'],
  ['са', 'sa', 'сад'], ['со', 'so', 'сок'], ['су', 'su', 'суп'], ['сы', 'sy', 'сыр'], ['си', 'si', 'сила'],
  ['се', 'se', 'сено'], ['ся', 'sya', 'сяду'], ['сё', 'syo', 'сёла'], ['сю', 'syu', 'сюда'],
  ['та', 'ta', 'таз'], ['то', 'to', 'торт'], ['ту', 'tu', 'туча'], ['ты', 'ty', 'тыква'], ['ти', 'ti', 'тигр'],
  ['те', 'te', 'тесто'], ['тя', 'tya', 'тянуть'], ['тё', 'tyo', 'тётя'], ['тю', 'tyu', 'тюлень'],
  ['жи', 'zhi', 'жираф'], ['ши', 'shi', 'шина'], ['ча', 'cha', 'чашка'], ['ща', 'shcha', 'щавель'],
  ['чу', 'chu', 'чудо'], ['щу', 'shchu', 'щука'],
].map(([letter, reading, exampleWord]) => ({ letter, pronunciation: exampleWord, reading, exampleWord }))

export function getSyllables(lang: string): readonly AlphabetCard[] {
  return lang === 'ru' ? russianSyllables : []
}
