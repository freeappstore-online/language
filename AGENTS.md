# Language app delivery instructions

## Delivery

- Implement requested fixes, run appropriate checks, commit them, integrate them into `main`, and push `origin/main`. Pushing `main` starts the established Deploy to R2 workflow.
- Do not end work with completed changes only in the local working tree. The user explicitly requires completed fixes to be committed and released, unless they specifically ask to hold them.
- Monitor deployment and compliance workflows. Verify the release before reporting it as live; state any limitation on direct production verification.
- Keep unfinished concurrent work out of a release. Use separate reviewed commits or isolated worktrees when needed.
- Do not claim design-only proposals or research findings are implemented.

## Issue workflow

- Create a separate GitHub issue in `freeappstore-online/language` for each distinct user-reported problem or requested feature.
- Assign a separate agent to investigate and implement each item. Reuse the original issue for corrections and follow-up verification of the same item.
- Record findings, validation, and the released commit/deployment in the relevant issues.

## Checks

- Run checks appropriate to the change. The app provides `pnpm test`, `pnpm --filter @freelanguageapp/web lint`, and `pnpm build`.
- Audio-request script checks must remain read-only unless generation is explicitly part of the task. Never confuse queueing an audio request with a published recording.
