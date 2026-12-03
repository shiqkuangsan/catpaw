# Changelog

## 5.8.0 - Unreleased

一个看板管工作区里的嵌套仓库。见 [ADR-0048](../../docs/decisions/0048-one-board-over-nested-repositories.md)。
不加命令、字段或记录类型，已有记录不改写。来自 Atlas 工作区（根仓只本地提交，子仓各自独立并被根仓忽略）2026-12-02 的迁移和核对：
看板 69 个 Work 里 57 个登记的是 `["."]`，快照里没有任何子仓文件，仍开着的 FR-043（lowcode-frontend）的检查不会因子仓改动而过期；
三个子仓各自 `init` 出了看板（其中一个 255 个 Work），合并时 id 冲突；一条 Work 登记了不存在的 `../lowcode-qa-agent`。

- `start` 不给 `--repos` 时登记当前所在的 Git 仓（相对看板所在目录），并在输出里写明；在看板自己的仓里，或所在仓不在看板目录下时，仍是 `.`。
  显式 `--repos` 含义不变，`.,../other` 照常可用。看板目录下的 linked worktree 按它自己的路径登记。
- `start` 对不存在的仓库路径给出警告和解析后的位置，Work 照常建。
- 在已有看板的目录下 `init`：报出那个看板，不另建；确要单独建用 `init --project .`。
- `status` 和 session-start 在看板位于另一个看板的目录下时提示一行。
- `check --output` 在看板目录内的路径按相对看板目录存，其余存绝对路径，不再按当时所在目录原样存。
- policy：“什么时候建 Work”一段说明 `--repos` 的默认值和路径的基准。依据同上。
- **升级影响**：已开的 Work 若登记 `["."]` 却该覆盖某个子仓，需手改 `WORK.md` 的 `repos`，之后原有检查不再算当前，需重跑。CatPaw 不自动识别这种情况。
- 不采纳：把工作区做成 CatPaw 概念及其目录布局、`catpaw path`、`init --space`、`adopt`、`gate` 检查子仓杂项目录。理由见 ADR-0048。

## 5.7.1 - Unreleased

命令行参数出错时给出该命令的用法。命令、完成规则和看板格式不变。来自 2026-11-30 以来仍活跃的各项目会话记录
（Claude Code 和 Codex，共 625 次 catpaw 调用）：Agent 两次写成 `check <id> <摘要> --self`（11-17、11-30），
一次写成 `check <id> <摘要> --result passed`（11-30），得到的是“--self needs a value”或“Result must be one of …”，
看不出该怎么写；另有一次在 blocked 的 Work 上 `finish`（11-30）。

- 命令不认识的选项（拼错的、别的命令的）报错并列出该命令的用法，什么也不写。以前会被忽略，并把后面一个词当成它的值吞掉，
  例如拼错的 `--independent` 后面跟 `--actor` 时，会记成一条 self 检查。`--self`、`--result`、`--summary` 等常见误写附一句提示。
- `check` 的 id 后面不是结果词时，说明结果词的位置，并列出自记和代跑两种写法。
- 在 blocked 或 dropped 的 Work 上 `finish`、`approve` 时，提示先 `catpaw reopen <id> "<原因>"`。

## 5.7.0 - Unreleased

快照改为按文件内容计算，不再包含 HEAD。见
[ADR-0047](../../docs/decisions/0047-snapshot-by-file-content.md)。命令、完成规则和看板格式不变。

- 快照：每个仓库目录下已跟踪和未跟踪文件的路径加内容（Git 会存下的 blob）。把检查过的内容原样提交或暂存，
  检查仍算当前；任何文件内容变化、新增、删除、改名都会让它变化。不含被忽略的文件、看板，也不再含文件权限位。
  计算时不向仓库写任何东西。
- policy：改写“当前代码”一段，去掉“先 `finish` 再提交”的顺序要求。依据：该顺序要求是旧快照带来的，
  第一单真实试用里首脑的提交曾让另一条线的检查过期，完成记录也对不上之后的提交。
