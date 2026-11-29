# ADR-0041: Current-State Resumption And Next Rewrite

Status: Accepted

Renumbered from ADR-0039 when merged with the parallel ADR-0039 (plain policy) from origin/main.

Date: 2026-11-13

## Context

Second CatPaw 5 field review (2026-11-08 to 2026-11-13), on two boards:
ergouzi-space (18 active Work) and lowcode-all (64 Work, 8 active). It included a
multi-session delivery: one coordinator, parallel worktree sessions, a pause, an
Agent taking over from another host, and a hand-back. Two resident Agents on
lowcode-all answered a read-only questionnaire.

What works: 444 of 693 checks since CatPaw 5 were captured; 121 failures were
retained; the takeover Agent resumed W-024 from WORK.md and LOG.md alone.

Failures observed:

| Failure | Evidence |
|---|---|
| Resumption shows stale state | The hook clips the start of Next. FR-2026103003's Next is 17 dated bullets, oldest first, so every session sees "2026-11-08 ... 0.11.1" while production runs 0.15.6. One Agent wrongly reported a missing deploy record as a result. On ergouzi-space, a 200-character clip cut "do NOT merge" from W-024's Next. |
| Next turns into a journal | FR-2026103003's Next is about 14k characters and its LOG.md is 314 KB. Both Agents append, because several sessions write the same WORK.md. A hand edit bypasses the board lock, and a rewrite can silently drop another session's fact. |
| The hook hides relevant Work | The hook shows the last 10 active Work by ID. On ergouzi-space, 8 were hidden, including W-023 and W-024, which were waiting for staging. |
| Accepted Gaps crowd the hook | Four accepted Gaps with an identical reason are printed in full on every session start. |
| Converter placeholder never acted on | 9 Work across both boards, 5 of them active, still carry "Condense the imported schema 2 record ..." in Next, written by `convert.mjs`. Agents treat it as out-of-scope noise. |
| Decisions section unused | 3 of 4 recent Work on ergouzi-space and 58 of 64 on lowcode-all leave `## Decisions` empty. The policy routes decisions to `catpaw note`, while the template keeps the section. User choices end up buried in Next. |
| Note without text | `catpaw note <id> --body-file f` fails with "Missing text." |

Questionnaire, two resident Agents on lowcode-all:

- Both named the stale head of Next in the hook as the largest source of
  misleading resumption. One Agent misreported a missing deploy record because
  it read the board before a parallel session's entry landed; "Next last changed
  at T, K entries since" would have caught it.
- Both said they append to Next because rewriting could drop another session's
  fact and because LOG.md is too large to read. Both would keep Next as a few
  lines of current state if a rewrite kept the old Next in the log, refused to
  overwrite a concurrent change, and length was warned. One Agent asked to keep
  showing the (short) Next in the hook together with the latest check.
- Both left the converter placeholder alone: it reads like an instruction with
  no owner or trigger, and the Work was outside their task.
- Both want Decisions kept for standing constraints only, dated, with superseded
  lines marked; user choices currently land in Next, Gap reasons, notes or host
  memory.
- Both wrote uncovered edge cases into check summaries, docs or commit messages
  instead of `gap add`, because they only record Gaps that block finishing.
- One Agent resumed after context compaction from host memory alone, without
  `catpaw status`. Handoffs went into host session briefs.
- Check outputs were pointed at a Git-ignored, periodically cleaned directory.

## Decision

1. **Resumption brief.** For each active Work, the hook and `status` show:
   - last activity time;
   - when Next was last set, and "K entries since", with the titles of the
     last one to three entries;
   - Next in full when it is at most 1200 characters; a longer Next is not
     shown, only its length and a hint to rewrite it. Next and open Gaps are
     never clipped mid-text, so a clause such as "do NOT merge" cannot be cut;
   - open Gaps in full; accepted Gaps as a count with their IDs.

   Work is ordered by last activity. The hook gives the full brief for the five
   most recently active Work; the rest stay visible as one line (ID, status,
   title, last activity) instead of being hidden. `status` without an id gives
   every active Work in full. `status <id>` lists the entries since Next was set
   (at least 5, at most 20) and the Next hash. `updated` becomes a full UTC
   timestamp instead of a date; this is a format change, not a new field.
2. **`catpaw next <id> <text | --body-file f>`.** Replaces Next under the board
   lock and records the previous Next as a Note, so nothing is lost. The Note
   carries `next`, a short hash of the new Next; `start --next` tags its first
   Note the same way. "Next set" is the newest entry whose `next` matches the
   current Next; after a hand edit it is reported as unknown. An optional
   `--if-unchanged <hash>` refuses the write if Next changed since it was read.
   `status` warns when Next exceeds 1200 characters. Hand edits of WORK.md
   remain allowed.
3. **Converter.** `convert` stops writing the placeholder sentence into Next.
   Cleaning boards that were already converted is user data and needs separate
   authorization per board.
4. **Policy wording.**
   - Next is the rewritten current state, not a log; rewrite it with
     `catpaw next`.
   - Decisions holds only standing constraints that bind later work, each dated,
     user decisions with a quote; a superseded line is marked in place. One-off
     choices go into a Note.
   - A handoff goes into a Note body, not only a pointer to a host-specific path
     or a host session brief.
   - Resuming after context compaction is resumption: read `catpaw status` again.
   - A long-lived side effect a session started (server, container, sensitive
     data copy) is recorded as a Gap until cleaned up.
   - Uncovered edge cases are Gaps, not prose in a check summary, document or
     commit message.
5. **`note` with only `--body-file`** uses the first non-empty body line as the
   summary.
6. **Low-priority warnings** (output only):
   - show `parent` next to child Work;
   - warn when a repository in `repos` no longer exists (for example, a removed
     worktree);
   - warn when `--output` points outside the project or into a Git-ignored path.

Rejected:

- `handoff` and `resource` commands, a `decide` command, a `waits-on` field, and
  writer-path conflict detection. Notes, Gaps, Decisions, `parent` and `block`
  already cover them. Writer conflicts stay with rule 5 (Agent-owned); no
  conflict was observed.
- Copying `--output` files into the board: only 5 of 212 recorded check
  outputs point outside the project; a warning is enough.
- Showing only "relevant" Work in the hook: relevance to the current task is
  not knowable by CatPaw.
- Dropping Next from the hook entirely: once Next is current state it is the
  most useful line; the length limit and "Next set" time handle the stale case.
- Attributing dirty snapshot state to sessions: out of scope with the shared
  checkout problem below.

## Consequences

- One new command (`next`) and one optional Note field (`next`, the hash of the
  Next it set), justified by the stale-state and append-only failures above.
  The concept set stays Work, Check, Gap, Note.
- Version, `package.json` and CHANGELOG need updating; the `updated` timestamp
  change affects existing boards on their next write only.
- Out of scope, for workspace practice: a board tracked in Git and shared by
  parallel sessions mixes other sessions' uncommitted LOG entries into one
  commit, and the snapshot carries their dirty state.

## References

- [ADR-0035](0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)
- [ADR-0036](0036-captured-checks-board-lock-and-format-integrity.md)
- [ADR-0038](0038-forward-and-record-check-stdin.md)
