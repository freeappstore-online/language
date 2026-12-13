# Practice and preferences

## Modes

| Mode | Touch input | Speak input |
| --- | --- | --- |
| Words | Swipe, tap an inside-card meaning choice, or use left/right arrow keys. Illustrations are hidden so the picture cannot reveal the answer. | Repeat the target word, or select the separate exercise that asks for its native-language meaning. |
| Alphabet | Choose the letter's reading. For example, Russian Я offers `ya` and `a`. | Say the letter or its name. |
| Russian Syllables | Choose the syllable's reading. | Say the example word; only its initial syllable is checked. |
| Spelling | Choose the missing letter. | Say the missing letter or its accepted letter name. The whole-word audio is a cue, not an accepted whole-word answer. |
| Missing word (Cloze) | Choose the omitted word. | Say the missing word; recognized text appears in that word's gap. |
| Sentences | Build the target sentence from shuffled word tiles using the native-language prompt. No microphone is needed. | Repeat a sentence and receive a word-by-word transcript comparison. |

Words, Alphabet, and Syllables use larger Touch cards with the choices inside the card bottom. Answer buttons also support starting a swipe. Spelling and Cloze keep their existing inside-card choices. A drag suppresses its resulting button click, while a tap still chooses an answer.

Sentences Touch supports unscored card-body swipe-to-skip and an optional Skip button. Tiles and controls are separate from card gestures, and tall exercises scroll vertically. Tap available tiles to append them, tap chosen tiles to remove them, or clear the answer. Check becomes available when every tile is selected. Punctuation stays with its word, including in non-space-delimited and right-to-left languages.

Alphabet and Syllables omit the redundant heading/counter above the card and use compact mobile spacing. Touch gestures on the card are reserved for answering; scroll the surrounding area when needed. Spoken Syllables show the Latin reading immediately beside recognized speech, with the highlighted example word below.

Focused buttons retain their Enter/Space activation rather than triggering the card's global shortcut. Sentence tiles retain keyboard focus as words move between the bank and answer. Touch hides the full target sentence, reading, and target playback until success or exhausted attempts; a failed intermediate Check allows another attempt without revealing the source order.

Only the pointer that begins a card drag can finish it; right-button drags and unrelated touches do not answer. Losing capture or changing cards cancels an unfinished drag. A microphone hold likewise ends only when its initiating pointer or key is released, or when the page loses focus/visibility. Accessibility click activation toggles a hold microphone on and off.

Alphabet decks are offered only for supported target languages. Their readings use conventional Latin spellings, not a complete phonetic conversion into every possible native language. Russian Syllables show context such as **МЕ**нять: an STT result beginning with `ме`, including `меня`, passes; `не`, Latin `ne`, `поменять`, and `это меня` do not. This is a check of recognized text, not a measurement of pronunciation acoustics. The matcher preserves the distinction between `е` and `ё`.

Syllables Touch uses nearby readings from the real deck as distractors—for example, `му` offers `mu` versus `myu` (the reading of `мю`)—rather than unrelated choices that are easy to eliminate.

## Words card content

Pronunciation cards in Speak mode show the illustration, target word, reading where available, and native-language translation. Recognized speech sits beside the reading. The native translation remains visible with **Listen first**; Listen first hides the target word and reading until the turn is completed. In the separate “say the meaning” exercise, the native answer is withheld until completion so it does not give away the answer.

Touch cards show no answer-revealing picture and no additional inline native answer. Their two choices are native meanings. Tap the neutral dictionary icon to open the word reference sheet. **Word reference default → Translation** selects the sheet's initial tab; it is not an inline-translation visibility setting.

The word reference sheet keeps Tab focus inside it; Escape closes it and returns focus to the opening control when available. A failed dictionary provider can fall back to another source. Lookups stop after ten seconds, and reopening after a request failure retries the lookup.

Words cards show the saved successful-answer count and current mastery goal, such as **Correct answers: 1 / 2**. This count belongs to the current exercise, language pair and input mode; spoken pronunciation and meaning also have separate counts. The final success is visible during feedback before the card retires. It is not a daily score or an aggregate of every exercise.