- `status <id>`：已完成的 Work 多一行，说明完成后代码有没有变过；未完成的 Work 若有 5.7.0 之前记的检查，提示需要重跑。
- **升级影响**：5.7.0 之前记下的快照 id 含 HEAD，和新的不可比。未完成 Work 上已有的检查升级后不再算当前，
  risk high 的需要重跑检查和复核，只此一次。已完成的 Work 不受影响。
- 子模块和未登记的嵌套仓库按它检出的提交算，里面未提交的改动不算，需要覆盖时用 `--repos` 登记。
  Git 读不出仓库状态时快照标为 unreadable，不与任何快照相等。已知限制见 ADR-0047。
- 实测：本仓库 `status <id>` 前后都是 0.10 秒；两万个文件、三百个已改、三百个未跟踪的仓库，新 0.18 秒，旧 0.20 秒。

## 5.6.2 - Unreleased

- 修复：自己记的 `check` 带 `--body-file` 时不再要求命令行另给摘要，正文第一行即摘要，与 `note` 一致。
  来自第一单真实试用：首脑第一次记复核时因此报错重来。两者都没给时仍报缺少摘要。代跑形式（`--`）不变。

## 5.6.1 - Unreleased

policy 文字和一处输出修正，命令、规则和看板格式不变。来自两轮试跑（一个首脑加 Codex 执行方，只用现有命令）的实测。

- policy：说明“当前代码”是整个仓库的 HEAD 加未提交改动；检查后提交或改文件会让检查过期，应先 `finish` 再提交，
  或提交后重跑检查。
- policy：几个 Agent 同时改一个工作区时，别人的写入也会让检查过期，回报的 blob 可能已变；复核方等各方停手后再核对。
- policy：新增“多个会话”一节，写明把事交给另一个会话和报回来的约定（子 Work 加 note、检查与 Gap、收到后核对实际文件），
  以及转述的话不算用户授权。CatPaw 只记录和展示，不通知、不唤醒。见
  [ADR-0045](../../docs/decisions/0045-board-guidance-and-completion-proof.md)（提议中）。
- 修复：`check ... --` 的命令改了文件时，结论行此前只按运行后的文件打印 `finishable`，即使刚记下的是失败；
  现在写明这条结果不在已变的文件上、需要重跑检查。完成规则不变。
- `--help`：`approve` 的说明改为与行为一致（对任何 open 的 Work 都会记录，对 risk high 算作复核）。
- 文字修正（自查查出，行为未变）：README 写明不带编号的 `gate` 只复查已完成的 Work、Check 只对运行时的代码有效；
  示例补上 `gap accept`；runtime README 修正 `gate <id>` 对已完成 Work 的说法；policy 写明派单正文在 `LOG.md`、
  子 Work 由交出方完成、“当前代码”的确切范围。

## 5.6.0 - Unreleased

CatPaw 不再区分会话：复核者不能是实现者，这一点改为由 policy 口头约束，子 Agent 复核也算。见
[ADR-0044](../../docs/decisions/0044-review-is-a-policy-rule-not-session-enforcement.md)。

- risk high 完成需要：通过的 self Check，加上当前 snapshot 上最近一条通过的 independent Check（另一个 Agent 或子 Agent
  复核后记录），或用户用 `approve --quote` 放行。
- 移除会话标记 `session`、`started`、`review` 字段，以及“实现者会话不能记 independent”的拒绝；旧记录仍可读，不再参与判断。
- 保留 `approve --quote`、`check` 结论修复和写锁修复。

## 5.5.0 - Unreleased

risk high 的复核默认由另一个会话完成，用户也可以在对话里明确放行，不再要求用户在终端确认。见
[ADR-0042](../../docs/decisions/0042-user-approval-by-quote-instead-of-terminal.md)。

- `catpaw approve <id> --quote "<用户原话>"`：记录用户明确放行（`attest: user`，带原话），不再需要交互终端；
  没有原话时拒绝。5.4.0 的终端交互确认和 `reject` 已移除，已写入的 `attest: human` 记录仍然有效。
