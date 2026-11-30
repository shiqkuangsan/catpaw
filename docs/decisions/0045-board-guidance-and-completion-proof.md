# ADR-0045: One Ledger For One Agent Or Several

Status: Proposed

Second draft, 2026-11-30. The first draft (four pillars: task board,
collaboration guidance, handoff guidance, completion proof) was put on hold on
2026-11-29 after an independent review and is in Git history at `bd8a7bd`.
This draft is narrower. It follows the review and two trial rounds run on
existing commands. It is not accepted; the Open Questions need the user.

Date: 2026-11-30

## Context

ADR-0035 positioned CatPaw 5 as a delivery ledger and stated what it is not: a
task tracker, a method library, an orchestrator or a permission system. It put
team sync out of scope.

A count of native records on the user's boards since 2026-11-02, observed at
2026-11-29T17:30:35Z in the [field-trial usage evaluation](../evaluations/5.x-field-trial-usage.md),
supports the ledger: 120 Work, 677 of 977 Checks run by CatPaw, 176 failed
Checks kept, 117 Gap-add events and 20 Gap-accept events. The audit baseline behind ADR-0035 had 8 captured
Checks of about 260 and 9 failed or blocked results of about 1170.

The same month shows the model being pulled outward. Eleven ADRs were written
(0035–0045). The review rule changed three times on one day (ADR-0040, 0042,
0044). ADR-0043 added a coordination mechanism in an area ADR-0035 excluded and
was accepted without a trial, 21 minutes after ADR-0044 had removed the session
identity it relied on. Multi-agent orchestration had entered the design three
times before (ADR-0013, ADR-0016, ADR-0023 to 0025) and was cut back each time.

On 2026-11-29 the user stated the intended position:
"我想把 catpaw 做成多 agent 的任务看板 + 协作指导 + 可交接指导 + 完成可信凭证",
and that one Agent and several must both be supported.

### Trial

Two rounds were run in this repository on 5.6.0 with no new command: a Claude
Code lead and `codex exec` executors, one child Work per lane, the dispatch as
a `note`, the report as Checks, Gaps, a `note` and Next.

| Round | Lanes | Result |
|---|---|---|
| 1 (2026-11-29) | One lane, two new files | Delivered, reviewed by the lead, committed |
| 2 (2026-11-30) | Two lanes at once in one worktree, one shared file, one lane `risk: high` | Both delivered in scope, no overwrite, reviewed, finished, committed |

No failure occurred that a new command would have prevented. Observed and not
yet a failure:

- Checks bind to the whole repository state. A commit, or another lane's
  write, moves the snapshot and leaves earlier Checks off the current one. A
  `risk: high` lane would then need new Checks for changes it did not make.
- A Check run by one lane also covers the other lane's uncommitted files, and
  the record cannot say which.
- A blob reported for a shared file was stale when the lead looked.
- The session-start brief shows Next, not the dispatch text; the executor has
  to open the Work.
- A lane's open Gap reaches the user only through the lead or the brief.

Not exercised: a dispatch nobody starts an Agent for, interactive Codex, an
executor that leaves its scope or reports falsely, two lanes editing the same
lines, long interleaved work.

## Decision

CatPaw stays the delivery ledger of ADR-0035. One sentence of that ADR is
replaced. Where it says CatPaw is not a task tracker and team sync is out of
scope, read:

> CatPaw records the delivery state of one Agent or several on one tree of
> Work, including what sessions hand to each other and report back, and shows
> those records to whichever session reads the board. It does not assign
> work, push messages, wake Agents or schedule.

### One Agent and several

- One Agent on one Work is the base case: 83 of 88 finished native Work were
  done the day they started.
- Several Agents use the same four nouns. A lane is a child Work; a dispatch
  and a report are notes; verification is Checks and Gaps. There is no
  multi-agent layer, mode or marker, and nothing is triggered by a Work having
  a parent: 14 of 120 native Work have one and those sampled were one Agent
  splitting follow-up work.

### What CatPaw provides

| Part | Form | Guaranteed by the CLI |
|---|---|---|
| Completion record | Checks bound to a snapshot, Gaps, `finish`, `gate`, review for `risk: high` | Records are append-only and consistent; a failure stays; `finish` and `gate` refuse on an open Gap or a non-passed latest Check. Not guaranteed: that a Check covers the acceptance, that an asserted Check was performed, or who recorded an `--independent` Check (ADR-0044). |
| Handoff | Next, notes, the session-start brief | The brief is generated from records. What an Agent writes in them is not checked. |
| View | `status`, generated from the same records | Read-only. No record type exists only to feed a view. |
| Guidance | The policy text | Nothing. It is text. |

