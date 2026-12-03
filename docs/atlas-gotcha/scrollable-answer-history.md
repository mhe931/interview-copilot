# ATLAS + GOTCHA brief: Scrollable answer history

Status: owner instructed implementation with complete acceptance criteria on
2026-12-03. Tracking: #8. Branch:
`issue/8-scrollable-answer-history`. Milestone: `v0.3 Supporting`.

## Goal and boundaries

Add synchronized, accessible question-and-answer history to the existing live
assistant in the main Electron window and meeting overlay. The newest answer
stays prominent. Older answers are newest first, compact, collapsed, and
internally scrollable.

Preserve window dimensions, streaming, stop/modifier controls, prepared-answer
labels, microphone intent, auto-answer, Zoom capture, provider selection,
credentials, settings, documents, and persisted session history. Do not add a
database migration, change Duplicate semantics, or add a dependency.

## ATLAS

### Architect

- Keep the current `LiveAssistant` and `AnswerCard` as the shared integration
  point for both desktop surfaces.
- Expose the existing `SuggestedAnswer.Id` through the transcript DTO. This
  stable persisted identity deduplicates event/persistence paths without
  guessing from question or answer text.
- On initial assistant mount, load the session transcript. Treat its newest
  persisted answer as current and all earlier records as history.
- Archive the terminal current answer when a newer answer begins. A new
  question cancels/replaces runtime state exactly as today; only completed
  persisted records become durable history.
- Use a compact non-exclusive disclosure list. The button names the question,
  exposes `aria-expanded`, and its answer panel wraps naturally.
- Use native fixed-size Electron windows plus bounded UI rows: an internal
  vertical history scroller with `overflow-y: auto`, stable gutter, and
  contained overscroll. Stream updates never call scrolling APIs.

### Trace

1. Main or overlay mounts for session S.
2. Load S's transcript and sort saved answers by persisted creation time.
3. Show the latest saved answer as current; show older saved records newest
   first in the history scroller.
4. Question/answer start event archives a terminal current answer in memory.
5. Deltas update only the current stream; `answer.done` marks it terminal.
6. A completed persisted answer ID from the event/refresh reconciles current and
   history by ID, so duplicate WebSocket delivery cannot duplicate a row.
7. Reopen or Start again remounts from the same persisted S transcript.
   Duplicate has a different session ID and continues to receive no copied
   answers.

### Link

- Backend: `TranscriptService.AnswerEntryDto` exposes the existing entity ID;
  no persistence or route change.
- UI API: `TranscriptAnswer` includes that ID.
- UI state: `useAnswerStream` continues owning current runtime behavior and
  reconciled persisted history.
- Shared display: `AnswerCard` remains the current card; a sibling history
  component renders older records.
- Main/overlay: both render `LiveAssistant`, so synchronization comes from the
  same transcript/event contract rather than duplicated desktop behavior.
- Electron: current 1200x800 main and 440x360 overlay dimensions remain
  unchanged and no IPC changes are needed.

### Assemble

1. Add focused failing UI and backend contract tests for IDs, initial history,
   streaming replacement, reverse ordering, pairing, disclosure mouse/keyboard,
   deduplication, fixed-size scroll regions, and session isolation.
2. Expose the persisted answer ID and implement shared state reconciliation.
3. Add the compact disclosure history and bounded layout in the shared live
   assistant, then adapt only the overlay/main wrappers needed for definite
   available height.
4. Run targeted tests, UI/desktop lint and typecheck, UI coverage, backend
   Release unit/integration/architecture checks, and affected builds.
5. Review the diff and test an actual Electron main window plus overlay at
   representative dimensions with multiple long completed answers and a live
   stream.
6. Commit/push the feature branch, update PR #TBD, wait for required checks and
   acceptance, merge, synchronize main, and remove the safely merged task
   branch.
7. Build from the merged identifiable revision. Back up the current per-user
   install and actual Electron/backend user-data locations, install without
   administrator rights, restore no data, and verify both installed windows.

### Stress-test

- Completed A/B/C answers followed by streaming D.
- Newest-first list order and exact A-to-answer-A pairing.
- Click, Enter, and Space activation; clear focus and expanded state.
- Long questions/answers, wrapping, overlay at 440x360, main at 1200x800.
- Scroll deep into history, then deliver many tokens and verify no scroll jump.
- Deliver duplicate/stale events and identical text with distinct IDs.
- Reopen the same session and Start again; persisted history remains.
- Duplicate creates a different session and no copied answers.
- Cancellation/error leaves runtime behavior and partial current text intact.
- Prepared origin/source labels and modifier controls remain visible.
- Both Electron windows show the same entries exactly once.

## GOTCHA

- Goals: #8 acceptance criteria; current answer prominent plus accessible
  bounded history in both desktop windows.
- Orchestration: tests, backend contract, shared UI/state/layout, validation,
  live UI inspection, PR checks/merge, rebuild/backup/install/installed UI.
- Tools: existing pnpm/.NET/Vitest/Electron/electron-builder; no new package.
- Context: `CLAUDE.md`, `docs/ai-workflow.md`, current session events and
  transcript persistence, Duplicate/Start again implementation.
- Heuristics: stable IDs, persisted records authoritative, session boundaries
  strict, no force-scroll on tokens, native keyboard behavior, visible focus,
  natural wrapping, no credential/personal-content diagnostics.
