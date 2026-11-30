# ADR-0043: Lanes, Dispatches And Reports On The Board

Status: Deferred

Accepted on 2026-11-29 at 16:55Z and deferred the same day by the user
("冷却并试跑") after an independent review. Its premise of session identity
had been removed by ADR-0044 at 16:34Z in another session, and no
multi-agent feature here has yet failed under existing commands. Nothing in
this ADR is to be implemented until a trial lane run on existing commands
records what they cannot do. The text below is kept as written.

Two trial rounds on existing commands (2026-11-29 and 2026-11-30, three lanes,
summarised in [ADR-0045](0045-board-guidance-and-completion-proof.md)) produced
no failure that a new command would have prevented. This ADR stays Deferred.
The trial did observe the cause behind the path-scoped snapshot: another
lane's write, or the lead's commit, moves the whole-repository snapshot.

Date: 2026-11-29

## Context

The user runs the Atlas project (`tech-atlas-platform`) as one lead session
plus seven fixed lanes, each a separate Agent session, with an optional third
level under a lane. The rules live in repository files
(`docs/handoff/relay.md` sections 6, 10 and 12). The lead dispatches numbered
assignments, lanes report in a fixed five-part format, and the lead reconciles
each report against Git before committing.

What the lead reported as working: per-file blob reconciliation when several
lanes edit one worktree, one writer per file, verified / inferred / unverified
kept apart, append-only logs with corrections.

What it reported as failing, all maintained by hand today:

- Lane status tables, dispatch counters and handoff headers go stale within
  days; a sync pass on 2026-11-29 found six of seven lane handoff files stale.