The name is "completion record that can be checked", not "trustworthy proof".

### Guidance

The policy covers how to use the ledger, including what several Agents on one
worktree must know about it: Checks belong to the whole repository state,
finish before committing, a reviewer waits until writers have stopped
(5.6.1). The policy already says that CatPaw grants no permission.

### Communication and reports between sessions

Decided by the user on 2026-11-30: "我确实不打算做项目自己的协作, 仅仅是给 agent
多会话场景下, 通信和回报做通用层的记录和传达."

- Record: what one session hands to another and what comes back is written
  on the Work it concerns. Today a dispatch is a note on the lane's Work and a
  report is Checks, Gaps, a note and Next.
- Convey: the session-start brief and `status` show those records to the
  session that reads the board. This is pull. CatPaw cannot reach a session
  that does not read; pushing and waking belong to the host or the user.
- Generic only: the layer knows Work and records, not a project's roster,
  roles, numbering or file ownership. Those stay in the project's repository,
  as Atlas keeps them in `docs/handoff/relay.md`. CatPaw does not establish
  identity (ADR-0044).

Whether this layer needs more than notes is decided by the gate below. The
trial's weakest point here is conveyance: the brief shows the first line of a
dispatch, not its text.

### Gate for any addition

A new command, field, note marker, record type or refusal, whatever part it
is said to belong to, needs all three:

1. it concerns the state of a delivery in flight or its verification;
2. the CLI can establish it from files, Git or an exit code, not from what an
   Agent says about itself or about who it is;
3. a recorded failure shows that existing commands with guidance did not
   prevent it.

A read-only view over existing records needs 1 and 2 and a recorded case of
someone lacking it.

Refusals today: `finish` and `gate` on the completion rules; state transitions
(`finish` and `approve` only on open Work, invalid `block`/`reopen`/`drop`);
malformed arguments, ids and board schema. A new refusal is a new ADR.

### Effect on ADR-0043

ADR-0043 stays Deferred. Nothing in it meets condition 3 today.

| ADR-0043 item | Standing |
|---|---|
| Path-scoped snapshot, rounds | Closest candidate: the trial observed the cause. Wait for a recorded failure, and try one writer per worktree first. |
| Blob list of changed files, as a read-only command | Candidate once a lead records a missed or mismatched file. |
| Status grouped by parent | Read-only view; candidate once a lead records lacking it. |
| `dispatch`, `report`, `ask` commands and markers | Not added. Notes did the job in both rounds. |
| Refusal on overlapping paths, reviewer qualification, sessions, `--via` | Removed (ADR-0044). |

## Consequences

The position changes by one sentence and says how additions are admitted.
Multi-agent use is supported as it was exercised: by the existing commands.

- The generic layer for communication and reports exists today only as a
  convention over notes that the policy does not yet describe. Open
  Question 1.
- The thin spots listed under Trial remain. The gate makes each wait for a
  recorded failure, which means the first such failure will be paid for.
- The trial was small: three lanes, well-behaved executors, a few minutes
  each. It does not show that concurrent writes are safe.

## Open Questions

1. Project-specific collaboration is out and the generic record-and-convey
   layer is in (decided, see above). Open: whether the policy should describe
   the convention used in the trial (dispatch as a note on a child Work, what
   a report contains), and whether the brief should show a dispatch's text.
   The second is a change to the brief and has to pass the gate.
2. The three decisions the user made on the first draft ("接受三个提议") no
   longer fit: the board not showing unstarted work stands; guidance as
   separate policy topics is replaced by a paragraph in the policy; the
   warning on overlapping held paths has no paths to apply to. Confirm.
3. Whether to run a longer trial (interactive Codex, a dispatch left waiting,
   a real lane of an existing project) before deciding on this ADR.

## References

- [ADR-0035](0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)
- [ADR-0043](0043-lanes-dispatches-and-reports-on-the-board.md)
- [ADR-0044](0044-review-is-a-policy-rule-not-session-enforcement.md)
- [Field-trial usage](../evaluations/5.x-field-trial-usage.md)
