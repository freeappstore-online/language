# Shared pronunciation audio

Language Practice uses the FAS shared speech catalog for its public practice content. A ready recording is reused across apps when text and the immutable voice profile match. Device speech remains the fallback when the catalog has no matching profile, the clip is missing or pending, or recorded playback fails.

The vocabulary currently contains **1,002 cards across 21 levels, covering 837 distinct English word keys**, with translations in 16 languages. It also contains 420 sentence cards, alphabet decks, and Russian syllables. Repeated words across levels share a recording when their actual spoken text is identical.

## Profile coverage

The investigation on 2026-12-04 found only `zh-kokoro-v1-yunxi-v1` in the public profile endpoint: Mandarin, Kokoro v1.0, voice `zm_yunxi`, AAC in MP4. This is a dated observation, not a permanent support list. The app and request script discover profiles dynamically; they never send Russian text to a Mandarin voice. Use a dry run to inspect present coverage.

A generation request queues work; it does not mean a recording already exists. Missing and pending clips continue using device speech until the platform publishes a ready rendition. This repository contains no local Russian recording pack; the shared-content and legacy-recording assessment remains tracked in [#18](https://github.com/freeappstore-online/language/issues/18) and [#19](https://github.com/freeappstore-online/language/issues/19).

Platform contract: [community generation and the shared speech pilot](https://github.com/freeappstore-online/platform/blob/main/docs/community-generation.md#shared-speech-pilot).

## Request the library

Run **Actions → Shared audio library → Run workflow** on `main`:

- Leave `dry_run` off to associate existing ready/pending recordings and request up to 250 missing clips.
- Enable `dry_run` to inspect coverage using only public profile and lookup reads. It never obtains credentials or submits generation requests.
- Run again after the next UTC day to request more missing recordings. There is no scheduled job.

The workflow uses GitHub Actions OIDC with audience `https://api.freeappstore.online`. FAS verifies that the request comes from this app's pinned repository on `main`. No long-lived token is stored in this repository or shipped to the browser.

The script imports only curated TypeScript data from `web/src/data/level*.ts`, `sentences*.ts`, alphabet pronunciations, and syllable example words (for example `менять`, rather than the isolated `ме`). It normalizes text to NFC, trims outer whitespace, and deduplicates by voice profile and text while preserving case, punctuation, accents, and internal spacing. It rejects invalid/control characters and clips over 500 characters. Learner speech, typed input, and private documents are never generation inputs.

The script submits batches of at most 100 clips and plans at most 250 new requests per run. The platform enforces its own daily limits and may reject requests. Ready and pending clips can be associated without using the new-generation budget. If a request receives HTTP 429, the script stops submitting and reports successful and deferred counts. It does not claim deferred recordings were queued or generated.

Local coverage inspection and tests require Node 22 and no dependency installation:

```sh
node --experimental-strip-types scripts/request-audio.mjs --dry-run
node --experimental-strip-types --test scripts/request-audio.test.mjs
```

Only the workflow can queue recordings with this script. Its JSON summary includes counts, states, and supported language codes; it prints neither text inputs nor credentials.

## Playback

The public endpoints are `GET /v1/generation/speech/profiles`, `POST /v1/generation/speech/lookup`, and `GET /v1/generation/speech/:clipId`. Lookup is read-only and creates no jobs. A ready response supplies a versioned audio URL; apps reuse that rendition rather than maintaining private copies of the same generated words.

Playback speed is applied by the app and does not change the shared clip identity. Recorded playback and device speech use the same cancellation and completion path, so microphone capture starts after the prompt and leaving a card cancels its audio.

The active Words deck preloads **ready recordings only**, prioritizing the displayed card. Two low-priority workers download into an in-memory cache bounded to 64 clips / 8 MiB, with a 512 KiB per-clip limit. Active playback holds a lease so eviction cannot revoke its recording. Leaving the deck or disabling audio cancels its remaining preload work. Each preloaded recording is also written to the durable offline audio cache described below, so practised words play offline later; removing a language's audio in Preferences clears them. This does not preload every mode or make browser TTS instantaneous: the operating system/browser may use a remote voice and still depend on network quality.

`services/audioRecording.ts` validates preload responses before retaining a playable blob: full HTTP 200 audio, no partial-response range, a nonempty body, and the actual byte limit. Unencoded declared lengths must match the body; compressed transfers are checked against decoded bytes rather than compressed transfer length. Invalid responses are discarded so a later preload can retry instead of reusing a bad blob. This validates response completeness and media type, not pronunciation quality or physical audibility.

Explicit **Offline downloads** in Preferences are separate from that temporary preloader. Users choose a language and level selection (or all levels) and save published word, sentence, alphabet, and syllable-example recordings in Cache Storage, without the temporary 64-clip / 8 MiB cap. Catalog lookups are read-only batches of 20, with at most two recording downloads at a time. Missing/pending/unavailable clips are counted rather than generated; a language without a published voice is reported explicitly. Network, invalid-response, and quota failures stop the job and retain completed files. A later attempt skips saved recordings and checks the remaining selection again.

Durable recordings use semantic language/text keys and are checked before remote profile discovery. When the browser reports offline, unsaved clips skip catalog lookups and use the existing device-speech fallback; profile warming still hydrates saved recording metadata without fetching remote profiles. The service worker serves local recording URLs, including byte Range responses for media playback after a cold restart. Metadata is warmed for synchronous gesture playback; when discovery is still asynchronous, the existing explicit Retry audio path handles iOS gesture restrictions. User downloads survive normal service-worker runtime-cache cleanup. Removing a language deletes its durable recordings; an active session may still hold temporary preloaded audio until it closes.

`speech.speak()` serves automatic prompts. Explicit card, speaker, and keyboard audio actions use `speech.speakFromGesture()`. A preloaded or freshly known recording starts synchronously during the gesture; an unknown recording is discovered before considering browser synthesis. A missing preload alone must not bypass a ready recording. If iOS blocks playback after asynchronous discovery, **Retry audio** starts that recording from a new explicit gesture rather than retrying on unrelated taps or silently falling through to synthesis. iOS does not queue the previous empty-utterance primer. Device speech uses the full language locale and prefers a matching local voice when one is available.

If device speech reports an error or does not start within three seconds, the app exposes an audio error and **Retry audio**. It does not resolve that prompt as successfully completed and silently start the microphone. A failed prompt is retried only through an explicit audio action; unrelated taps do not repeatedly speak it. Unsupported speech engines show an explanation without an ineffective Retry control.

Where supported, `services/audioSession.ts` requests the browser's `playback` category before synthesized or recorded prompts, releases it after playback, and restores `auto` before microphone capture. Explicit recovery reasserts the category through `auto` first. Ownership leases prevent a stale completion from resetting a newer playback session. This controls supported page audio; it does not guarantee control over the system's browser-speech session. On the affected iPhone, this request did not make browser speech audible while Silent mode was on. WebKit also documents stale media categories after media-process resets. See [AudioSession types](https://developer.mozilla.org/en-US/docs/Web/API/AudioSession/type), [WebKit #264473](https://bugs.webkit.org/show_bug.cgi?id=264473), and [WebKit #323104](https://bugs.webkit.org/show_bug.cgi?id=323104).

After synthesis starts, a separate duration-aware watchdog catches a missing end event instead of leaving “Playing audio…” indefinitely. Neither a start event nor an end event proves that audio reached the phone's speaker.

## Silent playback and microphone diagnostics

The user confirmed on 2026-12-05 that turning Silent mode off resolved the reported silence on their iPhone 15 Pro (iOS 27.2.1, Safari 27.2). With Silent mode on, the recorded “hello” was audible while the English browser-voice test remained silent despite reporting playback. This confirmed cause replaces the earlier speculative voice-loading and routing explanations for that report; it does not establish identical behavior on every iOS version.

In **Preferences → Speech speed**, use **Test English audio** and **Test learning-language audio**. These test pronunciation independently of the card-audio toggle. The diagnostics show an iPhone/iPad-specific reminder to turn Silent mode off if browser pronunciation is silent. If English works and the learning language does not, inspect the reported voice error. Also check media volume and Bluetooth/AirPlay output. Turning word audio off allows practice to continue without waiting for a prompt.

Leaving Preferences cancels its active test and prevents a delayed recording lookup from starting diagnostic audio on the destination screen. Cancellation belongs to that request; it does not stop a newer card prompt, including one that reuses the same phrase. Browser voice selection first matches the full requested locale (for example, `en-US`), preferring a local voice within that locale, then falls back to another voice of the same language. This improves dialect selection and does not override Silent mode.

Native apps can configure their own [AVAudioSession playback category](https://developer.apple.com/documentation/avfaudio/avaudiosession) to play through Silent mode. Safari's [web speech properties](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance#instance_properties) expose no equivalent native-session switch. The [Audio Session integration contract](https://w3c.github.io/audio-session/#audio-source-and-sink-integration) covers page media, Web Audio and microphone tracks, without a speech-synthesis integration. Consequently, the app does not offer a misleading “ignore Silent mode” toggle for browser voices. Recorded pronunciation is a viable media path, but requires matching ready recordings; a diagnostic recording does not supply missing word audio.

The same panel includes a native player for a bundled spoken “hello” WAV and **Reset sound route and play recording**. This reference bypasses browser synthesis and shared-catalog discovery. Its source and public-domain rights are recorded in `web/public/audio/README.txt`. Comparing the file with the speech tests helps separate synthesis from general media/output-route problems; the app cannot detect audibility or Silent mode automatically.

On iOS Chrome, Auto microphone mode waits for **Tap to speak** on each answer rather than automatically restarting capture after card changes or no-speech results. Hold mode remains available. Browser permission prompts, microphone indicators, and any “access allowed” infobar are native UI; the app cannot suppress them.

Unit tests model gesture restrictions, missing voices, startup timeouts, retries, cancellation, and prompt-to-listening order. Headless browser checks prove the app's control flow, not audible output from an actual iPhone or the appearance of native microphone UI. The Silent mode cause in [iOS audio (#23)](https://github.com/freeappstore-online/language/issues/23) was confirmed by the user on their physical phone. Any future Silent mode override requires separate physical validation; [iOS Chrome microphone prompts (#25)](https://github.com/freeappstore-online/language/issues/25) also require device verification.