- Arguments: main 1200x800 and overlay 440x360 unchanged; user authorized issue,
  branch, commit, push, PR, merge after checks, build, backup, and per-user
  installation in the 2026-12-03 request.

## Modern web guidance

Generic, telemetry-disabled searches covered accessible disclosure controls,
preservation of scroll position, internal scrolling, and scrollable conversation
history. Retrieved `accessibility`, `accordion`, and `css-layout`. The initial
scroll-target guide does not apply because this feature must not move the
user's viewport as data streams.

## Guidance and blockers

Issue #8 has the required layer/type/priority/module labels and
`v0.3 Supporting` milestone. The current branch is task-isolated. A concurrent
modification to `.claude/hooks/block-npm.sh` appeared after issue creation; it
is unrelated, remains untouched, and must not enter the task commit. If it
prevents a hook, verification must resolve the hook issue without bypassing
checks or overwriting that work.

The installed app was not running during inspection. No microphone, provider,
credential, settings, or user-data mutation is needed before source
verification. Any active-meeting condition discovered before install stops the
install step.

## What we adjusted

- Reused the persisted transcript as the authoritative source and exposed its
  existing answer IDs. Cross-window/event/persistence reconciliation uses
  those IDs rather than comparing question or answer text.
- The latest persisted answer becomes the current card after reopen. Starting a
  newer answer archives the previous terminal answer; completion refreshes the
  authoritative session history. Start again and Duplicate retain their
  existing IDs/boundaries and copying behavior.
- Added one shared native-button disclosure list to the main assistant and
  overlay. Answers start collapsed, carry `aria-expanded`, preserve readable
  wrapping/focus, and scroll inside a bounded region without token-driven
  scrolling.
- Bounded the current answer and history at the existing Electron dimensions.
  The overlay's 440x360 shell is unchanged and now clips at the shell rather
  than growing the window; the 1200x800 main shell is also unchanged.
- Installed-runtime validation found that ASP.NET's URI origin matcher rejected
  the packaged app's configured `app://interview-copilot` preflight. Replaced it
  with an exact configured-origin predicate and an integration regression test;
  no wildcard or unconfigured origin is accepted.
- Source verification: UI 261/261, desktop 74/74, UI lint/typecheck/build,
  desktop lint/typecheck/build, and backend API Release build passed. UI line
  coverage is 97.55%; desktop line coverage is 98.19%.
- The full backend run produced 792/793 with the unrelated Deepgram
  `Should_NotSendKeepAlive_While_AudioKeepsFlowing` timing test failing once;
  integration and architecture suites passed, and that exact test passed when
  rerun alone. The focused saved-answer integration contract also passed.
- Final backend verification passed formatting, 108/108 integration tests and
  4/4 architecture tests. The 682-test unit run hit two unrelated concurrent
  Deepgram/timeout timing failures; both passed when rerun together in
  isolation.
- Built installer SHA-256
  `A4FA682683912496D08B1F915A364985DDA5DDA2211931A6ACB781D2C5957E28`
  from commit `830baa2` and installed it at
  `%LOCALAPPDATA%\Programs\InterviewCopilot\InterviewCopilot.exe`. The
  1200x800 main window, loaded packaged UI, installer, and shortcut were
  observed without elevation.
- Verified backups:
  `%LOCALAPPDATA%\InterviewCopilot\backups\issue8-premerge-ed1514e-20261203-115821`
  and `%LOCALAPPDATA%\InterviewCopilot\backups\issue8-pre-final-20261203-123923`.
  The current backend database passes `integrity_check` and has exactly the
  same one account, two sessions, 62 answers, five documents, and 828
  transcript segments as the pre-install backup. The encrypted auth file was
  restored byte-for-byte from backup and the packaged data-directory config
  was restored to its normal empty value.
- Installed-window verification used an isolated synthetic profile: a copy of
  the packaged backend with its own data directory, a local test-only model
  stub, and a synthetic account/session. The user's database was never opened
  for writing and the encrypted auth file was restored byte-for-byte afterwards.
- In the real installed windows: saved history loaded newest first with
  correct question/answer pairing in both the 1200x800 main window and the
  440x360 overlay; disclosures toggled by click, Enter, and Space with
  expanded/collapsed state exposed and a visible focus ring; questions asked
  from either window streamed in both, the previous current answer moved once
  to the top of history in both, and no entry was duplicated; the overlay
  history position stayed fixed during every streamed token; after closing the
  overlay and reloading, the latest saved answer was current and older answers
  were history, with the unsaved superseded answer correctly absent.
- The real compact overlay exposed nested scrollers, partially clipped
  modifier buttons, and a history viewport of about 54-84px. Commit `e8b588d`
  makes the overlay's top region the single scroller (no inner answer
  `max-h` when compact) and gives history a bounded `max-h-[45%]` share. Re-
  verified in the installed overlay: long answers wrap, Regenerate/Shorter/
  Longer are reachable, about 2.5 history rows show with internal scrolling,
  Stop answer is available while streaming, and the window stays 440x360
  through expand, collapse, streaming, and completion.
- Final installer SHA-256
  `62B512DC9CDEAC3F41C571775BA8936007FB530723C69B67E088F24B710F3D3C`, built
  from `e8b588d`; the installed UI bundle hash matches the build output.
- This fork registers no CI workflow runs (only the dynamic Copilot workflow)
  and `main` has no required checks, so validation relies on the local runs
  above. Microphone and Zoom capture were not exercised; their code paths
  were not changed.
