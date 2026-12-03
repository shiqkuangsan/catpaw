# CatPaw

[English](README.md) | [简体中文](README.zh-CN.md)

CatPaw 是 coding agent 的交付账本：在项目旁保存本地文件，让 agent 说的“做完了”可以被核对，
下一个会话或 agent 可以接着做。

它不是任务板、方法库、Agent 编排器，也不是权限系统。判断由主 Agent 负责；CatPaw 记录验证了
什么、没验证什么；记录与“做完了”直接矛盾时（还有 open Gap，或当前代码上最近一次 Check 没通过），它拒绝完成。
除此之外它只记录和提示，`risk: high` 的 Work 才要求有通过的 Check 和复核。

## 四个概念

| 概念 | 含义 |
|---|---|
| Work | 一次交付：目标、验收、涉及的仓库、决定、Next；open/blocked/done/dropped；可标 `risk: high` |
| Check | 一次带日期的结果：passed/failed/blocked/not-run；self 或 independent；绑定所有涉及仓库的当前 snapshot |
| Gap | 验收需要但尚未验证的部分：open，或经用户接受（accepted，写明理由） |
| Note | 其他带日期的记录：决定、发现、交接 |

## `finish` 检查什么

每条 Check 绑定记录时的代码：Work 所涉每个仓库里文件的内容（已跟踪和未跟踪的都算，不含被 Git 忽略的文件和看板），
与 HEAD 和暂存区无关。把检查过的内容原样提交，Check 仍然有效；任何文件内容变化、新增或删除，之前的 Check 就不算当前代码上的了。

Work 还有 open Gap，或者当前代码上最近一次 Check 没通过时，`catpaw finish` 会拒绝。
`risk: high` 的 Work 还必须有当前代码上通过的 Check，以及复核：另一个 Agent 或子 Agent 复核后记录并通过的 independent Check，
或你明确放行（Agent 用 `catpaw approve <id> --quote` 记下你的原话）。
`catpaw gate` 按完成时的代码复查已完成的 Work，`gate <id>` 检查指定的一个 Work，可以挂在 pre-push 或 CI 上。

它保证不了的：

- 普通风险的 Work 一条 Check 都没有也能完成；代码一变，之前的失败也不再拦截。
- CatPaw 代跑的 Check 和 Agent 自述的 Check 同等对待，同一份代码上以最近一条为准。代跑的结果取自退出码，自述的是否真做过，CatPaw 不知道。
- `--independent` 由记录的一方自己标，CatPaw 不核实复核者是谁；Check 是否覆盖了验收，也由 Agent 判断。
- 几个会话同时改同一个工作区时，别人改了文件，你的 Check 同样会过期。

命令只追加 Check 和 Note，失败会留在记录里，不会被更早的通过掩盖。Agent 规则见 [src/runtime/policy.md](src/runtime/policy.md)。

## 使用

```bash
npm install -g /path/to/catpaw
catpaw init
catpaw start "限制 Jira 流转权限" --risk high --repos .,../jira
catpaw check W-001 "单测与契约测试" -- npm test
catpaw check W-001 passed "安全审查" --independent --actor reviewer   # 由另一个 Agent 或子 Agent 复核
catpaw approve W-001 --quote "不用复核了，直接关"                    # 或者：你明确放行
catpaw next W-001 "契约测试已通过；下一步：生产钉钉链路试运行"
catpaw gap W-001 add "生产钉钉链路未验证"
catpaw gap W-001 accept G1 "<你的理由，用你的原话>"                  # 只有你能接受 Gap
catpaw finish W-001
```

一个工作区在根目录放一个看板、子目录里是各自独立的仓库时，在任何一个子仓里运行 `catpaw` 都用根目录的看板：
`start` 不给 `--repos` 时登记你所在的仓库，在子仓里 `init` 会指向根看板，不再另建。

hook 会在会话开始时按最近活动顺序注入进行中的 Work，附 Next 的设定时间和此后新增的记录（Claude Code 和 Codex），并在推送时拦截不一致的记录（Git pre-push）。
宿主接入、看板格式和 schema 2 转换见 [src/runtime/README.md](src/runtime/README.md)。

## 开发

```bash
npm test
```

设计依据在 [docs/](docs/README.md)；当前设计见
[ADR-0035](docs/decisions/0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)。
CatPaw 不隶属于任何模型厂商或同名产品；见 [NOTICE.md](NOTICE.md) 和 [LICENSE](LICENSE)。
