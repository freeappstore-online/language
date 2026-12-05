export interface AlphabetCard {
  letter: string
  pronunciation: string
  reading: string
  exampleWord?: string
}

function letters(symbols: string, names: string, readings = names): AlphabetCard[] {
  const pronunciations = names.split('|')
  const transcriptions = readings.split('|')
  return [...symbols].map((letter, index) => ({ letter, pronunciation: pronunciations[index], reading: transcriptions[index] }))
}

function sounds(symbols: string, readings: string): AlphabetCard[] {
  const romanized = readings.split(' ')
  return [...symbols].map((letter, index) => ({ letter, pronunciation: letter, reading: romanized[index] }))
}

const latin = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

const decks: Readonly<Record<string, readonly AlphabetCard[]>> = {
  en: letters(latin, 'ay|bee|cee|dee|ee|ef|gee|aitch|eye|jay|kay|el|em|en|oh|pee|cue|ar|ess|tee|you|vee|double you|ex|why|zee'),
  es: letters('ABCDEFGHIJKLMNÑOPQRSTUVWXYZ', 'a|be|ce|de|e|efe|ge|hache|i|jota|ka|ele|eme|ene|eñe|o|pe|cu|erre|ese|te|u|uve|uve doble|equis|ye|zeta'),
  fr: letters(latin, 'a|bé|cé|dé|e|effe|gé|ache|i|ji|ka|elle|emme|enne|o|pé|qu|erre|esse|té|u|vé|double vé|ixe|i grec|zède'),
  de: letters(latin + 'ÄÖÜß', 'a|be|ce|de|e|eff|ge|ha|i|jot|ka|ell|emm|enn|o|pe|ku|err|ess|te|u|vau|we|iks|ypsilon|zett|ä|ö|ü|Eszett'),
  it: letters('ABCDEFGHILMNOPQRSTUVZ', 'a|bi|ci|di|e|effe|gi|acca|i|elle|emme|enne|o|pi|qu|erre|esse|ti|u|vu|zeta'),
  pt: letters(latin, 'á|bê|cê|dê|é|efe|gê|agá|i|jota|cá|ele|eme|ene|ó|pê|quê|erre|esse|tê|u|vê|dáblio|xis|ípsilon|zê'),
  nl: letters(latin, 'aa|bee|cee|dee|ee|ef|gee|haa|ie|jee|kaa|el|em|en|oo|pee|kuu|er|es|tee|uu|vee|wee|iks|Griekse ij|zet'),
  tr: letters('ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ', 'a|be|ce|çe|de|e|fe|ge|yumuşak ge|he|ı|i|je|ke|le|me|ne|o|ö|pe|re|se|şe|te|u|ü|ve|ye|ze'),
  pl: letters('AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ', 'a|ą|be|ce|cie|de|e|ę|ef|gie|ha|i|jot|ka|el|eł|em|en|eń|o|u kreskowane|pe|er|es|eś|te|u|wu|igrek|zet|ziet|żet'),
  ru: letters('АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ', 'а|бэ|вэ|гэ|дэ|е|ё|жэ|зэ|и|и краткое|ка|эль|эм|эн|о|пэ|эр|эс|тэ|у|эф|ха|цэ|че|ша|ща|твёрдый знак|ы|мягкий знак|э|ю|я', 'a|be|ve|ge|de|ye|yo|zhe|ze|i|i kratkoye|ka|el|em|en|o|pe|er|es|te|u|ef|kha|tse|che|sha|shcha|hard sign|y|soft sign|e|yu|ya'),
  uk: letters('АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ', 'а|бе|ве|ге|ґе|де|е|є|же|зе|и|і|ї|йот|ка|ел|ем|ен|о|пе|ер|ес|те|у|еф|ха|це|че|ша|ща|м’який знак|ю|я', 'a|be|ve|he|ge|de|e|ye|zhe|ze|y|i|yi|yot|ka|el|em|en|o|pe|er|es|te|u|ef|kha|tse|che|sha|shcha|soft sign|yu|ya'),
  ar: letters('ابتثجحخدذرزسشصضطظعغفقكلمنهوي', 'أَلِف|باء|تاء|ثاء|جيم|حاء|خاء|دال|ذال|راء|زاي|سين|شين|صاد|ضاد|طاء|ظاء|عين|غين|فاء|قاف|كاف|لام|ميم|نون|هاء|واو|ياء', 'alif|bāʾ|tāʾ|thāʾ|jīm|ḥāʾ|khāʾ|dāl|dhāl|rāʾ|zāy|sīn|shīn|ṣād|ḍād|ṭāʾ|ẓāʾ|ʿayn|ghayn|fāʾ|qāf|kāf|lām|mīm|nūn|hāʾ|wāw|yāʾ'),
  hi: sounds('अआइईउऊऋएऐओऔकखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह', 'a ā i ī u ū ṛ e ai o au ka kha ga gha ṅa ca cha ja jha ña ṭa ṭha ḍa ḍha ṇa ta tha da dha na pa pha ba bha ma ya ra la va śa ṣa sa ha'),
  ko: letters('ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ', '기역|니은|디귿|리을|미음|비읍|시옷|이응|지읒|치읓|키읔|티읕|피읖|히읗|아|야|어|여|오|요|우|유|으|이', 'giyeok|nieun|digeut|rieul|mieum|bieup|siot|ieung|jieut|chieut|kieuk|tieut|pieup|hieut|a|ya|eo|yeo|o|yo|u|yu|eu|i'),
  ja: sounds('あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん', 'a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya yu yo ra ri ru re ro wa wo n').map(card => ({
    ...card,
    letter: `${card.letter} ${String.fromCodePoint(card.letter.codePointAt(0)! + 0x60)}`,
  })),
}

export function getAlphabet(lang: string): readonly AlphabetCard[] {
  return Object.hasOwn(decks, lang) ? decks[lang] : []
}
