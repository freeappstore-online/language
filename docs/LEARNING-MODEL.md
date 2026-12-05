# Learning model and level completion

This is the design review for [#40](https://github.com/freeappstore-online/language/issues/40). The mastery ledger is tracked in [#36](https://github.com/freeappstore-online/language/issues/36), level percentages in [#39](https://github.com/freeappstore-online/language/issues/39), and content expansion in [#38](https://github.com/freeappstore-online/language/issues/38). Recommendations below do not imply that the proposed exercises have been built.

## What the app currently teaches

The current app provides a useful foundation in word meanings, script familiarity, spelling patterns and controlled sentence practice. Its numbered levels are thematic content groups such as Basics and Society; they are not validated proficiency stages.

| Existing practice | Evidence it provides | What it does not establish |
| --- | --- | --- |
| Words Touch | Recognizing a target word's native-language meaning from choices | Recalling or using that word without choices |
| Words Speak: pronunciation | Producing text that speech recognition matches to a displayed word | Independent vocabulary recall or acoustic pronunciation quality |
| Words Speak: meaning | Giving a native-language meaning for a target word | Producing the target word in conversation |
| Spelling | Identifying or saying a missing letter | Writing an entire word or freely composing text |
| Cloze | Supplying a missing word in a supplied sentence | Understanding a longer message or generating a new sentence |
| Sentences | Repeating a supplied sentence with sufficient transcript agreement | Spontaneous speech, listening comprehension or a dialogue |
| Alphabet / Syllables | Letter readings and recognized initial syllables | General language proficiency |

Phrases are the short-sentence filter, not a second content bank. Manual and automatic Sentences controls both record speech; the manual control is not yet a genuine touch-only sentence exercise. STT feedback checks recognized text, not a phonetic assessment.

## A percentage that is honest and computable now

Use **level practice completion** for the combined number, with an exercise breakdown. Keep retirement counters separate by exercise, language pair, input mode, and the spoken Words variant. Reaching the configured number of successful turns closes an item in that particular scope; wrong attempts and skips do not advance it.

For each available exercise scope, calculate:

```text
scope completion = distinct eligible items whose success count >= goal
                   / distinct eligible items in this level
```

Use four equally weighted exercise families:

| Family | Proposed aggregation |
| --- | --- |
| Words | Mean of Touch recognition, spoken pronunciation, and spoken meaning completion |
| Spelling | Mean of independent Touch and Speak completion |
| Cloze | Mean of independent Touch and Speak completion, using normalized missing-word identities |
| Sentences | Fraction of sentence IDs closed in either existing speech-control mode |

The level percentage is the mean of available family fractions, multiplied by 100. Average unrounded fractions and round only for display. An available but unattempted scope is zero; omit a family only when the level genuinely contains no eligible items. Use actual exercise eligibility rules for spelling and cloze denominators. At full completion every included component must be complete. Do not display a rounded 100% for an incomplete level.

Example: Words 100%, Spelling 80%, Cloze 60%, Sentences 40% gives **70% level practice completion**. A 90% summary still has unfinished work; its breakdown should show where. The equal weights are an understandable product convention, not research-validated learning weights.

Count a sentence ID once even if it appears under both Phrases and Sentences views. For the two existing sentence speech controls, an item counts as closed when either control's independent count reaches the goal; do not add two partial counts together. The same learned word form may belong to multiple themes, so closing it can contribute to more than one level. Different visible translations stay separate even when an English key repeats: learning `fire` as `огонь` cannot close `увольнять`. Keep Alphabet and Syllables separate from themed-level percentages because they are language-wide foundations.

Changing the learning goal, language pair, exercise progress, or content membership can change the percentage. Adding useful material can legitimately reduce a previously complete level's percentage. Do not mix this measure with daily points or historical answer accuracy.

## What is missing from the foundation

The Council of Europe's CEFR describes language use through reception, production, interaction and mediation, including listening/reading, spoken/written production, conversation and clarification. It also treats lexical, grammatical, phonological and sociolinguistic abilities as distinct parts of a profile. This supports showing skill differences rather than interpreting one card-completion number as overall proficiency. [CEFR Companion volume, chapters 2–5](https://rm.coe.int/common-european-framework-of-reference-for-languages-learning-teaching/16809ea0d4).

Nation and Yamamoto's four-strands framework balances understanding messages, producing messages, deliberate language study and fluency development. The current card exercises mainly support deliberate study. Adding more cards improves coverage but does not by itself supply that broader balance. The framework concerns learning opportunities and time, not a formula for weighting app scores. [Applying the Four Strands to Language Learning, pp. 167–169](https://www.wgtn.ac.nz/lals/resources/paul-nations-resources/paul-nations-publications/publications/documents/yamamoto-four-strands.pdf).

Two cumulative correct answers are a useful configurable stopping rule, not evidence of lasting retention. Choice-based guessing and repeated visible prompts can satisfy it. Keep the requested retirement behavior, but describe it as completed practice rather than proof that a word is permanently known.

## Bounded next steps

These are proposals, not implemented features:

1. **Understand before repeating.** Reuse recorded words and sentences for audio-first meaning questions, including short directions and announcements. Hide the transcript until answering. Keep this listening-comprehension evidence separate from repeating audio.
2. **Recall without supplied answers.** Add native prompt → target word recall and the planned sentence word-tile builder, followed later by typed or spoken answers without tiles. Show translations after an attempt when they would otherwise reveal the answer.
3. **Reuse language to accomplish a task.** Build short situations such as finding a platform, checking a booking or asking someone to repeat. Introduce a few related words and useful chunks, then combine them in varied sentence contexts. Include questions, negation, quantities, tense and polite requests gradually rather than creating a disconnected grammar quiz bank.
4. **Revisit completed material.** Add an optional scheduled review path with later retrieval checks. Preserve completion history separately from what is due for review, so forgetting does not erase prior effort and initial retirement does not imply permanent retention.
5. **Practise interaction and fluency.** Later add turn-taking, clarification and short read/listen-and-respond tasks using mostly familiar material. Measure task success and appropriate use separately from speech-transcript matching.

For the current content expansion, Travel is a useful theme when it teaches practical functions: location, destination, price, time, reservations, problems, help and requests for clarification. Prioritize usable chunks and sentence contexts over a longer list of loosely related nouns. Original examples and translations still need semantic and language review; thematic grouping alone does not establish a CEFR level.

## Implementation boundaries

The immediate release can add transparent level percentages and more content using the existing mastery data. It should not change the independent retirement rules or call the percentage fluency, a CEFR score, or the percentage of a language learned. Future comprehension, recall, review and interaction work should receive their own acceptance criteria and progress tracks when they actually exist.
