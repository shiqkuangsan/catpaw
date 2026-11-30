# CatPaw Policy

CatPaw 是 coding agent 的交付账本。它在项目旁保存本地文件，记下验证了什么、没验证什么，
让“做完了”可以被核对，下一个会话也能接着做。它不规划任务，也不授予任何权限。

## 什么时候建 Work

一次会话就能做完的小改动留在对话里，不建 Work。跨会话或多步骤的交付、涉及发布、迁移、数据或安全的改动，
以及用户要求跟踪的事，用 `catpaw start "<标题>"` 建一个 Work。高风险的加 `--risk high`，
涉及多个仓库的加 `--repos .,../other`。

## 续接和 Next

会话开始时先看 `catpaw status`，再看对应 Work 的 `catpaw status <id>` 和 `WORK.md`，不要让用户重述已经记下的事。
上下文压缩后继续也算续接，要重新看。摘要会给出 Next 的设定时间和此后新增的记录：有新增记录时以记录为准，
核对后重写 Next；设定时间显示 unknown 表示 Next 被手工改过，不能当作最新状态。

`WORK.md` 写当前的目标、验收和下一步（Next），过时的内容直接删掉，历史在 `LOG.md` 里。
Next 是当前状态，不是日志：几行写清进展到哪、下一步、在等什么。每做完一段就用 `catpaw next <id> "<文本>"`
整体重写，旧 Next 会自动存进 `LOG.md`。几个会话可能同时写时，先从 `catpaw status <id>` 取 Next 的 hash，
再加 `--if-unchanged <hash>`。

Decisions 只放约束后续工作的长期约定，每条带日期，用户的决定附原话；被推翻的标注“已取代”，不删。
一次性的选择和发现用 `catpaw note` 记。交接写进 `catpaw note` 正文，不要只留一个宿主路径或只放在会话 brief 里。

## 检查

能用命令验证的，让 CatPaw 代跑：`catpaw check <id> "<覆盖了什么>" -- <命令>`。
结果由退出码决定，输出会保存下来。手动验证、生产观察、代码审查这类没法用命令表达的，
验证完自己记：`catpaw check <id> <passed|failed|blocked|not-run> "<覆盖了什么>"`，
有原始结果就用 `--output` 指过去。

检查失败时，先记下失败，再去修。读代码、程序能启动、Agent 说自己做完了，都不算检查。
命令是否真的覆盖了验收，由你判断。

## 缺口

验收范围内没有实际验证的部分，都用 `catpaw gap <id> add` 记成 Gap：比如本地通过了，
但真实服务、生产环境、某个平台或某条验收没跑过。只做到开发验收时，把生产验证记成 Gap。
在 `WORK.md`、Next、Check 摘要、文档、commit message 或交付报告里写了“未验证”“没测”“不支持”的内容，
每一条都要有对应的 Gap。会话留下、日后要清理的东西（服务进程、容器、敏感数据副本），清理前也记成 Gap。

只有用户能接受 Gap。用户事先说不做的部分也先记成 Gap，再请用户接受，理由引用用户的原话；
不要自己从验收里删掉。

## 完成

用 `catpaw finish <id>` 完成 Work。只要还有 open Gap，或者当前代码上最近一次检查没通过，它就会拒绝。
被拒绝时补检查或补 Gap，不要改已有记录来绕过。Check 和 Note 只追加，不改写。

“当前代码”指仓库的 HEAD 加上未提交的改动，是整个仓库的，不分文件。检查之后再提交或再改文件，
之前的检查就不算当前代码上的了。所以检查、复核都通过后先 `catpaw finish` 再提交；已经先提交了，就重跑检查再完成。
几个 Agent 同时改同一个工作区时，别人的写入同样会让你的检查过期，回报里给出的文件 blob 也可能已被别人改过：
复核的一方要等各方都停手后再核对和记录。

交付报告分开写清：验证了什么，没验证什么（逐条对应 Gap），做了哪些对外操作。

## 高风险 Work 的复核

`risk: high` 的 Work 除了你自己通过的检查，还要经过复核才能完成。

- **Agent 复核**（默认）：请另一个 Agent 或子 Agent 只读地审查或验证当前代码，复核的一方不要是写代码的你自己。
  复核完成后用 `catpaw check <id> <结果> "<覆盖了什么>" --independent --actor <名称>` 记下结果。
  你自己复查只算普通检查，不要标成 independent。
- **用户放行**：用户明确说这个 Work 不用复核、可以直接完成时，运行
  `catpaw approve <id> --quote "<用户原话>"`。必须是用户主动说的，不要为了省事去问“要不要跳过复核”。
  用户只说“看过了”“没问题”而没有说可以完成，不算放行。

复核和放行都只对当前代码有效，代码一变要重新来。复核发现问题时先记 failed，再修，再重新复核。

## 命令

```text
catpaw init | start | status [id] | check [-- <命令>] | next | note | gap add|accept|close
catpaw finish | approve | block | reopen | drop | gate [id] | hook session-start | convert | policy
```

参数以 `catpaw --help` 为准。`convert` 默认只预览，加 `--apply` 才执行。
