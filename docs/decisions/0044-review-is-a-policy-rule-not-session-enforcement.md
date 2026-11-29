# ADR-0044: Review Is A Policy Rule, Not Session Enforcement

Status: Accepted

Date: 2026-11-29

## Context

ADR-0040 hashed the host session id into every record, refused independent
Checks from implementer sessions and did not count same-session sub-agents. It
was built to stop the ergouzi-space W-084 pattern, where an implementer marked
its own check independent. Two of its Gaps could only be settled by probing
host behavior (Codex exposing `CODEX_THREAD_ID`, Codex sub-agent thread ids).

The user then decided that CatPaw does not need to tell sessions apart:
"Catpaw 不需要区分另一个会话，这是一个口头约束。Agent 要执行就执行，Agent 要是不执行的话，
Sub agent 去跑也没什么关系，没那么重要. 只要有另一个 Agent 或者 sub agent 跑完 review 就行了。"

## Decision

- Risk high completion needs a passed self Check and a passed latest
  independent Check on the snapshot, as before ADR-0040. The independent Check
  comes from another Agent or a sub-agent that did not implement the change, or
  from the user's quoted approval (`catpaw approve --quote`, ADR-0042).
- The CLI writes no `session`, `started` or `review` fields and refuses no
  independent Check by origin. Existing fields are ignored.
- The reviewer-is-not-the-implementer rule lives in the policy only.

## Consequences

The W-084 mistake is prevented by policy rather than mechanically, consistent
with the mistaken-not-adversarial model in ADR-0035 and ADR-0036. Host session
behavior no longer matters, so ADR-0040's open questions about Codex do not
apply. Records written by 5.4 and 5.5 stay valid: their extra fields are
ignored, and `attest: human` and `attest: user` Checks are ordinary passed
independent Checks.

## References

- [ADR-0040](0040-risk-high-review-needs-another-session-or-a-person.md)
- [ADR-0042](0042-user-approval-by-quote-instead-of-terminal.md)
