# Content packs

Content lives in typed word and sentence arrays. Each theme has stable word keys and sentence IDs; short phrases use the same sentence bank and are selected by the existing English-length filter. Adding a phrase does not create a second copy in a separate phrase library.

## Travel (level 21)

The original Travel pack adds 16 word identities and 20 sentence items in all 16 supported languages. Twelve English prompts are short phrases; eight are longer contexts. It covers reservations, tickets, station directions, luggage, prices, arrival/departure, and requests to repeat or speak slowly.

The existing library already includes passport, ticket, airport, and hotel. Those words recur in useful sentence contexts, but are not added again as duplicate word cards. The new `train platform` key makes its rail sense explicit; `reception` means the hotel reception/front desk, and `fare` means the price of transport.

These are original examples, not a copied external phrasebook or a certified CEFR syllabus. Translations preserve the communicative purpose rather than English word order or word count. Some polite requests vary in formality by language. The initial text review and automated schema/round checks do not replace independent native-speaker or recording review. Browser transliteration and speech remain fallbacks where no explicit reading or ready shared recording exists.

Emoji are lightweight context cues, not independently reviewed word illustrations. This pack adds no third-party raster artwork and does not expand the illustration approvals listed in [ILLUSTRATIONS.md](ILLUSTRATIONS.md).

## Adding another pack

1. Check existing word identities and meanings before adding a new key. Reuse a word in sentence contexts instead of duplicating it solely to populate a new category.
2. Supply each supported language, stable sentence IDs, and both short and longer communicative contexts. Avoid forcing unnatural translations to fit the English short-phrase filter.
3. Register the word loader and category label. Sentence levels are discovered automatically. Regenerate word-form identity metadata with `node --experimental-strip-types scripts/update-word-mastery-forms.mjs`; this prevents a repeated English key from merging different learned forms.
4. Validate text completeness, identities, usable exercise gaps, inventory totals, and a narrow mobile practice flow. An automated text check cannot establish translation quality.
5. Update inventory documentation and the read-only audio-request tests. Publishing text does not request or publish audio recordings.
