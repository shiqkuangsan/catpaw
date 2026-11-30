# CatPaw

[English](README.md) | [简体中文](README.zh-CN.md)

CatPaw is a delivery ledger for coding agents. It keeps local files next to the
project so that an agent's "done" can be checked and the work can be resumed by
the next session or agent.

It is not a task tracker, a method library, an agent orchestrator, or a
permission system. The primary agent owns judgment; CatPaw records what was
verified, what was not, and refuses a completion that the records do not support.

## Four Concepts

| Concept | Meaning |
|---|---|
| Work | One delivery: goal, acceptance, repositories in scope, decisions, Next; `open`, `blocked`, `done` or `dropped`; optionally `risk: high` |
| Check | A dated result (`passed`, `failed`, `blocked`, `not-run`), by `self` or `independent`, bound to the current snapshot of every repository in scope |
| Gap | Something acceptance needs that is not verified: `open`, or `accepted` by the user with a reason |
| Note | Any other dated record: decision, finding, handoff |

## What `finish` Checks

`catpaw finish` refuses a Work while it has an open Gap, or while the latest
Check on the current code is not `passed`. `catpaw gate` re-checks finished
Work against the code it was finished on, and one named Work with
`gate <id>`. A Check counts only for the code it ran on: once the code
changes, an earlier failure no longer blocks, and only `risk: high` Work
must have a passed Check. A `risk: high` Work
also needs a review on the current code: a passed `independent` Check from
another Agent or a sub-agent, or your explicit approval, which the Agent
records with your words (`catpaw approve <id> --quote`). Checks and Notes
are only appended, so a later failure cannot be hidden by an earlier pass. The
agent policy is [src/runtime/policy.md](src/runtime/policy.md).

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
