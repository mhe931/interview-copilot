# Copilot: scrollable question and answer history (#8)

**Module:** Copilot, Sessions

**Layers:** Frontend, Desktop, Backend

## Story

As a person using InterviewCopilot in a live conversation, I want the current
question and answer to stay prominent while previous question-and-answer pairs
remain available in compact, scrollable disclosures, so that I can revisit
context without hiding essential controls or growing either desktop window.

## Acceptance criteria

```gherkin
Scenario: keep the current answer prominent
  Given at least one completed answer and a newer streaming answer
  When the live assistant is shown
  Then the newest question and answer remain at the top with the existing
       streaming, cancellation, modifier, prepared-answer, and microphone controls

Scenario: inspect prior answers in reverse chronological order
  Given several completed answers with distinct questions and answers
  When the assistant history is shown
  Then earlier answers are listed newest first
  And each compact disclosure retains its associated question and answer
  And disclosed answers start collapsed

Scenario: operate disclosures with mouse and keyboard
  Given a collapsed history item
  When it is activated with a mouse, Enter, or Space
  Then its associated answer is expanded
  And its expanded state is clear to assistive technology
  And the control has a visible keyboard focus indicator

Scenario: contain long and growing content
  Given a long historical answer or an expanding streamed current answer
  When the window is at a representative main-window or overlay size
  Then the Electron window keeps its existing dimensions
  And content scrolls inside the available assistant area
  And no essential control becomes unreachable

Scenario: preserve inspection position
  Given the user has scrolled through historical answers
  When new streamed tokens arrive for the current answer
  Then the history scroll position is not changed

Scenario: synchronize both desktop windows
  Given the main window and overlay subscribe to the same session
  When an answer streams, completes, or is replaced
  Then both windows show the same current and historical question/answer pairs
  And each saved answer appears once

Scenario: retain persisted history across app flows
  Given a session with saved answers
  When the app window is reopened or the ended session is started again
  Then its history remains available in the same session
  And a duplicate session still starts with no copied answer history
```

## Out of scope

- Changing any Electron window's current default, minimum, or resizable dimensions.
- Changing answer generation, storage, capture, prepared-answer, or Zoom behavior.
- Adding or migrating database tables/columns.
- Copying answer history into Duplicate sessions.
- Rendering history in the browser extension overlay.

## ATLAS checklist

- [x] Architect: shared UI history from persisted transcript answers plus live
  answer events; stable saved-answer identity; fixed-window, internal-scroll
  layout.
- [x] Trace: initial transcript load, answer start/delta/done events, session
  remount, reopen, restart, duplicate, and cross-window subscriptions.
- [x] Link: existing transcript API/repository, session events, `LiveAssistant`,
  `AnswerCard`, main session page, and overlay.
- [x] Assemble: focused tests first; expose saved IDs; implement shared
  history/disclosures/layout; validate source and builds.
- [x] Source stress-test: ordering, pairing, mouse/keyboard, long wrapping,
  scroll retention, stale events, duplicate delivery, restart persistence, and
  Duplicate isolation.
- [ ] Installed acceptance: observe the actual overlay history at 440x360 and
  both installed windows synchronized; the actual 1200x800 main window was
  observed, but overlay acceptance was blocked by the app lifecycle.

## GOTCHA

```text
=== GOALS ===
Add bounded, accessible, synchronized answer history to the main assistant and
desktop overlay without changing behavior, data semantics, or window dimensions.
=== ORCHESTRATION ===
Add tests first; expose stable saved answer identity; build shared history state
and disclosure UI; validate type/lint/tests/build; inspect both Electron windows;
commit, push, review, merge only after required checks; back up, install, and
verify the normal per-user Windows app from an identifiable revision.
=== TOOLS ===
Existing React, TypeScript, Tailwind, Vitest, Electron, .NET, EF SQLite,
GitHub Actions, pnpm, and electron-builder. No dependency is required.
=== CONTEXT ===
Issue #8, existing LiveAssistant/AnswerCard, persisted Transcript answers,
answer.started/delta/done WebSocket events, Start again and Duplicate behavior.
=== HEURISTICS ===
Persisted records are authoritative. Use stable answer IDs for deduplication;
never infer identity from answer text. Do not programmatically scroll on token
updates. Prefer native buttons and semantic lists, clear ARIA state and focus,
natural wrapping, and a single bounded internal history scroller.
=== ARGS ===
Current Electron sizes remain 1200x800 for the main window and 440x360 for the
overlay. Latest persisted answer is the prominent current answer after reopen;
when a new answer starts it moves into reverse-chronological history. Duplicate
continues to create an isolated session with no copied answers.
```