- The report format is a convention. A missing blob, a missing "unverified"
  line or an inference written as verified is caught only by reading. One
  report on 2026-11-29 (S2 #32) claimed a verification that had not happened.
- Unverified items are spread over dozens of log rows with no single view.
- Items waiting on the user are buried in the roadmap; the user sees them only
  when the lead compiles a summary.
- On 2026-11-23 a third-level session moved a document section into a new file
  and no one could say who had made the change.

ADR-0035 put team sync and orchestration out of scope and removed delegation
fields. The first assessment in this session was therefore to map lanes onto
existing child Work and add nothing but a path-scoped snapshot. The user
rejected that on 2026-11-29: "我可能不仅仅是在 Claude 里使用 Catpaw，也可能会在
Codex 里使用。Codex 的能力不像 Claude 这么丝滑，所以还是需要把这个机制做进去的。"

In Claude Code the dispatch, the report and the wake-up all travel over host
session messaging. Without it, the convention "files are the channel" needs a
host-neutral place, and the board is the one both hosts already read.

Facts checked on 2026-11-29 with codex-cli 0.172.0 on the user's machine:

| Fact | Evidence | State |
|---|---|---|
| Commands run by `codex exec` see `CODEX_THREAD_ID` and `CODEX_SESSION_ID` | one read-only `codex exec` printing its environment, 16:23Z | verified for exec; interactive sessions not probed |
| Codex supports a SessionStart hook | `codex features list`: `hooks stable true`; `~/.codex/hooks.json` runs `catpaw hook session-start` | configured; not observed firing in this session |
| Codex has no enabled cross-session messaging | `agent_message_board`, `wake_on_agent_messages`: under development, false; `multi_agent_v2`: stable, false | verified as flags on this install |
| An idle Codex session may not be woken by a message | the user's cmux reference notes this from earlier use | reported, not re-tested |
| A Codex process started from a Claude Code session inherits `CLAUDE_CODE_SESSION_ID` | same probe: both variables present | verified |

The last row is a defect in the current runtime: `hostSession` checks the
Claude variable first, so a Codex reviewer launched from a Claude session is
stamped as that Claude session and its independent Check is refused. Presence
of both variables does not say which host is the inner one.

Two further facts from code:

- The snapshot is per repository: `HEAD` plus one hash of all uncommitted
  changes. With several lanes in one worktree, any lane's edit, and any
  checkpoint commit by the lead, makes every other lane's Checks stale.
- From `tech-atlas-platform/` the installed CLI resolves the board at the
  Space root (verified with `catpaw status`). A lane Work there must name the
  sub-repository in `repos`.

## Decision

Keep the four nouns. A lane is a Work; a dispatch, a report and a question for
the user are Notes with a marker. Add one Work field, two commands and a few
flags. The board carries the channel and the ledger; it does not send
messages, wake sessions, commit or grant anything.

### Lanes and owned paths

- A lane is a child Work (`parent`), started with
  `catpaw start "<title>" --parent <id> --repos <repo> --paths <a,b>`.
- New frontmatter field `paths`: literal files or path prefixes relative to
  the board root, each inside a repository in `repos`. No globs.
- `paths` is the lane's in-flight scope, not its area of responsibility. The
  replay below shows scope being agreed per assignment and crossing areas that
  another lane is responsible for. The CLI maintains the field: it is the
  union of the paths of the lane's unsettled dispatches (see Rounds).
- Two open Work on one board may not hold overlapping paths at the same time.
  `start`, `dispatch --paths` and any other path change are refused on overlap
  and name the other Work. This is rule 5 enforced instead of restated in
  every dispatch.
- For a Work with `paths`, the snapshot is content-based: a hash over the
  sorted list of every file under its paths (tracked, or untracked and not
  ignored) with its Git blob hash. `HEAD` is not part of it, so edits outside
  the paths and commits that leave owned content as it is do not change the
  snapshot. The manifest used by reports is the subset of those files that
  differ from `HEAD` or are untracked, with `deleted` for removed files.
- Work without `paths` keeps the repository snapshot of ADR-0035.

### Dispatch

`catpaw dispatch <id> "<text>" [--paths <a,b>] [--body-file <file>]` appends a
Note with `dispatch: <n>`, where `n` counts dispatches on that Work. A dispatch
is pending until a report names it. Pending dispatches are listed first in
`catpaw status`, in `catpaw status <id>` and in the SessionStart hook output
for that Work, so an executor that only reads the board still sees them.

There is no acknowledgement record. Status shows the dispatch time and whether
another session has written to the Work since.

### Report

`catpaw report <id> "<summary>" --dispatch <n[,m]>` appends a Note with
`report: <n>` and, filled in by the CLI rather than typed by the Agent:

- the file manifest of the current snapshot (path and blob);
- the self Checks on that snapshot with their results, each marked as run by
  CatPaw with saved output or as asserted by the Agent;
- the open Gaps.

It is refused when there is neither a self Check on the current snapshot nor
an open Gap: a report must state what was verified or what was not. Inference
stays in the summary text and is not counted as either.

A dispatch may be reported more than once; the latest report is the current
one and earlier ones stay in the log. A report names at least one dispatch and
may name several.

A lane may write a dispatch on its own Work, for work the user asked for
directly in its session or to propose a scope. The record carries the session,
so the lead sees who opened it. Edits to files that no open Work holds are
invisible to reports; `catpaw status <parent>` lists dirty files in the
repositories in scope that no open Work holds, which is how a change of
unknown origin shows up.

### Receiving a report

No new command. `catpaw check <id> <result> "<covered>" --independent
--report <n>` compares the manifest of report `n` with the worktree and
prints every reported file whose blob changed and every owned file that is
dirty but absent from the report. `passed` is refused while either list is
non-empty; `failed` is always recordable. The printed manifest is the list of
files the lead may stage. Staging and committing stay with the lead.

### Rounds

A lane lives for weeks and takes many assignments, while its files must be
free for other lanes between assignments and its open Gaps often outlive the
assignment that raised them. Rules 2 and 4 are therefore applied per round and
rule 3 per Work.

- A round is one dispatch from its record to its settlement. Its paths are
  held from the dispatch on.
- A round is settled when `check passed --independent --report <n>` is
  recorded for a report naming it. Besides the blob comparison, the CLI
  refuses that Check unless rules 2 and 4 hold on the report's snapshot: the
  latest self Check there is not failed or blocked, and for `risk: high` a
  passed self Check exists and the reviewer is qualified under ADR-0040.
  Open Gaps do not prevent settlement; they stay on the Work.
- Settlement releases the paths of the named dispatches. The Check is recorded
  on the snapshot before the release. Nothing is rewritten: the round's Checks
  stay in the log bound to that snapshot and simply no longer match the
  lane's later snapshots.
- `catpaw dispatch <id> --withdraw <n> "<reason>"` releases a round without a
  report. It is refused while any file under that round's paths differs from
  `HEAD`, so abandoned edits are dealt with before the paths are freed.
- With no path held, the snapshot is the constant `none`. Checks recorded then
  (a production observation, a review of the lane as a whole) bind to it and
  stay current until the next dispatch.
- `finish` on a lane is refused while a dispatch is unsettled or a Gap is
  open, and otherwise evaluates the current snapshot as today. A `risk: high`
  lane with nothing held and at least one settled round needs no further self
  Check and review: rule 4 was applied to every round.
- When several dispatches are unsettled, a report's manifest covers all held
  paths, but settlement releases only the dispatches the report names. Files
  of the others stay held and show up again in the next report.

A failure found after settlement does not reopen the round. It is recorded as
a failed Check or a Gap on the lane and answered by a new dispatch.

### Who counts as an implementer

ADR-0040 made the session that wrote the `started` Note an implementer. A lead
starts lane Work and later reviews it, so `started` and `dispatch` Notes no
longer make a session an implementer. Self Checks, reports, Gap changes,
status changes and Next rewrites still do. Rule 4 still needs a self Check,
which can only come from an implementer session, and a qualified review from a
different one.

### Questions for the user

`catpaw note <id> --ask "<question>"` appends a Note with `ask: <n>`;
`catpaw note <id> --answer <n> --quote "<user's words>"` closes it. Open asks
are listed in their own section of `catpaw status`, across the board, oldest
first. They do not block `finish`; `finish` prints them.

An ask is neither `blocked` (most do not stop work) nor a Gap (nothing is
unverified). It is a Note that stays visible until answered.

### Relayed words

`--quote` on `note --answer` and on Decisions accepts `--via <session>`; the
record then shows the quote as relayed. `approve` and `gap accept` refuse
`--via`: an approval or an acceptance is recorded in the session where the
user said it. CatPaw does not read host transcripts; checking a relayed quote
against one remains the Agent's work.

### Status for a parent

`catpaw status <parent>` lists each child: status, last activity, the session
of its latest implementer record, pending dispatches, the latest report and
whether a review on it passed, open Gaps and open asks. For the latest report
it also derives, from blobs alone, whether the reported files are unchanged in
the worktree, changed since, or already equal to `HEAD`; no commit id is
recorded. Notes a lane wrote after the lead's last dispatch or review are
listed as waiting for the lead, since a lane's scope proposal reaches a Codex
lead only this way. Depth is one by
default so a lead sees its lanes and not their sub-lanes; `--depth` widens it.

### Not added

- Permission fields (who may commit or push). A ledger field that reads like a
  grant would be taken as one by the next session; rule 1 stands. Limits go in
  Acceptance and Decisions with the user's words.
- Committing, pushing or staging on anyone's behalf.
- Message transport or waking sessions. After a dispatch is written, the
  executor learns of it at its next session start or when someone prompts it.
- Reading host session transcripts.
- Exporting board state into repository handoff files. Repository files stay
  the handoff surface for people and Agents without the board.

## Consequences

The dispatch number, lane status, the "unverified" view and the list of items
waiting on the user come from records instead of hand-kept tables. A report
cannot omit its files or claim verification without a Check. Blob comparison
on receipt is one command.

ADR-0035's "not in scope: team sync" is narrowed: CatPaw still does not
orchestrate, but it now records the exchange between sessions. ADR-0040's
implementer definition changes as stated above.

Costs and limits:

- Two commands, one field and four Note markers are added to a model whose
  audit found most structure unused. The trial below decides whether each one
  stays.
- In Codex the mechanism is only as live as session starts and the user's
  prompts; nothing here makes it as immediate as Claude Code messaging.
- A lane Work's Next and the repository handoff file may become two copies of
  the same state. If the trial shows that, export stops being optional.
- Session identity is wrong for a host started inside another host until
  `hostSession` is fixed. Lanes across hosts depend on that fix; it is tracked
  separately because it already affects ADR-0040 reviews.
- The model still assumes mistaken, not adversarial, Agents.

## Open Questions

Questions 1–3 were decided by the user on 2026-11-29 ("都按提议"):

1. An open ask does not block `finish`.
2. `gap accept` keeps making a session an implementer, also when a lead
   records the user's acceptance for a lane; revisit after the trial.
3. A dispatch needs no explicit acknowledgement.

Still open:

4. How should the inner host be chosen when both session variables are set?
   Candidates: nearest host process among ancestors; a host-specific per-call
   variable such as `CODEX_TOOL_CALL_ID`. Neither is tested.
5. Do Codex sub-agents share their parent's `CODEX_THREAD_ID`? Still open from
   ADR-0042.

6. A Check that CatPaw runs in a shared worktree builds with other lanes'
   in-flight files present. In the replayed chain the executor built from a
   clean copy of the base commit plus its own files. Should CatPaw say
   anything about where a captured Check ran? Proposed: no; state it as a
   limit.
7. Answered by the Rounds section, which the user accepted with the ADR on
   2026-11-29 ("可以，接受 ADR"); question 8 stands as proposed. The
   alternative considered was one child Work per dispatch, which needs no
   round rule because a done Work stops holding paths. It was not chosen
   because a Work with an open Gap cannot be done: in the replayed chain files
   were committed while "origin of the screenshot" and "parameter count
   unconfirmed" stayed open, and the same file was needed again by the next
   assignment minutes later. Releasing files has to be separate from closing
   Gaps.
8. A settlement Check from an unqualified reviewer on a `risk: high` lane is
   refused under Rounds. Should it instead be recorded without settling, as
   ADR-0040 does for unrecognizable sessions? Proposed: refuse, since a
   recorded pass that does not release paths would read as accepted.

## Paper Replay

Done on 2026-11-29 with the user's permission, from the Atlas lead's log rows
J252–J255, its session transcript for 2026-11-26T05:29Z–08:42Z (cross-session
messages and Git commands only) and the S2 #32 exchange of 2026-11-29. Nothing
was run; this is a reading of the records against the proposed commands.

| What happened | Under this ADR | Result |
|---|---|---|
| Executor proposed a scope and waited for "可以"; the lead answered in 15 s with six conditions | Lane Note, then `dispatch --paths` | Covered after adding per-dispatch paths and the "waiting for the lead" listing |
| Scope crossed four site components, media files and a document another lane is responsible for (`docs/design-system.md`), by the lead's decision | Lane-wide path prefixes with refusal on overlap would have blocked it or forced a scope as wide as `site/` | Changed: `paths` is in-flight scope per dispatch, at file granularity |
| Report listed 5 files with blobs, 2 of them new binaries; 3 of the 5 came from the user's direct request in the executor session, outside the assignment | Manifest is taken from held paths, so all five appear without being typed; the lane opens its own dispatch for the direct request | Covered if the lane opened that dispatch before editing; otherwise the three files are listed as dirty and held by no Work |
| Verified: dev and production builds, link check, two viewport widths. Unverified: parameter count unconfirmed, screenshot origin, publishable or not | Checks; three Gaps; the last two also asks, answered by the user 2 h 40 min later in the executor session | Covered |
| Lead compared blobs, looked at both images, committed, pushed, replied with the commit id | `check --independent --report`; commit and push by hand | Covered; commit id replaced by the derived "equal to `HEAD`" state |
| User overturned the lead's assignment in the executor session ("不标"); executor reverted and reported the item as not done | Decision with the user's words in the lane Work; report closes the dispatch | Covered as text; no structured link between the decision and the dispatch it overturns |
| Lead recorded a site-wide user decision (D181) it had not witnessed | Decision on the parent Work with `--via` | Covered |
| Executor asked another lane to restart a dev server and that lane copied the lead | Plain Notes | Not modelled, by intent |
| S2 #32: report stated a worktree fact as checked that was carried over from an old record; the lead found it by checking and sent it back | `report` would not refuse: the claim could be recorded as an asserted self Check | Not prevented. Changed: reports mark each Check as run or asserted, which shows the lead where to look |
| S2 #32: corrected report with a new blob for the same file | Second report on the same dispatch; `check --report` on the first would list the changed blob | Covered after allowing several reports per dispatch |
| Agent-written times disagreed with message times (a report dated eight minutes after it was sent) | The CLI stamps records | Covered |

Observed pace: four scope–approve–report–commit rounds in about three hours,
the last two within four minutes, each hop delivered by host messaging while
the user watched the executor session. Without messaging every hop waits for
a session start or a prompt. The board does not change that.

## Validation

Before implementation is accepted:

- Run one lane with a Claude Code lead and a Codex executor on a small scope.
  The Atlas lead proposed lane S7; the choice is the user's.
- Observe: whether asks reach the user without a compiled summary, whether
  Next and the handoff file are written twice, and how long a dispatch waits
  unseen in Codex.

## References

- [ADR-0035](0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)
- [ADR-0040](0040-risk-high-review-needs-another-session-or-a-person.md)
- [ADR-0042](0042-user-approval-by-quote-instead-of-terminal.md)
