# CatPaw Policy

CatPaw 是 coding agent 的交付账本。它在项目旁保存本地文件，记下验证了什么、没验证什么，
让“做完了”可以被核对，下一个会话也能接着做。它不规划任务，也不授予任何权限。

## 什么时候建 Work

一次会话就能做完的小改动留在对话里，不建 Work。跨会话或多步骤的交付、涉及发布、迁移、数据或安全的改动，
以及用户要求跟踪的事，用 `catpaw start "<标题>"` 建一个 Work。高风险的加 `--risk high`，
涉及多个仓库的加 `--repos .,../other`。

会话开始时先看 `catpaw status`，再看对应 Work 的 `WORK.md`，不要让用户重述已经记下的事。
`WORK.md` 写当前的目标、验收和下一步（Next），可以直接编辑，过时的内容直接删掉，历史在 `LOG.md` 里。
每做完一段就更新 Next，让下一个会话知道从哪接着做；新的决定用 `catpaw note` 记一笔。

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
在 `WORK.md`、Next 或交付报告里写了“未验证”“没测”的内容，每一条都要有对应的 Gap。

只有用户能接受 Gap。用户事先说不做的部分也先记成 Gap，再请用户接受，理由引用用户的原话；
不要自己从验收里删掉。

## 完成

用 `catpaw finish <id>` 完成 Work。只要还有 open Gap，或者当前代码上最近一次检查没通过，它就会拒绝。
被拒绝时补检查或补 Gap，不要改已有记录来绕过。Check 和 Note 只追加，不改写。

`risk: high` 的 Work 还需要一次独立检查：由没参与实现的另一个 Agent、子 Agent 或人，
只读地审查或验证当前代码。你核对结果后用 `--independent --actor <名称>` 记录。
你自己复查只算普通检查。

交付报告分开写清：验证了什么，没验证什么（逐条对应 Gap），做了哪些对外操作。

## 命令

```text
catpaw init | start | status [id] | check [-- <命令>] | note | gap add|accept|close
catpaw finish | block | reopen | drop | gate [id] | hook session-start | convert | policy
```

参数以 `catpaw --help` 为准。`convert` 默认只预览，加 `--apply` 才执行。
