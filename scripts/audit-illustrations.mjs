/** Review inventory only: a source filename is not evidence of a semantic match. */
import { readdir } from 'node:fs/promises'

const directory = new URL('../web/src/data/', import.meta.url)
const files = (await readdir(directory)).filter(name => /^level\d+\.ts$/.test(name))
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))
const rows = []
for (const file of files) {
  const { default: cards } = await import(new URL(file, directory).href)
  cards.forEach((card, index) => rows.push({
    entry: `${file}:${index + 1}`, word: card.word, russian: card.translations.ru,
    emoji: card.emoji, illustration: card.illustration ?? '',
    review: card.illustration === 'floor-surface' ? 'reviewed-floor-surface' : 'needs-semantic-review',
  }))
}
console.log(JSON.stringify({
  entries: rows.length, distinctEnglishKeys: new Set(rows.map(row => row.word)).size,
  reviewed: rows.filter(row => row.review === 'reviewed-floor-surface').length,
  note: 'Remaining entries are not automatically approved or rejected; review the intended meaning and picture together.',
  rows,
}, null, 2))
