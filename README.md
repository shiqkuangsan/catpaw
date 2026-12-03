# CatPaw

[English](README.md) | [简体中文](README.zh-CN.md)

CatPaw is a delivery ledger for coding agents. It keeps local files next to the
project so that an agent's "done" can be checked and the work can be resumed by
the next session or agent.

It is not a task tracker, a method library, an agent orchestrator, or a
permission system. The primary agent owns judgment; CatPaw records what was
verified and what was not. It refuses a completion that the records directly
contradict: an open Gap, or a latest Check on the current code that did not
pass. Beyond that it records and reports; only `risk: high` Work must have a
passed Check and a review.

## Four Concepts

| Concept | Meaning |
|---|---|
| Work | One delivery: goal, acceptance, repositories in scope, decisions, Next; `open`, `blocked`, `done` or `dropped`; optionally `risk: high` |
| Check | A dated result (`passed`, `failed`, `blocked`, `not-run`), by `self` or `independent`, bound to the current snapshot of every repository in scope |
| Gap | Something acceptance needs that is not verified: `open`, or `accepted` by the user with a reason |
| Note | Any other dated record: decision, finding, handoff |

## What `finish` Checks

Each Check is bound to the code as it was recorded: the content of the files
in every repository of the Work, tracked and untracked, excluding files Git
ignores and the board. It does not depend on `HEAD` or the index. Committing
checked content as it is keeps the Check current; any change, addition or
removal of a file takes earlier Checks off the current code.

`catpaw finish` refuses a Work while it has an open Gap, or while the latest
Check on the current code is not `passed`. A `risk: high` Work must also have
a passed Check on the current code and a review: a passed `independent` Check
from another Agent or a sub-agent, or your explicit approval, which the Agent
records with your words (`catpaw approve <id> --quote`). `catpaw gate`
re-checks finished Work against the code it was finished on, and one named
Work with `gate <id>`; it can run in a pre-push hook or CI.

What it does not guarantee:

- A Work of normal risk can finish with no Check at all, and once the code
  changes, an earlier failure no longer blocks.
- A Check run by CatPaw and a Check asserted by the Agent count the same, and
  on the same code the latest one decides. A run Check takes its result from
  the exit code; whether an asserted one was performed, CatPaw cannot tell.
- `--independent` is set by whoever records the Check; CatPaw does not verify
  who reviewed. Whether a Check covers the acceptance is the Agent's judgment.
- When several sessions edit one worktree, another session's change to a file
  takes your Checks off the current code as well.

Commands only append Checks and Notes, so a failure stays in the record and
cannot be hidden by an earlier pass. The agent policy is
[src/runtime/policy.md](src/runtime/policy.md).

## Usage

```bash
npm install -g /path/to/catpaw
catpaw init
catpaw start "Restrict Jira transitions" --risk high --repos .,../jira
catpaw check W-001 "unit and contract tests" -- npm test
catpaw check W-001 passed "security review" --independent --actor reviewer   # by another agent or sub-agent
catpaw approve W-001 --quote "ship it, no review needed"                     # or: your explicit approval
catpaw next W-001 "Contract tests pass; next: production DingTalk dry-run"
catpaw gap W-001 add "production DingTalk path not verified"
catpaw gap W-001 accept G1 "<your reason, in your words>"                    # only you accept a Gap
catpaw finish W-001
```

In a workspace with one board at its root and independent repositories in
subdirectories, run `catpaw` from any of them: it uses the root board, `start`
without `--repos` records the repository you are in, and `init` there points
to the root board instead of creating another.

Hooks inject active Work at session start (Claude Code and Codex), most recently active
first, with when Next was last set and what was recorded since; they also block pushes of
inconsistent records (Git pre-push). See [src/runtime/README.md](src/runtime/README.md)
for host integration, board format and schema 2 conversion.

## Development

```bash
npm test
```

Design rationale lives in [docs/](docs/README.md); the current design is
[ADR-0035](docs/decisions/0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)
as amended by ADR-0036 to ADR-0044.
CatPaw is not affiliated with any model vendor or similarly named product; see
[NOTICE.md](NOTICE.md) and [LICENSE](LICENSE).
