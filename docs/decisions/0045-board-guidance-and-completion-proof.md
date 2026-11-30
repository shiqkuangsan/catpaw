# ADR-0045: One Ledger For One Agent Or Several

Status: Proposed

Second draft, 2026-11-30. The first draft (four pillars: task board,
collaboration guidance, handoff guidance, completion proof) was put on hold on
2026-11-29 after an independent review and is in Git history at `bd8a7bd`.
This draft is narrower. It follows the review and two trial rounds run on
existing commands. It is not accepted; it waits on real use (see Open
Questions).

Date: 2026-11-30

## Context

ADR-0035 positioned CatPaw 5 as a delivery ledger and stated what it is not: a
task tracker, a method library, an orchestrator or a permission system. It put
team sync out of scope.

A count of native records on the user's boards since 2026-11-02, observed at
2026-11-29T17:30:35Z in the [field-trial usage evaluation](../evaluations/5.x-field-trial-usage.md),
supports the ledger: 120 Work, 677 of 977 Checks run by CatPaw, 176 failed
Checks kept, 117 Gap-add events and 20 Gap-accept events. The audit baseline
behind ADR-0035 had 8 captured Checks of about 260 and 9 failed or blocked
results of about 1170.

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
- The session-start brief shows Next and the first line of up to three
  records added since, not the dispatch text; the executor has to open the
  Work.
- A lane's open Gap reaches the user only through the lead or the brief.

The lead started each executor with a prompt that named its Work. Whether a
session finds a dispatch from the brief alone was not exercised.

Not exercised: a dispatch nobody starts an Agent for, interactive Codex, an
executor that leaves its scope or reports falsely, two lanes editing the same
lines, long interleaved work.

## Decision

CatPaw stays the delivery ledger of ADR-0035. Its four exclusions stand: not
a task tracker, method library, orchestrator or permission system. One item
changes. ADR-0035 lists "team sync" as not in scope; that item is replaced by:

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
  a parent: 14 of 120 native Work have one, and the five the review sampled
  were one Agent splitting follow-up work.

### What CatPaw provides

| Part | Form | Guaranteed by the CLI |
|---|---|---|
| Completion record | Checks bound to a snapshot, Gaps, `finish`, `gate`, review for `risk: high` | Commands only add Checks and Notes and never rewrite one (the files can be edited by hand; `gap close` removes the Gap line and logs it); a failure stays in the log; `finish` refuses on an open Gap or a non-passed latest Check on the current snapshot, and `gate` re-checks finished Work on its finish snapshot. Not guaranteed: that a failed Check still blocks after the code changes (only `risk: high` must have a passed Check), that a Check covers the acceptance, that an asserted Check was performed, or who recorded an `--independent` Check (ADR-0044). |
| Handoff | Next, notes, the session-start brief | The brief is generated from records. What an Agent writes in them is not checked. |
| View | `status`, generated from the same records | Read-only. No record type exists only to feed a view. |
| Guidance | The policy text | Nothing. It is text. |

The name is "completion record that can be checked", not "trustworthy proof".

### Guidance

The policy covers how to use the ledger. Since 5.6.1 that includes two things
for several sessions: Checks belong to the whole repository state (finish
before committing; a reviewer waits until writers have stopped), and the
convention for handing work over and reporting back described below.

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

### Guidance first

The user, 2026-11-30: "catpaw 更多的是指导, 我不希望每一步卡的太死. 到时候做任务的时候,
看了一堆东西发现是 catpaw 卡住了, 导致还得处理 catpaw."

CatPaw guides and records. It stops an Agent only where a false "done" would
be written: `finish` and `gate`. Everything else it notices is printed and
the command goes on. An Agent in the middle of a task should not have to
stop and repair CatPaw; when a refusal costs time without having prevented a
false "done", that is a defect to record, and a reason to turn the refusal
into a warning.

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

Refusals today, from a reading of the error sites in `src/runtime/lib/`:
`finish` and `gate` on the completion rules; state transitions (`finish` and
`approve` only on open Work, invalid `block`/`reopen`/`drop`); `next
--if-unchanged` when Next has changed; `start` with an existing id; lock
timeout; malformed arguments, ids and board schema. A new refusal is a new ADR.

Policy text has a lower bar: an addition to the policy needs a trial
observation or a recorded failure that it answers, named in the changelog
entry. Rewording and removal need neither.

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

- The generic layer for communication and reports is a convention over
  notes, described in the policy since 5.6.1. Nothing enforces it.
- The thin spots listed under Trial remain. The gate makes each wait for a
  recorded failure, which means the first such failure will be paid for.
- The trial was small: three lanes, well-behaved executors, a few minutes
  each. It does not show that concurrent writes are safe.

## On Acceptance

ADR-0035's scope list is read with the sentence above. The README gains that
sentence; its "is not" list stays. No code changes. Policy 5.6.1 is already
written and does not depend on this ADR.

## Decided

By the user on 2026-11-30:

- Project-specific collaboration is out; a generic layer that records and
  conveys communication and reports between sessions is in (quoted above).
- The policy describes the convention used in the trial ("写进 policy").
- Of the three decisions on the first draft ("三项确认"): the board not
  showing unstarted work stands; guidance as separate policy topics is
  replaced by a section in the policy; the warning on overlapping held paths
  lapses, as there are no paths.
- The "task board" of the user's position is `status` and the session-start
  brief; no board feature of its own is added ("对", in answer to that
  question).
- Additions to the policy need a trial observation or a recorded failure
  ("可以，设门槛").

## Open Questions

None open. This ADR waits on use: by the user's decision on 2026-11-30
("其他按你建议"), the brief is left as it is until a failure is recorded, and
the convention is to be used on a real lane of an existing project before
this ADR is decided.

## References

- [ADR-0035](0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)
- [ADR-0043](0043-lanes-dispatches-and-reports-on-the-board.md)
- [ADR-0044](0044-review-is-a-policy-rule-not-session-enforcement.md)
- [Field-trial usage](../evaluations/5.x-field-trial-usage.md)
