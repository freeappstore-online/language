// Speech recognizers often write a spoken number as digits. Single-word forms only:
// tokens are compared one at a time.
const DIGIT_TO_WORD: Record<string, string[]> = {
  '0': ['zero', 'cero', 'zéro', 'null', 'nul', 'ゼロ', '零', '영', 'ноль', 'нуль', 'صفر', 'शून्य', 'sıfır'],
  '1': ['one', 'un', 'uno', 'una', 'une', 'ein', 'eins', 'eine', 'einen', 'один', 'одна', 'одно', 'um', 'uma', '一', '일', '한', '하나', 'واحد', 'एक', 'bir', 'een', 'één', 'jeden', 'jedna', 'jedno', 'одне'],
  '2': ['two', 'dos', 'deux', 'zwei', 'два', 'две', 'due', 'dois', 'duas', '二', '两', '이', '두', '둘', 'اثنان', 'दो', 'iki', 'twee', 'dwa', 'dwie', 'дві'],
  '3': ['three', 'tres', 'trois', 'drei', 'три', 'tre', 'três', '三', '삼', '세', '셋', 'ثلاثة', 'ثلاث', 'तीन', 'üç', 'drie', 'trzy'],
  '4': ['four', 'cuatro', 'quatre', 'vier', 'четыре', 'quattro', 'quatro', '四', '사', '네', '넷', 'أربعة', 'أربع', 'चार', 'dört', 'cztery', 'чотири'],
  '5': ['five', 'cinco', 'cinq', 'fünf', 'пять', 'cinque', '五', '오', '다섯', 'خمسة', 'خمس', 'पाँच', 'पांच', 'beş', 'vijf', 'pięć', 'п’ять'],
  '6': ['six', 'seis', 'sechs', 'шесть', 'sei', '六', '육', '여섯', 'ستة', 'ست', 'छह', 'altı', 'zes', 'sześć', 'шість'],
  '7': ['seven', 'siete', 'sept', 'sieben', 'семь', 'sette', 'sete', '七', '칠', '일곱', 'سبعة', 'سبع', 'सात', 'yedi', 'zeven', 'siedem', 'сім'],
  '8': ['eight', 'ocho', 'huit', 'acht', 'восемь', 'otto', 'oito', '八', '팔', '여덟', 'ثمانية', 'ثماني', 'आठ', 'sekiz', 'osiem', 'вісім'],
  '9': ['nine', 'nueve', 'neuf', 'neun', 'девять', 'nove', '九', '구', '아홉', 'تسعة', 'تسع', 'नौ', 'dokuz', 'negen', 'dziewięć', 'дев’ять'],
  '10': ['ten', 'diez', 'dix', 'zehn', 'десять', 'dieci', 'dez', '十', '십', '열', 'عشرة', 'عشر', 'दस', 'on', 'tien', 'dziesięć'],
  '11': ['eleven', 'once', 'onze', 'elf', 'одиннадцать', 'undici', '十一', '십일', '열한', 'ग्यारह', 'jedenaście', 'одинадцять'],
  '12': ['twelve', 'doce', 'douze', 'zwölf', 'двенадцать', 'dodici', 'doze', '十二', '십이', '열두', 'बारह', 'twaalf', 'dwanaście', 'дванадцять'],
  '13': ['thirteen', 'trece', 'treize', 'dreizehn', 'тринадцать'],
  '14': ['fourteen', 'catorce', 'quatorze', 'vierzehn', 'четырнадцать'],
  '15': ['fifteen', 'quince', 'quinze', 'fünfzehn', 'пятнадцать'],
  '16': ['sixteen', 'dieciséis', 'seize', 'sechzehn', 'шестнадцать'],
  '17': ['seventeen', 'diecisiete', 'siebzehn', 'семнадцать'],
  '18': ['eighteen', 'dieciocho', 'achtzehn', 'восемнадцать'],
  '19': ['nineteen', 'diecinueve', 'neunzehn', 'девятнадцать'],
  '20': ['twenty', 'veinte', 'vingt', 'zwanzig', 'двадцать', 'venti', 'vinte', '二十', '이십', '스물', 'عشرون', 'बीस', 'yirmi', 'twintig', 'dwadzieścia', 'двадцять'],
  '30': ['thirty', 'treinta', 'trente', 'dreißig', 'тридцать'],
  '40': ['forty', 'cuarenta', 'quarante', 'vierzig', 'сорок'],
  '50': ['fifty', 'cincuenta', 'cinquante', 'fünfzig', 'пятьдесят'],
  '100': ['hundred', 'cien', 'cent', 'hundert', 'сто', 'cento', 'cem', '百', '백', 'مائة', 'مئة', 'सौ', 'yüz', 'honderd', 'sto', 'stu'],
  '1000': ['thousand', 'mil', 'mille', 'tausend', 'тысяча', '千', '천', 'ألف', 'हज़ार', 'bin', 'duizend', 'tysiąc', 'тисяча'],
}

/** The one spelling used to compare speech: case, Latin accents, apostrophes and ё do not matter. */
export function foldSpeechText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    // Preserve meaningful marks in Cyrillic, Hindi and other non-Latin scripts.
    .replace(/\p{Script=Latin}\p{M}*/gu, letter => letter.normalize('NFD').replace(/\p{M}/gu, ''))
    .replace(/ё/g, 'е')
    .replace(/['’ʼ]/gu, '')
}

const WORD_TO_DIGIT = new Map(Object.entries(DIGIT_TO_WORD)
  .flatMap(([digit, words]) => words.map(word => [foldSpeechText(word), digit] as const)))

/** "6" matches "six" and "шесть"; two different number words never match each other. */
export function tokensMatch(a: string, b: string): boolean {
  const first = foldSpeechText(a)
  const second = foldSpeechText(b)
  return first === second || WORD_TO_DIGIT.get(first) === second || WORD_TO_DIGIT.get(second) === first
}
