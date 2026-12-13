# Language architecture

Language is a React/TypeScript single-page PWA hosted at [language.freeappstore.online](https://language.freeappstore.online), from `freeappstore-online/language`. Vite builds the frontend; the repository's GitHub workflow deploys it through FAS to Cloudflare R2. An optional Cloudflare Worker with D1 receives anonymous progress reports.

## Routes and composition

`web/src/useAppState.ts` owns History API navigation, selected practice items, sentence-length filters, and active settings. `App.tsx` passes that state into `shells/AppShell.tsx`; `components/TabContent.tsx` lazy-loads the active screen.

| Route | Screen / behavior |
| --- | --- |
| `/`, `/cards` | Words, or the selected Alphabet/Syllables deck when supported |
| `/spelling` | Missing-letter practice; `/missing-letters` is an alias |
| `/cloze` | Missing-word practice |
| `/sentences` | Sentence pronunciation; `?length=short` selects sentences of at most three English words |
| `/phrases`, `/speak` | Sentence aliases; `/phrases` selects the short filter |
| `/preferences` | Appearance, language, input, audio, attempts, and Skip settings |
| `/stats` | Daily totals and detailed statistics; `?mode=...&length=...` preserves the source view |

Stats can open a specific word or sentence for practice using `?item=...`. Preferences returns to the previous practice screen. User-facing behavior and current gaps are described in [Practice](PRACTICE.md).

## Practice modules

| Responsibility | Main code |
| --- | --- |
| Word round selection, retries, feedback, and terminal scoring | `hooks/useCardRound.ts` |
| Lesson loading, failed-load recovery, and lazy-screen fallback | `hooks/useLessonContent.ts`, `components/practice/LessonLoadError.tsx`, `LessonLoadBoundary.tsx` |
| Shared attempt-limit policy | `hooks/useCardAttempts.ts`, `services/cardAttempts.ts` |
| Per-exercise mastery, retirement, and completion | `services/mastery.ts`, `hooks/useMastery.ts`, `components/practice/MasteryComplete.tsx` |
| Completed-deck category suggestions and context | `services/categorySuggestions.ts`, `hooks/useCategorySuggestions.ts`, `components/practice/completionContext.ts` |
| Word-form mastery identities and generated ambiguity inventory | `services/wordMasteryKey.ts`, `data/wordMasteryForms.ts`, `scripts/update-word-mastery-forms.mjs` |
| Combined themed-level completion and lazy inventories | `services/levelMastery.ts`, `hooks/useLevelMastery.ts`, `components/LevelSelector.tsx` |
| Pointer drag, tap, cancellation, and drag-click suppression | `hooks/useSwipeGesture.ts` |
| Owned pointer/key/assistive hold-to-speak input | `hooks/useHoldToSpeak.ts`, `components/practice/SpeechControls.tsx` |
| Touch sentence tiles, segmentation, and exact order | `components/practice/SentenceBuilder.tsx`, `services/sentenceBuilder.ts` |
| Prompt → listening → grading cycle | `hooks/useVoiceCycle.ts` |
| Touch-mode prompt lifecycle | `hooks/useCardAudio.ts` |
| Shared speech lookup / ready-recording preload / playback / regional voice selection | `services/sharedSpeech.ts`, `services/speechPreload.ts`, `services/speech.ts`, `services/speechVoices.ts` |
| Alphabet reading choices and Russian prefix matching | `services/alphabetQuiz.ts`, `services/syllableSpeech.ts` |
| Dictionary sheet, transcript, microphone/speaker, Skip, illustration rendering | `components/practice/` |
| Daily ledger and detailed statistics | `services/dailyStats.ts`, `scores.ts`, `clozeStats.ts`, `sentenceStats.ts`, `components/StatsTab.tsx` |

Words, Spelling, Cloze, Sentences, and Alphabet/Syllables each retain mode-specific rendering and grading. Reuse the shared policies above rather than adding a second gesture or speech state machine inside a tab. A turn is recorded only after success or exhausted attempts; skips and intermediate retries do not count.

Swipe state belongs to the primary initiating pointer. Unrelated pointer events and non-primary mouse buttons cannot complete it; reset, availability changes, lost capture, and unmount cancel unfinished gestures. Capture remains on the actual target to preserve answer-button taps, and drag-click suppression does not block keyboard activation. `useHoldToSpeak` separately owns a microphone hold by exact pointer, key, or assistive click, releasing once on its matching end or focus/visibility loss. Sentences Touch uses tiles without microphone capture; card-body swipes skip without scoring, while tile controls allow vertical scrolling and retain keyboard focus.

The sentence builder keeps occurrence IDs for repeated tiles and source punctuation alongside locale-aware word segmentation, with a Unicode fallback. Touch Check requires exact tile text order (NFC), records 100 or 0, and shares terminal scoring/attempt/mastery rules with Speak. Nonterminal retry hides the source; terminal feedback reveals it. Speak retains its 70% transcript threshold. Builder state is keyed by lesson context, sentence, target text, and retry version.

Dictionary dialogs keep keyboard focus inside their current controls and restore the opening control on close when it remains available. Lookup sessions are keyed by English identity, displayed form, and target language, so direct component updates cannot reuse another entry's results or pending state. Current practice navigation already remounts these contexts; the session boundary also protects the component contract.

Dictionary provider failures allow the remaining ordered fallbacks to run within one ten-second lookup deadline, including response-body parsing. Failed and timed-out lookups leave the shared cache so reopening can retry; a healthy not-found result remains distinct from a failed request. Dictionary lookup still requires a connection.

Number-aware speech grading reads only owned number-table entries. Unrelated transcript tokens such as `constructor` are ordinary mismatches rather than inherited JavaScript properties; number aliases and completed-turn scoring retain their existing rules.

Speech playback is a singleton external store subscribed through `useSpeech.ts`. Explicit audio controls use `speakFromGesture`; automatic prompt hooks use `speak`. Playback errors, including a silent startup timeout, remain visible and can be retried. Prompt completion controls microphone startup, so a failed prompt must not be treated as successfully heard. See [Audio](AUDIO.md).

Preferences diagnostics use `speakFromGestureWithCancel` to retain a request-owned cancellation handle. Leaving the screen cancels its active or pending test, while a newer speech request takes ownership even when it reuses the same text and playback promise. Voice selection prefers an exact requested locale, then another voice in the same language, with local voices preferred within each group.

## Content and loading

- `data/level1.ts`–`level21.ts`: 1,002 word cards and 837 distinct English keys, with translations in 16 languages. Repeated English keys are not necessarily interchangeable senses.
- `data/sentences1.ts`–`sentences21.ts`: 420 sentences. `services/practiceContent.ts` loads and caches levels and applies short/long filtering using English word counts.
- `data/alphabet.ts` and `data/syllables.ts`: curated letter readings and Russian context words.
- `services/vocabulary.ts`: word-level loading, display text/reading, and answer choice construction. Explicit card readings take precedence over runtime fallback.
- `services/translit.ts`: fallback runtime transliteration, with a bounded 256-entry in-memory LRU keyed by exact text and language; inputs longer than 1,024 characters bypass the cache.
- `services/wordIllustrations.ts` and `components/practice/WordIllustration.tsx`: explicitly reviewed illustrations with emoji fallback. See [illustration licences and review scope](ILLUSTRATIONS.md).

Vocabulary and sentence levels load on demand through dynamic imports and are cached in memory. A first visit does not download every level or every recording. The active Words deck can preload ready recordings using two bounded background workers.

Cloze inventories include playable single-word translations using the same segmentation and mastery keys as practice. An explicitly selected eligible single-word sentence is honored even when other multiword choices remain; ordinary unpreferred selection retains its existing preference. Without `Intl.Segmenter`, fallback word tokens retain Unicode combining marks and source UTF-16 offsets. Fallback placeholder length remains the existing NFC code-point approximation rather than a new grapheme implementation.

`useLessonContent` handles rejected loads and ignores superseded results while each mode retains its own round initialization and grading. A failed lesson shows recovery controls instead of indefinite loading. Browsers can retain a failed module import; **Reload app** retries the module graph when **Try again** cannot recover. The lazy-screen error boundary provides the same reload path. Practice screen keys already isolate level/language changes; the loading hook also protects direct component updates.

Words choice construction excludes the active deck's known native answers for an identical target form, including equivalent answer labels on other cards. Comparisons normalize NFC and display whitespace while retaining case, accents and script distinctions. An unavailable two-choice round is separate from mastered completion; spoken grading does not require a distractor.

`useCardRound` initializes stored scores lazily and memoizes the current display text/reading, avoiding repeated storage reads and text transformation during drag renders. These changes preserve card content; they do not reduce the transliteration library's initial bundle size.

## Persistence and backend

Settings, device identity, progress, and the daily ledger use separate localStorage keys. `services/settings.ts` supplies defaults and migrates older stored settings; `hooks.ts` applies theme and card appearance through CSS variables.

Settings write failures keep edits in session state and show a session-only notice. A later successful edit saves the accumulated session choices and clears the notice; denied storage does not blank the app.

Saved preferences are normalized field by field before rendering: supported languages, enums, lesson levels, booleans, fonts, and finite appearance sizes. Invalid fields fall back independently, preserving valid preferences and legacy migrations. Reads do not rewrite storage, and each load receives fresh nested appearance defaults.

`services/statValues.ts` validates persisted statistics maps and numeric counters before selection or grading. `services/attemptStats.ts` shares the matching Sentence/Cloze attempt schema while their public APIs and storage keys remain separate. Valid legacy history is retained, including records without right/wrong breakdowns; malformed entries cannot introduce string arithmetic or nonfinite counters. These readers do not reset mastery or the daily ledger.

`services/practiceRecency.ts` supplies the shared recency weight for Words, Cloze, and Sentences. Future timestamps after a device-clock rollback contribute zero age weight; older attempts retain the existing cap of two after 48 hours. Each exercise keeps its other selection and grading rules.

`services/progressBackup.ts` owns a versioned, 5 MB JSON backup for eight whitelisted settings/progress datasets. Shared pure reader normalizers validate imports before any write; unknown/missing fields and future versions are rejected. Restore replaces datasets with rollback on storage failure and reloads to invalidate active caches. Browser storage cannot provide a multi-key transaction; a failed rollback is reported explicitly. Device IDs, cloud outbox keys, media caches, and unrelated origin storage are excluded.

`freelang-mastery-v1` stores successful-turn counts scoped by exercise, native/target language pair, input mode, and spoken Words variant. Counts are capped at five, the largest configurable goal. Selection excludes mastered items; a completed deck renders an explicit reset control. Mastery resets do not clear detailed statistics or daily points.

The Words card reads its visible success count from the same cached session used by retirement. Completed themed decks receive their current practice context through `TabContent` and suggest up to three categories with remaining playable items in that exact scope. Suggestions load only on completion, use two workers and one mastery snapshot per scan, and refresh on progress changes. The central `practiceCategory` navigation action persists the selected category and clears selected-item state and query parameters. Alphabet/Syllables do not receive themed category context. Continuing never invokes a mastery reset.

Mastery sessions cache selection reads and refresh after relevant storage events or successful local writes. Each successful turn also compares fresh persisted scope counts with the session's last persisted snapshot, so a reset wins before its storage event arrives. Unsaved session progress remains usable while storage is blocked and can be persisted when storage recovers; a changed persisted scope takes precedence. Unreadable storage retains session progress and defers writes rather than overwriting other scopes with an incomplete ledger. This is browser-local consistency, not an atomic cross-tab transaction or cross-device sync.

Word and Spelling identities retain the English key when the active language pair has no differing forms across entries. Otherwise, the key encodes the English identity and exact NFC-trimmed native/target forms. Compact generated metadata identifies varying languages without loading every level at startup. Level inventories are cached by both native and target language because their identities depend on that pair. Legacy ambiguous English-only counters remain stored but cannot close every meaning; historical daily/backend/detailed-stat keys are unchanged.

`services/cloud.ts` calls the optional Worker at `https://freelang-api.serge-the-dev.workers.dev`. The frontend can register an anonymous device and report completed card/sentence results. The backend source and schema are in `worker/`.

| Endpoint | Purpose |
| --- | --- |
| `POST /api/user` | Register/update an anonymous device |
| `POST /api/score` | Report a word-card result |
| `POST /api/sentence-score` | Report a sentence result |
| `POST /api/progress-events` | Idempotent delivery of queued card/sentence events |
| `GET /api/leaderboard` | Read anonymous rankings |
| `GET /api/my-stats` | Read device-specific cloud statistics |

`services/cloudOutbox.ts` stores up to 1,000 immutable per-event keys with stable IDs. Startup, reconnect, and bounded backoff retry serialized deliveries with a ten-second request/body deadline. Web Locks coordinate tabs when available; immutable keys and server deduplication protect fallback concurrent sends. Queue/storage failures preserve local practice and show a local-only notice. `CloudSyncStatus` exposes delivery state in Preferences. These reports do not provide account login or cross-device synchronization of the local daily ledger.

The additive `worker/migrations/0001_progress_events.sql` creates receipt-triggered atomic score updates. Duplicate event IDs do not repeat increments; conflicting reuse is rejected. Legacy endpoints remain compatible. Deploy this migration and Worker before the new frontend; a legacy backend's missing endpoint leaves reports queued. `node --experimental-strip-types --test scripts/cloud-events.test.mjs` checks SQLite deduplication and rollback.

## PWA and responsive layout

`web/public/manifest.json` defines the installed **Language** name, standalone portrait display, `/cards` start URL, icons, and black splash background. Theme metadata follows the selected light/dark appearance separately from the splash background.

`web/public/sw.js` uses network-first app navigation with a cached shell fallback, cache-first immutable hashed assets, and network-first other GET assets. Standalone files such as `/illustrations.html` and the audio diagnostic keep their own cache key; partial media responses are not stored as complete cache entries. Runtime cleanup deletes only old `freelang-v*` caches, preserving explicit downloads and unrelated origin caches.

`services/offlineDownloads.ts` and `components/OfflineDownloads.tsx` manage the lesson pack and Preferences downloads. `main.tsx` calls `autoDownloadLessons()` after startup and on reconnecting; it saves the pack when the stored version differs from the page's `offline-build` marker, fails silently, and respects data-saver and the `freelang-offline-auto-off` flag set by removing saved lessons. Hashed assets already in any cache are reused instead of downloaded again. Fonts are bundled from `@fontsource-variable` packages through `fonts.css`, so they are part of the pack. Vite emits `offline-manifest.json` listing every bundled asset and the public app files. All lessons are a small complete app pack; selected audio levels/languages can accumulate separately. App files download into a per-build cache; an HTML build marker prevents mixing a shell from another deployment. A stable metadata cache publishes the complete pack only after every file is stored, so failed/cancelled upgrades preserve the prior complete pack. Offline navigation prefers that pinned shell. Inventory verifies the pack's asset keys before labelling it ready and counts partial staged files for removal. User-requested storage persistence is optional and browser-controlled.

`services/offlineStorage.ts` stores published recordings by normalized text and language in a separate durable cache. `sharedSpeech.ts` checks it before network discovery; warmed metadata enables synchronous playback to semantic local URLs. The service worker returns full or Range responses from that cache. Downloader errors are distinct from unpublished catalog states; bounded read-only batch lookups never queue generation. Downloads continue while moving between app tabs, stop on page close, and retain completed files for retry. The service worker keeps the latest 300 successful dictionary proxy responses in `freelang-dictionary-v1` as an offline fallback. Remote speech recognition, new dictionary lookups, and cloud services remain outside the offline guarantee; no recognition model engine is bundled.

`services/offlineStorageChanges.ts` coordinates mutations with Web Locks where available and notifies other tabs after storage changes. Locked cleanup retains the current and previous complete build; browsers without Web Locks retain build caches until explicit removal. Generation checks prevent an older audio-index refresh from restoring removed entries. `hooks/useOfflineInventory.ts` orders UI reads/actions, refreshes on focus and storage notifications, and clears unverified saved status after read failures.

Lesson downloads reject HTML responses in place of JavaScript/CSS, including bad staged files from an earlier attempt. Navigation errors and invalid/incomplete pinned packs fall back to a usable cached shell; unsuccessful responses never replace the good runtime shell.

The app uses a practice toolbar, a card area that can scroll when needed, and labelled bottom navigation. Card content should wrap at narrow widths and enlarged font sizes; do not force a no-scroll layout that clips controls. WebKit standalone viewport handling and safe-area spacing are platform-specific. Native iOS audio, microphone UI, and Android/iOS installed surfaces require physical-device checks in addition to browser tests.

## Checks and release

See the [README](../README.md#checks) for commands and the repository [delivery instructions](../AGENTS.md). Push reviewed commits on `main`, monitor **Deploy to R2** and **Platform Compliance**, then verify the deployed assets and affected flows. The frontend's normal release workflow does not deploy unrelated Worker schema changes automatically.