Distractors exclude identical displayed answers and translations of the same target form known in the active deck. For example, Spanish `sueño` must not offer both “sleep” and “dream” as competing answers. If a deck cannot supply distinct choices, it shows an unavailable-choice explanation rather than a mastered message; Speak practice can continue without a distractor.

## Preferences

Preferences has one set of learning, answer, and interface language controls. Practice pages retain their contextual toolbar; Preferences does not duplicate it.

- **Card appearance:** separate font and size controls for prompt, reading, choices, answer, and feedback, plus illustration size. UI label size and overall content size are separate controls.
- **Word audio / speech speed:** enable card prompts and choose a playback speed. Independent English and learning-language audio tests are available in the speech-speed panel, even when card audio is off.
- **Listen first:** hides the Words target text and reading until answering; enabling it also enables word audio.
- **Attempts per card:** one, two, or three attempts; the default is one. A failed attempt retries the same card while attempts remain. This applies to all scored practice, including Alphabet and Syllables.
- **Correct answers to master:** one to five, default two. Successful turns accumulate; wrong answers do not reset mastery progress. Once the goal is reached, the item is no longer selected in that exercise. Speaking and swiping, language pairs, and the two spoken Words exercises have separate progress.
- **Show skip button:** shows or hides Skip across practice sections. Skips do not award or deduct daily points.
- **Microphone mode:** Auto or Hold. iOS Chrome uses an explicit **Tap to speak** start in Auto mode to avoid automatically restarting capture on every card. The browser owns its native microphone indicators and permission UI.
- **Card delay, theme, motion, and surface style:** control feedback timing and presentation.

## Scores and statistics

Statistics live on the dedicated Stats page, opened from the toolbar. Practice cards do not contain the old statistics panels or Spelling-only stats bar.

A completed successful turn earns **+1 point**. A turn that uses all allowed attempts without success earns **−1 point**. Intermediate failures and skips score zero. Spoken Sentence turns use the existing 70% transcript-match pass threshold: heard words are aligned with the sentence in order, so a dropped or extra word costs its own share without failing the words after it. Digits from speech recognition match the spoken number in every exercise. Touch Sentences require the complete source tile order and score 100 or 0; equivalent duplicate tiles are interchangeable. Daily totals include Words, Spelling, Cloze, Sentences, Alphabet, and Syllables and follow the device's local calendar date.

Daily history and settings are saved in this browser's localStorage. Per-word/per-sentence statistics and anonymous cloud reporting are separate from the daily-points ledger; daily points are not a cross-device account balance. The detailed Stats mode selector covers Words, Spelling, Cloze, and Sentences; Alphabet and Syllables contribute to the daily totals without separate word-stat rows.

Preferences → **Progress backup** exports current settings and saved mastery, daily history, and practice statistics to a JSON file. Import first validates and previews the file; **Replace local progress and reload** replaces those datasets rather than merging them. Close other app tabs before restoring. The 5 MB backup excludes downloaded files, device identity, and pending cloud reports. Keep the file safe; restoring it does not upload past turns.

Preferences → **Cloud reports** shows pending delivery. Completed card/sentence reports are saved for retry after reconnecting or reopening the app, and server event IDs prevent a retry from counting twice. Reports need storage and a connection; a full or blocked queue shows a local-only notice. This does not synchronize local progress between devices.

Mastery is a separate local ledger. It counts only successful completed turns, not failed attempts or skips, and starts independently of older aggregate statistics.

Words and Spelling share progress across levels for the same learned form, but keep differing native/target translations separate: `fire` → `огонь` does not close `fire` → `увольнять`. Earlier English-only mastery records remain usable for unambiguous words; ambiguous records cannot establish which form was learned and are conservatively left out of retirement and level percentages.

Cloze tracks the missing word, so an answer does not retire other gaps in the same sentence. Sentences track the sentence, and Alphabet/Syllables track the letter/syllable. When every eligible item is mastered, the completion screen for Words, Spelling, Cloze and Sentences suggests up to three unfinished categories. It starts with later categories, then wraps to earlier ones, skipping completed, empty or unavailable decks. Suggestions use the current exercise, input mode, spoken Words variant, language pair, goal and sentence-length filter, rather than combined level percentages. Choosing a category keeps saved mastery and clears any selected-item query; it never resets progress automatically.

