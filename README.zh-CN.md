# CatPaw

[English](README.md) | [简体中文](README.zh-CN.md)

CatPaw 是 coding agent 的交付账本：在项目旁保存本地文件，让 agent 说的“做完了”可以被核对，
下一个会话或 agent 可以接着做。

它不是任务板、方法库、Agent 编排器，也不是权限系统。判断由主 Agent 负责；CatPaw 记录验证了
什么、没验证什么，并拒绝记录不支持的完成。

## 四个概念

| 概念 | 含义 |
|---|---|
| Work | 一次交付：目标、验收、涉及的仓库、决定、Next；open/blocked/done/dropped；可标 `risk: high` |
| Check | 一次带日期的结果：passed/failed/blocked/not-run；self 或 independent；绑定所有涉及仓库的当前 snapshot |
| Gap | 验收需要但尚未验证的部分：open，或经用户接受（accepted，写明理由） |
| Note | 其他带日期的记录：决定、发现、交接 |

## `finish` 检查什么

Work 还有 open Gap，或者当前代码上最近一次 Check 没通过时，`catpaw finish` 会拒绝。`catpaw gate` 按完成时的代码
复查已完成的 Work，`gate <id>` 检查指定的一个 Work。Check 只对它运行时的代码有效：代码一变，之前的失败不再拦截，
只有 `risk: high` 的 Work 必须有通过的 Check。
`risk: high` 的 Work 还需要当前代码上的复核：另一个 Agent 或子 Agent 复核后记录并通过的 independent Check，
或你明确放行（Agent 用 `catpaw approve <id> --quote` 记下你的原话）。Check 和 Note 只追加，所以后来的失败不会被更早的通过掩盖。
Agent 规则见 [src/runtime/policy.md](src/runtime/policy.md)。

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

hook 会在会话开始时按最近活动顺序注入进行中的 Work，附 Next 的设定时间和此后新增的记录（Claude Code 和 Codex），并在推送时拦截不一致的记录（Git pre-push）。
宿主接入、看板格式和 schema 2 转换见 [src/runtime/README.md](src/runtime/README.md)。

## 开发

```bash
npm test
```

设计依据在 [docs/](docs/README.md)；当前设计见
[ADR-0035](docs/decisions/0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)。
CatPaw 不隶属于任何模型厂商或同名产品；见 [NOTICE.md](NOTICE.md) 和 [LICENSE](LICENSE)。
