# Refactoring approach

The former inventory in this file described obsolete inline statistics panels, dictionary components, and duplicated gesture/voice code. Those extractions are already present; do not use the old line counts or delete-list as instructions.

## Current baseline

- `App.tsx` composes `useAppState` and `AppShell`; `TabContent` loads screens lazily.
- Dictionary, speech controls, recognized text, Skip, illustrations, and statistics panels live in `components/practice/`.
- `useSwipeGesture` owns pointer/click behavior; `useVoiceCycle` owns prompt/listen/grading transitions.
- `useCardAttempts` and `cardAttempts` own retry policy; each mode records only terminal outcomes.
- Appearance roles are shared through `cardAppearance`, including a separate choices role.
- The audio service centralizes shared-recording/device-speech playback, cancellation, errors, and explicit gesture retries.
- Data levels and ready audio are loaded on demand; the app does not preload the entire library.
- The word-round hook loads initial scores once and memoizes display data. Fallback transliteration reuses a bounded 256-entry LRU for exact text/language pairs, rather than recomputing unchanged readings during card drags. This does not change the transliteration library's bundle cost.

See [Architecture](ARCHITECTURE.md) for the current code map and [Practice](PRACTICE.md) for behavior that refactors must preserve.

## When to refactor

Prefer a bounded change when repeated code represents the same policy, a lifecycle bug has a shared cause, or a measurement identifies unnecessary work. Keep different exercise semantics explicit: Spelling accepts a letter, Cloze accepts a missing word, and sentence matching has a pass threshold. Similar card markup alone does not require a universal exercise engine.

Before changing a hot path, record the symptom or measurement: startup chunk size, repeated render/lookup work, gesture failures, stale timers, or duplicate scoring. A smaller source file is useful when it also gives responsibilities clearer boundaries; it is not by itself proof of better runtime performance.

## Preservation checks

For changes to practice lifecycle or shared hooks, verify the affected modes with:

- Correct and wrong answers, all retry limits, terminal scoring, and unscored Skip.
- Navigation during feedback, pending speech lookup, playback, and microphone capture.
- Touch taps and swipes starting on both card body and answer controls; pointer cancellation and keyboard activation after a drag.
- Listen first, inline translations, recognition display, and no answer giveaway in the relevant quiz.
- Narrow mobile widths and enlarged card fonts without clipping or nested interactive buttons.
- Explicit iOS playback gestures and visible audio failures; browser stubs do not replace physical-device sound checks.

Run the repository's relevant tests, lint, and build. Commit/integrate/push reviewed work and verify the normal deployment; do not leave a completed refactor only in a local tree. Keep documentation synchronized with any changed ownership or behavior.

## Sweep tracking

The December 2026 sweep is tracked as [bug fixes (#33)](https://github.com/freeappstore-online/language/issues/33), [targeted refactoring (#34)](https://github.com/freeappstore-online/language/issues/34), and [documentation (#35)](https://github.com/freeappstore-online/language/issues/35). Record concrete findings and final validation there instead of accumulating another unverified dead-code list here.

The follow-up sweep tracks separate reproduced findings: [sentence gestures (#43)](https://github.com/freeappstore-online/language/issues/43), [mastery session consistency (#44)](https://github.com/freeappstore-online/language/issues/44), [regional voice selection (#45)](https://github.com/freeappstore-online/language/issues/45), [ambiguous Words choices (#46)](https://github.com/freeappstore-online/language/issues/46), and [diagnostic audio cleanup (#47)](https://github.com/freeappstore-online/language/issues/47). The scoped refactors remove Sentences' duplicate pointer state machine, extract voice selection into a pure policy, centralize persisted mastery snapshots, and give screen-owned audio an explicit cancellation handle. They do not introduce a universal exercise engine or claim measured startup improvements.

The Russian repetition follow-up reopens [retirement (#36)](https://github.com/freeappstore-online/language/issues/36): normal same-scope retirement passed real-card regression checks, so visible progress must not be described as a reproduced retirement fix. [Completed-category suggestions (#48)](https://github.com/freeappstore-online/language/issues/48) adds an explicit onward path using shared completion context and the existing mastery ledger, without silently resetting or pooling exercises.

The offline follow-up reuses [downloads (#49)](https://github.com/freeappstore-online/language/issues/49) for cache integrity, concurrent mutations, and recording-index consistency, and [refactoring (#34)](https://github.com/freeappstore-online/language/issues/34) for ordered inventory reads and action feedback. [Failed content loads (#50)](https://github.com/freeappstore-online/language/issues/50) adds a shared resource-loading hook and reload recovery while preserving each mode's scoring. [Settings persistence (#51)](https://github.com/freeappstore-online/language/issues/51) keeps session edits usable when writes fail. These changes address reproduced failures; they do not claim offline recognition models or measured startup improvements.

The next sweep tracks [saved statistics (#52)](https://github.com/freeappstore-online/language/issues/52), [saved preference validation (#53)](https://github.com/freeappstore-online/language/issues/53), and [clock-rollback weighting (#54)](https://github.com/freeappstore-online/language/issues/54), with invalid ready-recording responses following the original [preload issue (#5)](https://github.com/freeappstore-online/language/issues/5). Shared helpers cover identical attempt-stat fields, bounded audio reading, and recency weights. They preserve exercise-specific grading and do not claim that the broader audio latency/coverage issue is closed.

The interaction follow-up reuses [swipe handling (#43)](https://github.com/freeappstore-online/language/issues/43) for owned-pointer cancellation and adds [microphone input ownership (#56)](https://github.com/freeappstore-online/language/issues/56). The small shared hold-input hook preserves separate voice-cycle and grading policies. Cloze fixes align [single-word inventories (#55)](https://github.com/freeappstore-online/language/issues/55), [explicit item selection (#57)](https://github.com/freeappstore-online/language/issues/57), and [combining-mark fallback tokens (#58)](https://github.com/freeappstore-online/language/issues/58). They do not reset mastery or claim physical microphone/assistive-technology verification from simulated inputs.