After checking every category, the screen explains when all categories for that exercise are mastered. A failed category lookup offers Retry instead of declaring everything complete. Alphabet and Syllables are language-wide decks and retain their reset-only completion screen. Increasing the goal in Preferences can also make items eligible again. The explicit reset control leaves scores and daily history intact.

An open session respects mastery changes from another tab on its next selection or successful answer. Answering after a reset does not restore that session's old mastered items. The active card is not interrupted mid-answer, and simultaneous tab writes are not a transactional synchronization service.

The level selector shows combined practice-completion percentages with a skill breakdown. Words, Spelling, Missing word, and Sentences have equal weight; each family's distinct speaking/touch exercises stay separate. Phrases share sentence IDs and are counted once. Alphabet and Syllables are language-wide decks outside these themed-level percentages. The selector loads level inventories on demand. See the [learning model](LEARNING-MODEL.md) for the exact formula and its limits.

Missing word completion and category suggestions include single-word translations such as Spanish **Mírame**, and selecting one from Stats opens that item. Correcting previously omitted gaps can reduce a displayed percentage without clearing any learned progress. Fallback word segmentation preserves combining marks in scripts such as Hindi and Arabic.

## Mobile and offline limits

The installed app name is **Language**. The manifest requests a black splash background. OS-created icons, splash screens, and system navigation bars may retain cached metadata or apply platform-specific styling; desktop/headless checks do not verify those native surfaces.

Preferences → **Offline downloads** covers all 21 vocabulary and sentence levels, bundled translations, illustrations, alphabet/syllables, fonts, and practice screens. The app saves them automatically in the background after opening online, and again after a new release, so even unvisited levels open offline. Automatic saving is skipped when the browser's data-saver setting is on, and **Remove saved lessons** turns it off until **Download all lessons** is used again. **Update all lessons** refreshes the saved build by hand; a stopped or failed update keeps the previous complete build usable.

If a lesson or screen file cannot load, the app shows recovery controls. Reconnect and try again; use **Reload app** if the browser remembers the failed file. A failed load does not count as a practice attempt or completed lesson.

Recordings fetched for Words practice are kept on the device. Further pronunciation audio is a separate optional download: choose a language and all levels or selected levels. Alphabet/syllable prompts are included with each audio selection. Multiple downloads accumulate; starting again skips saved recordings and checks for newly published ones. Only published recordings are saved, and the app reports unavailable recordings or languages without a published voice. This never requests audio generation.

Downloads show progress, can be stopped and continued, and list saved bytes and recordings per language. Remove lesson files or a language's audio without resetting progress. Completed files from interrupted downloads are retained and counted in storage; incomplete lesson downloads are not labelled ready. **Request persistent storage** asks the browser to protect downloads where supported; refusal does not prevent downloading. Keep the app open during downloads and check saved status before travelling. Clearing website data removes downloads and local progress; the browser may also evict website data under storage pressure.

Saved status refreshes when returning to the app or another tab changes downloads. Where the browser supports Web Locks, only one tab can change downloads at a time; a conflicting action asks you to wait and retry. Older browsers retain old build files until you explicitly remove saved lessons.

If the browser refuses to save a preference, the change still applies for the current session and a notice explains that it may reset after reopening. A later successful preference change saves the accumulated session choices.

Malformed saved preferences fall back per field, and invalid saved statistics are normalized before practice and grading. Valid preferences and history are retained; this recovery does not clear mastery or daily points. A device-clock rollback no longer gives previously seen cards a negative recency weight.

Touch/keyboard practice can use downloaded lessons offline. Dictionary results already looked up remain available. Speech recognition, new dictionary lookups, remote browser voices, and cloud reporting may still need a connection. Speech-recognition models are not downloaded or processed by this app; installing on the Home Screen does not change that. Saved recordings play without a catalog lookup after restarting. See [audio diagnostics](AUDIO.md) for silent playback and slow-network behavior.

Shared vocabulary publication and broader illustration review remain tracked separately in [#19](https://github.com/freeappstore-online/language/issues/19) and [#20](https://github.com/freeappstore-online/language/issues/20).
