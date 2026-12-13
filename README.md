# Language

A language-practice PWA with Words, Alphabet, Russian Syllables, Spelling, Missing word, and sentence pronunciation exercises.

**Live:** [language.freeappstore.online](https://language.freeappstore.online) · **Category:** Learning

The curated local content contains 1,002 word cards (837 distinct English keys), 420 sentences across 21 themes, and translations in 16 languages. Ready pronunciation recordings come from the shared FAS speech catalog; browser speech supplies the fallback.

Every lesson and practice screen is saved for offline use automatically after the app opens online. Preferences → **Offline downloads** shows the saved status and can also save available pronunciation recordings by language and selected levels. Downloads persist across app restarts. Recordings for practised words and dictionary results already looked up are also kept. Speech recognition, new dictionary lookups, and cloud features may still require internet; speech-recognition models are not downloaded.

Sentences Touch builds answers from word tiles and works with downloaded lessons without a microphone. Preferences also provides JSON progress backup/restore and pending cloud-report status; reports retry after reconnecting, without synchronizing local progress between devices.

## Development

Use Node 22 and pnpm 9.15.4. The app package declares Node ≥20.19; the audio-maintenance scripts use Node 22's TypeScript stripping.

```sh
pnpm install
pnpm dev
```

`pnpm dev` starts the Vite web app. The optional anonymous-progress backend lives in `worker/`; its endpoint is configured in `web/src/services/cloud.ts`.

## Checks

```sh
pnpm test
pnpm --filter @freelanguageapp/web lint
pnpm build
node --experimental-strip-types --test scripts/request-audio.test.mjs
node --experimental-strip-types scripts/update-word-mastery-forms.mjs --check
```

The audio-script tests are read-only. Generation requests are a separate, explicitly operated workflow; see [audio operations](docs/AUDIO.md).

## Delivery

Commit and integrate reviewed changes into `main`, then push `origin/main`. GitHub Actions runs **Deploy to R2** and **Platform Compliance**. Check both workflows and verify the public app before reporting a change as live. The normal production path is the repository workflow, rather than the legacy `cf:deploy` convenience script.

For card changes, check a narrow mobile viewport, enlarged card text, touch/swipe and keyboard input, retry limits, and scoring. Browser tests can model speech events but cannot prove audible playback or native home-screen appearance on an actual phone.

## Documentation

- [Practice modes, preferences, scoring, and known gaps](docs/PRACTICE.md)
- [Learning model and level-completion formula](docs/LEARNING-MODEL.md)
- [Content packs and the Travel theme](docs/CONTENT.md)
- [Architecture and code ownership](docs/ARCHITECTURE.md)
- [Audio playback, diagnostics, and generation](docs/AUDIO.md)
- [Illustration review and attribution](docs/ILLUSTRATIONS.md)
- [Implemented work and open follow-ups](docs/ROADMAP.md)
- [Refactoring approach](docs/REFACTOR-PLAN.md)
- [Repository delivery instructions](AGENTS.md)

## License

Application code is MIT. Bundled third-party illustrations retain their own licences and credits; see [illustration documentation](docs/ILLUSTRATIONS.md) and the shipped [credit page](https://language.freeappstore.online/illustrations.html).
