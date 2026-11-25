# Changelog

## 5.3.0 - Unreleased

- policy 改用完整的句子重写，去掉编号的「五条规则」，篇幅减半；只保留 Agent 默认不会做的事。
  CLI 行为和看板格式不变。见 [ADR-0039](../../docs/decisions/0039-plain-policy-without-numbered-rules.md)。
- `snippets/agents.md` 压成一行：先运行 `catpaw status`，再按 `catpaw policy` 记录检查和缺口。

## 5.2.2 - Unreleased

- 代跑检查转发非终端 stdin。此前子进程 stdin 被忽略，`python3 -` 加 heredoc 的检查读到空输入、
  exit 0，被记为 passed。输入内容另存为 `runs/<ID>/*.stdin`，Check 记录 `run.stdin`。
  命令结束后不再等待未关闭的 stdin。见 [ADR-0038](../../docs/decisions/0038-forward-and-record-check-stdin.md)。
- policy：`WORK.md`、Next 或交付报告中的“未验证”内容必须逐条对应 Gap；用户事先同意不做的部分
  也记为 Gap 再由用户接受，不由 Agent 自行从 Acceptance 删除。

## 5.2.1 - Unreleased

- `status <id>` 的 Recent 时间为 UTC 时间戳显式显示 `UTC`，避免被误读为系统本地时间。
- 只有日期的历史记录保持日期显示，带其他时区偏移的记录保留完整时间及偏移。

## 5.2.0 - Unreleased

- 新建看板使用 schema 4，`LOG.md` 新记录在顶部；`status <id>` 的 Recent 和 JSON 日志也按最新在前显示。
- 现有 schema 3 看板仍可使用。要调整其 `LOG.md`，先运行 `catpaw convert` 预览，再用
  `catpaw convert --apply` 执行；原看板保存在 `.catpaw/archive/schema-3/`。
  转换后的看板需用 5.2.0 或更新版本打开。

## 5.1.0 - Unreleased

Restores the ledger's own integrity. See
[ADR-0036](../../docs/decisions/0036-captured-checks-board-lock-and-format-integrity.md).

- `catpaw check <id> <summary> -- <command>` runs the command and records the
  result from its exit code. Output is kept under `.catpaw/runs/` (ignored by
  Git); the entry carries `run` with command, exit and duration, and `drift`
  when files changed during the run. A run that does not pass exits 1.
- All writes take a board lock, so concurrent `gap`, `start` and status
  changes no longer lose updates or reuse ids. Stale locks are taken over.
- `finish` and `gate` reject content the rules cannot read: malformed Gaps
  lines, duplicate gap ids, unknown status or risk, a frontmatter id that does
  not match its directory, and corrupted `LOG.md` entries.

Required actions: none for boards. Update host snippets from
`snippets/agents.md` to prefer captured checks.

## 5.0.0 - Unreleased

CatPaw becomes a delivery ledger with four concepts (Work, Check, Gap, Note)
and five rules. See [ADR-0035](../../docs/decisions/0035-catpaw-5-delivery-ledger-and-minimal-concepts.md).

- Board schema 3: `.catpaw/catpaw.json`, `work/<ID>/WORK.md` (current state)
  and `work/<ID>/LOG.md` (append-only Checks, Gaps, Notes).
- Checks bind to a per-repository snapshot (`HEAD` plus uncommitted changes),
  covering sibling repositories and worktrees. `finish` and `gate` enforce
  open Gaps, unresolved failures and `risk: high` independent checks.
- New commands: `start`, `check`, `note`, `gap`, `finish`, `block`, `reopen`,
  `drop`, `gate`, `hook session-start`, `convert`, `policy`. Record writes apply
  immediately; only `convert` previews by default.
- Host integration: SessionStart hook brief and a pre-push `gate` snippet.
- One policy file replaces runtime-policy and seven guidance files.
- Removed: Plan, Milestone, Evidence types, Proof/Approval aliases, phases and
  stages, modes, intents and delegation fields, lenses, engineering methods,
  cc/cx transports, runtime install/activation/recovery, adapter merge,
  project registry, schema 1 migration.
- `catpaw convert` maps a schema 2 board to schema 3 and archives the original
  under `.catpaw/archive/schema-2/`. Imported checks never count as current.

Required actions: install the package, then preview and apply `catpaw convert`
per project with separate authorization. Replace CATPAW host snippets with
`snippets/agents.md`.

## 4.x and earlier

Earlier runtime releases, including the schema 1 migration and the `~/.catpaw`
installer, are available in Git history up to the 4.0.2 source commit.