- 修复 `check` 写入后打印的完成判断：此前用的是未盖会话的内存记录，另一会话的合格复核会被说成“needs review”，
  复核会话随后记普通检查时又会被说成“finishable”。`finish`、`status`、`gate` 不受影响。
- policy：默认安排另一个会话复核；只有用户主动说可以直接完成才记放行，不为省事去问；“看过了”不算放行。

需要的操作：重装后，用户放行时由 Agent 运行 `catpaw approve <id> --quote "<原话>"`。

## 5.4.0 - Unreleased

### 复核

risk high 的复核必须来自实现者之外的一方。见
[ADR-0040](../../docs/decisions/0040-risk-high-review-needs-another-session-or-a-person.md)。

- 每条记录带宿主会话（`session`，哈希后的 Claude Code 会话 id 或 Codex thread id）。
- 实现过该 Work 的会话不能再记录 independent Check；同一会话里的子 Agent 不算另一个会话。
- 新命令 `catpaw approve <id>`：用户在交互终端里核对并确认（或 `reject`），记为 human review；
  Agent 调用时没有终端，直接拒绝。
- risk high 完成需要：通过的 self Check，加上当前 snapshot 上最近一条合格复核通过（另一会话的 independent
  Check 或 `approve`）。识别不到会话的 independent Check 仍会记录，但不算复核。
- 升级前已完成的 Work 按旧规则审计，`gate` 不报错；reopen 后再完成才适用新规则。
- 修复写锁竞态：锁在等待者检查期间被释放并被他人重新取得时，等待者会把新锁当成失效锁删除，导致并发写偶发丢失 Gap 或分配到同一个 id。现在锁的 pid 与 inode 从同一句柄读取，删除前核对 inode，挪错时原样放回。

需要的操作：重装后，需要人工复核时请用户在自己的终端运行 `catpaw approve <id>`。

### 续接与 Next

续接摘要改为展示当前状态与其新鲜度，Next 可整体重写且不丢历史。见
[ADR-0041](../../docs/decisions/0041-current-state-resumption-and-next-rewrite.md)。

- hook 和 `status`：按最近活动排序；每个 Work 显示最近活动时间、Next 设定时间与此后新增条数、最近 1–3 条记录标题。
  Next 不超过 1200 字时完整显示（不再截断，避免截掉“do NOT merge”这类内容），更长的不显示正文、只提示重写。
  open Gap 完整显示，accepted Gap 只给数量和编号。hook 只展开最近活动的 5 个 Work，其余各留一行，不再隐藏。
  `status <id>` 显示 Next hash，Recent 列出 Next 设定之后的全部记录（至少 5 条、至多 20 条）。
- 新命令 `catpaw next <id> [<文本>] [--body-file f|-] [--if-unchanged <hash>]`：在看板锁内整体重写 Next，
  旧 Next 存为一条 Note（带 `next` 字段）；hash 不符时拒绝写入（exit 2）。`start --next` 同样打标。
- `note` 只给 `--body-file` 时，以正文第一行非空内容作摘要，不再报 “Missing text.”。
- `convert` 不再往进行中 Work 的 Next 写入“Condense the imported schema 2 record…”占位句；
  已转换看板中的这句需要按看板单独清理。
- `updated` 由日期改为 UTC 时间戳；已有看板在下次写入时更新。
- 提示：Work 带 `parent` 时显示；`repos` 中路径不存在时提醒（例如 worktree 已删除）；
  `check --output` 指向项目外或被 Git 忽略的路径时提醒。
- policy：Next 是重写的当前状态，不是日志；Decisions 只放带日期的长期约定，用户决定附原话，被推翻的标“已取代”；
  交接写进 Note 正文；上下文压缩后继续也算续接；Check 摘要、文档、commit message 中的未覆盖边角
  和会话留下的长期副作用都记为 Gap。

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
