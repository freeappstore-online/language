# Word illustrations

Word imagery is selected for a meaning, not guessed from an English spelling. The optional `FlashCard.illustration` ID names an explicitly reviewed picture in `wordIllustrations.ts`; unmapped cards retain their emoji. Words, Spelling, and word Stats thumbnails share one renderer and the existing image-size preference.

## Verified correction

The two `floor` cards (levels 2 and 10) both mean the walking surface (`пол`, `sol`, `Boden`, `地板`), not a storey. They now use Mulberry's unchanged **floor** symbol, showing an arrow pointing to a room's floor. Their fallback is a neutral brown surface square; neither render path uses the former crane or house.

Source: [Mulberry `EN/floor.svg`, pinned revision](https://github.com/mulberrysymbols/mulberry-symbols/blob/fa94a93ca1b5357c0b6e0d9f8a81c426a1dfefdf/EN/floor.svg). Copyright 2018–2026 Steve Lee; **CC BY-SA 4.0**. The source licence is included beside the asset. Preferences links to the shipped illustration credit page, which identifies the author, original, licence, and unchanged status. Small SVG assets are imported into the Vite bundle, so they do not depend on a third-party image host.

## Library selection

- **Mulberry Symbols**: recommended first source for concrete everyday vocabulary and action/relationship pictograms. Its pinned metadata lists 3,436 symbol rows, including a purpose-made floor picture. It allows commercial reuse with attribution and ShareAlike for adaptations. [Project and licence](https://github.com/mulberrysymbols/mulberry-symbols/blob/master/docs/README.md).
- **OpenMoji**: consistent SVG emoji plus extra symbols; useful for existing emoji matches, under CC BY-SA 4.0. Replacing the artwork alone cannot correct a wrong word-to-emoji choice. [Official licence FAQ](https://github.com/hfg-gmuend/openmoji/blob/master/FAQ.md).
- **Noto Emoji static SVGs**: another consistent emoji source. Static SVG image resources use Apache 2.0; fonts and animated resources have different terms, so retain the licence for the specific assets used. It remains limited to emoji concepts. [Static SVG licence](https://github.com/googlefonts/noto-emoji/blob/main/svg/LICENSE).

No source automatically guarantees the right meaning. Review each proposed match at card size and against its translations, especially polysemous words. Keep sense IDs, pinned source URLs, author/licence metadata and review status with future assets; preserve those references when exporting shared content packs. Use custom artwork only for gaps after a review of existing free sources.

## Review scope and next candidates

Only the two floor entries are verified by this change. The other 1,000 card mappings have **not** been semantically approved. Produce a complete review inventory with:

```sh
node --experimental-strip-types scripts/audit-illustrations.mjs > /tmp/language-illustration-review.json
```

Concrete review candidates include `sugar`/`сахар` in levels 4 and 6 (currently a wrapped candy), `ceiling`/`потолок` in level 10 (an unanchored upward arrow), and `roof`/`крыша` in levels 2 and 10 (whole houses). These are review candidates, not automatically changed: a matched pictogram needs to clearly single out the intended part/material. Do not merge the 1,002 entries into 837 senses just because English keys repeat.
