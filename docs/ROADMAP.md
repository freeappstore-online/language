# Roadmap

This file separates implemented behavior from open follow-ups. Repository issues carry current investigation and release evidence.

## Implemented

- 1,002 word cards covering 837 distinct English keys across 21 themed levels; 420 sentences; translations in 16 languages.
- Words Touch meaning choices, with answer-revealing pictures hidden; Speak pronunciation and native-meaning exercises.
- Inline native translation for Words pronunciation, plus recognized speech beside the reading.
- Alphabet reading-choice quizzes and Russian Syllables with example words and initial-syllable text matching.
- Spelling and Missing word exercises with touch and speech input; recognized Cloze text fills the actual missing-word gap.
- Inside-card choices and swipe-from-answer support; larger Touch surfaces for Words, Alphabet, and Syllables.
- One/two/three attempts, consistent Skip visibility, and terminal-turn daily points (+1 success / −1 exhausted attempts).
- Configurable one-to-five successful answers for mastery (default two), with local retirement progress separate by exercise, input mode, and language pair.
- Visible per-card successful-answer counts in Words and unfinished-category suggestions after completing a themed deck; continuing preserves mastery.
- Level-selection percentages and a breakdown across four exercise families; phrases share sentence identities and are counted once.
- Travel theme with 16 new words and 20 practical phrase/sentence items in all 16 languages.
- Dedicated Stats page with daily totals/history and detailed word/sentence views.
- Independent choices font/size and other card appearance controls; language, theme, motion, timing, and input preferences.
- Shared FAS recording lookup and ready-clip preloading for Words, with browser-speech fallback and visible retry/diagnostic controls.
- Installed app name Language, black manifest splash background, responsive toolbar, and platform-specific viewport/theme handling.
- Anonymous progress-reporting backend and service-worker caching of fetched content.
- Explicit all-lesson offline downloads, optional published audio by language/level, progress/stop/resume, storage controls, and persistent recording playback after restart. [#49](https://github.com/freeappstore-online/language/issues/49)
- Automatic offline saving of every level, bundled fonts, and retained dictionary results and practised recordings. [#66](https://github.com/freeappstore-online/language/issues/66)
- Download integrity and tab coordination, accurate inventory/action feedback, failed-content recovery, and session settings when browser storage writes fail. [#49](https://github.com/freeappstore-online/language/issues/49), [#34](https://github.com/freeappstore-online/language/issues/34), [#50](https://github.com/freeappstore-online/language/issues/50), [#51](https://github.com/freeappstore-online/language/issues/51)
- Validated saved preferences/statistics, safe recency weighting after clock changes, and rejection of incomplete or invalid preloaded audio. [#52](https://github.com/freeappstore-online/language/issues/52), [#53](https://github.com/freeappstore-online/language/issues/53), [#54](https://github.com/freeappstore-online/language/issues/54), [#5](https://github.com/freeappstore-online/language/issues/5)
- Owned swipe and microphone-hold inputs, single-word Cloze completion/focus, and combining-mark preservation in fallback word segmentation. [#43](https://github.com/freeappstore-online/language/issues/43), [#55](https://github.com/freeappstore-online/language/issues/55), [#56](https://github.com/freeappstore-online/language/issues/56), [#57](https://github.com/freeappstore-online/language/issues/57), [#58](https://github.com/freeappstore-online/language/issues/58)
- Correct floor illustration with attribution; broader semantic review is still open.

## Active follow-ups

| Work | Status / issue |
| --- | --- |
| Reported repeated Russian card | Exact cause remains unconfirmed; automated real-card Touch/Speak retirement and reload checks pass at goals two and five. Per-card progress is visible; the report stays open for the exact failing flow. [#36](https://github.com/freeappstore-online/language/issues/36) |
| Genuine touch-only sentence exercise | Word-tile builder design; not implemented. [#16](https://github.com/freeappstore-online/language/issues/16) |
| Audio latency and recording coverage | Ready Words clips are preloaded; unavailable/generated-pending content still uses browser speech. [#5](https://github.com/freeappstore-online/language/issues/5), [#18](https://github.com/freeappstore-online/language/issues/18) |
| iOS audible playback and repeated microphone UI | The user confirmed Silent mode caused the reported speech silence; browser voices have no reliable app override. Silent-mode-safe pronunciation and native microphone-UI verification remain open. [#23](https://github.com/freeappstore-online/language/issues/23), [#25](https://github.com/freeappstore-online/language/issues/25) |
| Installed mobile viewport/system bars | App-side layout/theme fixes need native home-screen verification. [#22](https://github.com/freeappstore-online/language/issues/22), [#24](https://github.com/freeappstore-online/language/issues/24) |
| Shared vocabulary/content packs | Assessment exists; no shared vocabulary migration/publication has shipped. [#19](https://github.com/freeappstore-online/language/issues/19) |
| Broader illustration review | Two floor entries reviewed; remaining card mappings are not semantically approved. [#20](https://github.com/freeappstore-online/language/issues/20) |

## Future candidates

- Account-based cross-device progress sync and export/import.
- A formal spaced-repetition algorithm beyond the existing weighted selection.
- Accessibility review across keyboard, screen readers, text scaling, and reduced motion.
- Measured startup/performance improvements and device-tested offline speech recognition.
- More sentence content, custom word lists, and new language decks.
- Pronunciation assessment beyond matching recognized text.

These are candidates, not release commitments. Multiplayer, social challenges, achievements, and certification-level mappings need separate product decisions.
