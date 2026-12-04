# Shared pronunciation audio

Language Practice uses the FAS shared speech catalog for its public practice content. A ready recording is reused across apps when text and the immutable voice profile match. Device speech remains the fallback when the catalog has no matching profile, the clip is missing or pending, or recorded playback fails.

The vocabulary currently contains **986 cards across 20 levels, covering 821 distinct English word keys**, with translations in 16 languages. It also contains 400 sentence cards, alphabet decks, and Russian syllables. Repeated words across levels share a recording when their actual spoken text is identical.

## Current platform coverage

As of 2026-12-04 the public profile endpoint advertises only `zh-kokoro-v1-yunxi-v1`: Mandarin, Kokoro v1.0, voice `zm_yunxi`, AAC in MP4. Russian and the other languages keep device speech until matching shared profiles become available. The app and request script discover profiles dynamically; they never send Russian text to a Mandarin voice.

A generation request queues work; it does not mean a recording already exists. The shared catalog currently uses an explicit platform operator runner. Missing and pending clips continue using device speech until the platform publishes a ready rendition.

Platform contract: [community generation and the shared speech pilot](https://github.com/freeappstore-online/platform/blob/main/docs/community-generation.md#shared-speech-pilot).

## Request the library

Run **Actions → Shared audio library → Run workflow** on `main`:

- Leave `dry_run` off to associate existing ready/pending recordings and request up to 250 missing clips.
- Enable `dry_run` to inspect coverage using only public profile and lookup reads. It never obtains credentials or submits generation requests.
- Run again after the next UTC day to request more missing recordings. There is no scheduled job.

The workflow uses GitHub Actions OIDC with audience `https://api.freeappstore.online`. FAS verifies that the request comes from this app's pinned repository on `main`. No long-lived token is stored in this repository or shipped to the browser.

The script imports only curated TypeScript data from `web/src/data/level*.ts`, `sentences*.ts`, alphabet pronunciations, and syllables. It normalizes text to NFC, trims outer whitespace, and deduplicates by voice profile and text while preserving case, punctuation, accents, and internal spacing. It rejects invalid/control characters and clips over 500 characters. Learner speech, typed input, and private documents are never generation inputs.

The platform accepts batches of at most 100 clips and currently permits 250 new clips per app and 2,000 platform-wide per UTC day. Ready and pending clips can be associated without using the new-generation budget. If a request receives HTTP 429, the script stops submitting and reports successful and deferred counts. It does not claim deferred recordings were queued or generated.

Local coverage inspection and tests require Node 22 and no dependency installation:

```sh
node --experimental-strip-types scripts/request-audio.mjs --dry-run
node --experimental-strip-types --test scripts/request-audio.test.mjs
```

Only the workflow can queue recordings with this script. Its JSON summary includes counts, states, and supported language codes; it prints neither text inputs nor credentials.

## Playback

The public endpoints are `GET /v1/generation/speech/profiles`, `POST /v1/generation/speech/lookup`, and `GET /v1/generation/speech/:clipId`. Lookup is read-only and creates no jobs. A ready response supplies a versioned audio URL; apps reuse that rendition rather than maintaining private copies of the same generated words.

Playback speed is applied by the app and does not change the shared clip identity. Recorded playback and device speech use the same cancellation and completion path, so microphone capture starts after the prompt and leaving a card cancels its audio.
