<div align="center">

<img src="./assets/logo.svg" width="76" height="76" alt="antigravity-codex-workflow Pulse Logo" />

# antigravity-codex-workflow

**面向 Google Antigravity（Gemini）× OpenAI Codex CLI 的双引擎协作 Skill 与 SEP-1865 实时监控面板。**

<p>
  <a href="./README.md">English</a> &nbsp;·&nbsp; <strong>简体中文</strong>
</p>

<p>
  <sub>SEP-1865 原生侧栏 &nbsp;·&nbsp; 五档角色秒切 &nbsp;·&nbsp; 零运行时依赖 &nbsp;·&nbsp; 零全局注入 &nbsp;·&nbsp; MIT</sub>
</p>

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/monitor-zh-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/monitor-zh-light.png" />
  <img alt="Codex Monitor — SEP-1865 实时监控侧边栏，内置 3D Pulse 状态舞台、一键协作分工切换与按对话分组的并发任务流" src="./assets/monitor-zh-light.png" width="100%" />
</picture>

</div>

<br />

同时用 Google Antigravity（Gemini）和 OpenAI Codex CLI（尤其是前后端、架构与审查全面强悍的 `gpt-6.3-astra`）时，最大的红利其实是**跨厂商双核对等协作**——既能双盲互查、一键按需切换前后端或全栈分工，又能并行分摊两个独立额度池。但直接把 `codex exec` 裸接进来，很快就会踩一连串坑：

1. **日志太吵**：一调 Codex，满屏 MCP 和 Hook 启动日志直接把 Antigravity 的上下文灌爆。
2. **先看草稿易被锚定**：把自己的方案先发给另一个模型评审，对方往往顺着既定框架做局部修补，而不是从第一性原理独立推演，容易错过更优的顶层架构。
3. **写代码爱加戏**：放任自由发挥时，动不动在内部函数里塞一堆多余判空和凑数的 Mock 测试；改几十行小活也派出去，写需求加审 Diff 比自己改还累。
4. **审查容易跑偏**：要么为了风格细节来回拉扯死循环，要么一不留神直接烧掉最贵的旗舰档额度。

这个仓库**不做**大而全的多 Agent 框架，也不往全局 Rules 或 Electron DOM/CDP 做任何非官方注入——直接以标准 Antigravity 插件形态交付（内置 100% 合规的 SEP-1865 **Codex Monitor** 侧边栏面板），同时完全向下兼容纯 Skill 安装方式。

---

## 快速开始（10 秒装好，按需二选一）

**前置条件**：已安装 [Google Antigravity](https://antigravity.google/)，且本地终端能直接跑通已登录的 [OpenAI Codex CLI](https://github.com/openai/codex)（`codex --version`；封装脚本已实测兼容 macOS 系统 `/bin/bash 3.2`、Linux Bash 5+ 及 Codex CLI `0.172.x` 的 `exec`/`resume`/`review` 参数契约）。如需启用 **Codex Monitor** 侧边栏面板，本机需有 Node.js `>=18.13`（**运行时零 `npm install` 依赖**）。

两种形态共用完全一致的协作规则与 `run_codex.sh`，按自己的偏好选一种即可：

| 安装形态 | 包含内容 | 额外依赖 | 适合谁 |
| :--- | :--- | :--- | :--- |
| **方式 A · 完整插件（推荐）** | `codex-worker` Skill + 100% 合规 SEP-1865 **Codex Monitor** 侧边栏（按对话分组实时监控、按项目/环节预设模型与档位、弹窗确认安全停止、中英切换） | Node.js `>=18.13` | Antigravity 2.0 桌面端用户，想随时盯多路 Codex 进度并可视化配预设（零 CDP 注入、零重启） |
| **方式 B · 仅装纯 Skill（极简）** | 仅 `codex-worker` Skill + `run_codex.sh`（不启 MCP 服务） | 无（纯 Bash） | 不需要侧边栏面板、无 Node 环境，或希望放进单项目 `.agents/skills/` 团队共享的用户 |

**方式 A — 安装完整插件（推荐）**，直接把下面这句话发给 **Antigravity**：

```text
帮我把 https://github.com/jevonhou/antigravity-codex-workflow 安装为 Antigravity 插件：克隆到本地合适目录，先跑一遍 bash tests/run_codex.test.sh && node --test tests/mcp_monitor.test.mjs 确认全部通过，再把仓库根目录软链到 ~/.gemini/config/plugins/codex-worker（如果那里原本就有实体目录先停下来问我；如果之前装过指向同一仓库的 ~/.gemini/config/skills/codex-worker 旧软链，顺手清理掉避免重复加载）。
```

> 装好后可随时从 Antigravity **左侧主导航栏（全屏视图）** 或 **右侧辅助栏 `+` 菜单** 打开 **Codex Monitor**。

**方式 B — 仅装纯 Skill（极简、零 Node 依赖）**，直接把下面这句话发给 **Antigravity**：

```text
帮我只装 https://github.com/jevonhou/antigravity-codex-workflow 里的 codex-worker 纯 Skill：克隆到本地合适目录，先跑一遍 bash tests/run_codex.test.sh 确认脚本没问题，再把 skills/codex-worker 软链到 ~/.gemini/config/skills/codex-worker（如果那里原本就有实体目录，先停下来问我）。
```

> **给直接收到仓库链接的安装 Agent 的默认选型规则**（当用户只说“帮我装一下”而未指定方式 A/B 时）：
> 1. 当前为 **Antigravity 桌面端** 且本机已装 `node >= 18.13`（且用户未要求“只要 Skill”）：默认按 **方式 A（完整插件）** 安装——先跑完两套自测，将仓库根目录软链至 `~/.gemini/config/plugins/codex-worker`，并顺手移除指向同一仓库的旧版 `~/.gemini/config/skills/codex-worker` 软链以避免重复加载。
> 2. 若本机无 `node >= 18.13`、运行在 **Antigravity CLI**（无侧边栏 UI），或用户明确只要纯 Skill：自动降级按 **方式 B（纯 Skill）** 软链至 `~/.gemini/config/skills/codex-worker`；若运行在其他兼容 Agent Skills 的客户端中，则将 `skills/codex-worker` 安装到该客户端对应的 skills 目录。
> 3. 若目标安装路径已存在非软链的实体目录：一律先停下来询问用户，绝不覆盖。

### 装完怎么用？（全程不用主动提 Codex）

不用背什么“双盲”“L2”“防过度防御”，也不用每次开口都提醒“叫上 Codex”或手动分活——装好 Skill 后，你照常提需求，Antigravity 会自己判断什么时候该拉 Codex 出手、什么时候留在本地直接做（也不会抢重构、UI 打磨等其他 Skill 的活，和 [`coding-to-craft`](https://github.com/jevonhou/coding-to-craft) 可无缝叠加）：

- **新方案拿不准**：*“想给应用加离线同步，但拿不准怎么设计靠谱，先别写代码。”*
  *(Antigravity 自动拉 Codex 并行双盲出方案——不传草稿防锚定，真有大方向分歧才互批 1 轮，最后对照源码合并给你拍板。)*
- **直接提产品需求**：*“帮我加上会员订阅和账单管理。”*
  *(不用你手动拆前后端：系统按当前生效角色自动分工——默认标准分工，随时可在 Codex Monitor 侧栏一键互换让 Codex 主写前端界面或全栈里程碑，全程锁死契约并附带防过度防御护栏。)*
- **省 Antigravity 额度 / 总控推进多里程碑**：*“今天省点额度，你当总控监督，按顺序推进就行。”*
  *(不用提 Codex：自动切入 **Codex 全托管（`supervisor` / Supervisor Mode）**——Antigravity 原则上不写业务代码，复杂项先走双盲定契约，Codex 后台跑里程碑 N 时同步只读摸底 N+1 形成零冲突流水线，每单交回逐一审 Diff、跑宿主实测与视觉实看验收，并按 `review.md` 两档节奏执行干净只读终审——核心/跨层里程碑签核后再写 N+1，最终绑定精确待提交/待推送快照放行。)*
- **省 Codex 额度，或 Codex 彻底没额度 / 限流时继续推进**：*“省点小柯额度，代码你全写，只让它做架构和终审”*（**AGY 全栈主写** `codex-lead`），或 *“小柯没额度了，先切 Solo 你自己干，等额度恢复最后再让它审一轮”*（**AGY Solo** `solo`）。
  *(在 **`codex-lead`** 下，Antigravity 负责全栈编码，把 Codex 额度全留给最高杠杆的架构规划与独立终审；在 **`solo`** 下，`run_codex.sh` 会机械拦截所有隐式 Codex 调用，由干净零上下文子代理接管双盲规划与终审，并且随时支持你一句话单次点名唤醒 Codex 做最终复核（不改磁盘配置）。一旦运行撞上 Codex 额度/429 限流，`run_codex.sh` 会自动标出 `failure_reason: quota` 与降级指引，Codex Monitor 详情页也会弹出**一键切换至 AGY Solo**横幅。)*
- **改完一大片怕有坑**：*“刚改完一大片代码，提交前帮我仔细查查有没有坑。”*
  *(按改动风险自动挑 L0–L3 强度、锁死只读审查，逐条对照源码验真，最多 2 轮熔断不套娃。)*
- **页面缺配图 / 跨媒介独立比稿**：*“首页还差几张配图，按已定风格一起画出来”* 或 *“你和小柯各自出一版封面 / 首页方案，看看谁的好”*。
  *(统一执行跨媒介防锚定原则：严格区分**已拍板执行**与**开放探索 / 独立双盲比稿**——方向已定则锁共享规范高效落地或批量出图；方向未定、推翻旧版或双边比稿则只传客观输入与硬约束、禁预设构图/风格/草图、推翻旧模板时隔离旧产物与废弃规范，并如实标注对比性质。)*

<details>
<summary>进阶用户：手动命令行安装（以下三选一）</summary>

**方式 A — 安装完整插件（含 Skill + 右侧 Codex Monitor 面板，运行时零 npm 依赖）：**

```bash
git clone https://github.com/jevonhou/antigravity-codex-workflow.git && cd antigravity-codex-workflow &&
bash tests/run_codex.test.sh && node --test tests/mcp_monitor.test.mjs && {
  mkdir -p ~/.gemini/config/plugins
  TARGET=~/.gemini/config/plugins/codex-worker
  if [ -e "$TARGET" ] && [ ! -L "$TARGET" ]; then
    echo "目标路径已存在实体目录 $TARGET，请先手动备份或移走后再建软链。" >&2
    exit 1
  fi
  rm -f "$TARGET"
  ln -s "$(pwd)" "$TARGET"
  # 如曾安装过指向同一仓库的旧版单 Skill 软链，顺手清理防重复加载
  OLD_SKILL=~/.gemini/config/skills/codex-worker
  if [ -L "$OLD_SKILL" ] && [ "$(readlink "$OLD_SKILL")" = "$(pwd)/skills/codex-worker" ]; then
    rm -f "$OLD_SKILL"
  fi
}
```

**方式 B — 仅装全局纯 Skill（纯 Bash，不启用侧边栏监控）：**

```bash
git clone https://github.com/jevonhou/antigravity-codex-workflow.git && cd antigravity-codex-workflow &&
bash tests/run_codex.test.sh && {
  mkdir -p ~/.gemini/config/skills
  TARGET=~/.gemini/config/skills/codex-worker
  if [ -e "$TARGET" ] && [ ! -L "$TARGET" ]; then
    echo "目标路径已存在实体目录 $TARGET，请先手动备份或移走后再建软链。" >&2
    exit 1
  fi
  rm -f "$TARGET"
  ln -s "$(pwd)/skills/codex-worker" "$TARGET"
}
```

**方式 C — 单项目级纯 Skill 安装（随仓库共享）：**

```bash
TARGET=/path/to/your-repo/.agents/skills/codex-worker
if [ -e "$TARGET" ]; then
  echo "目标路径已存在 $TARGET，请先检查或备份。" >&2
  exit 1
fi
mkdir -p "$(dirname "$TARGET")" && cp -R skills/codex-worker "$TARGET"
```

以插件安装后，随时可从 Antigravity 左侧主导航栏（全屏视图）或右侧辅助栏 `+` 菜单点开 **Codex Monitor**，实时查看按对话/项目分组的并发任务状态、**一键切换 5 档协作角色**（全局或分项目在 `standard ↔ swapped`、`supervisor ↔ codex-lead` 及零调 Codex 的 `solo → standard` 间秒切）、设置**仅手动触发的设计总监默认偏好**（自动非作者 / Codex / Antigravity / 干净子代理）、模型与推理档位、执行轨迹、改动文件与报告，支持中英切换、弹窗确认一键安全停止运行中任务，以及全局或按项目分环节（`plan` / `frontend` / `backend` / `review` / `trim` / `imagegen`）预设模型与档位（纯官方 SEP-1865 MCP App，零 CDP 注入、零客户端重启、不触碰任何 Google/Codex 账号凭据或系统钥匙串）。如不需要本地状态文件，设置 `CODEX_WORKER_STATE_DIR=off` 即可关闭。

</details>

---

## Codex Monitor（SEP-1865 原生实时侧栏）

随时可从 Antigravity 左侧主导航栏（全屏视图）或右侧辅助栏 `+` 菜单点开 **Codex Monitor**，以 **0 Token 消耗** 实时盯盘、秒切协作角色，并可视化管理各环节模型与推理档位：

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/monitor-features-zh-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/monitor-features-zh-light.png" />
    <img alt="Codex Monitor 核心功能特写 — 左侧按环节预设模型与推理档位，右侧实时任务详情与 GFM Markdown 报告直出" src="./assets/monitor-features-zh-light.png" width="100%" />
  </picture>
</p>

- **按环节预设模型与档位**：独立配置架构规划、前端设计、后端开发、代码审查、返修裁剪、批量出图 6 大环节（支持全局默认与按项目覆盖），带分段档位滑块与单环节重置。
- **一键切换 5 档协作角色（`⇄`）与设计总监偏好**：全局或按项目在 `standard ↔ swapped`、`supervisor ↔ codex-lead` 与零调 Codex 的 `solo → standard` 间秒切（`roles.v1.tsv` 双端同步），并在角色弹窗内置仅手动触发的全局设计总监默认偏好（`ui-prefs.json`）。
- **结构化任务详情与报告直出**：实时查看执行命令流、改动文件清单、支持 GFM 表格与本地文件直跳的 Markdown 报告（顶部一键复制），以及有界原始日志尾部。
- **纯离线、零侵入**：单文件打包（约 `1.0 MiB`）、零外部 CDN、零运行时 `npm` 依赖、自动跟随宿主浅/深色与中英文，绝不触碰任何账号凭据或系统钥匙串。

---

## 架构总览与 6 道护栏

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-zh-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/hero-zh-light.svg" />
    <img alt="antigravity-codex-workflow 架构总览 — Antigravity 主控协调、run_codex.sh 与 Codex Monitor 通道、Codex CLI 独立执行与审查引擎" src="./assets/hero-zh-light.svg" width="100%" />
  </picture>
</p>

| # | 机制 | 实际帮你省什么心 | 对应文件 |
| :-: | :--- | :--- | :--- |
| **01** | **零噪音封装（`run_codex.sh`）** | 机械屏蔽 MCP/Hook 刷屏日志、只回传 `-o` 干净终稿、`resume` 严格校验 UUID、通过 `main "$@"` 一次性载入内存免疫长任务中途更新脚本截断、通过 `CODEX_WORKER_ACTIVE=1` 阻止嵌套套娃、自动识别 Codex 额度/限流报错（`failure_reason: quota` + 降级提示）、支持 `--worktree` 隔离，并在取消时清理整个子进程组（`TERM` → 有界 `KILL`）后再输出工作树快照。 | [`run_codex.sh`](./skills/codex-worker/scripts/run_codex.sh) |
| **02** | **两档只读规划（严格双盲 + 轻量审稿）** | 重大/不可逆架构走**严格双盲**（只传用户原始需求与代码路径、不传草稿也不加人为条框，分歧时至多互批 1 轮）；常规中型功能走**小安初稿 → Codex 自然只读审稿 → 核实定稿**，既省时间又不丢独立视角。 | [`plan.md`](./skills/codex-worker/references/plan.md) |
| **03** | **一键切换协作角色（`roles.md`）** | 随时在 Codex Monitor 侧栏点 `⇄` 或运行 `run_codex.sh --swap-role` 切换 5 档分工：**标准分工** `standard`（AGY 前端 × Codex 后端）、**角色互换** `swapped`（Codex 前端设计 × AGY 后端）、**Codex 全托管** `supervisor`（Codex 全栈 × AGY 总控验收，省 AGY 额度）、**AGY 全栈主写** `codex-lead`（AGY 全栈 × Codex 架构终审，省 Codex 额度）及 **AGY Solo** `solo`（AGY 全栈 + 干净子代理双盲规划与终审，由 `run_codex.sh` 机械拦截零调 Codex 作没额度兜底，且支持随时单次点名唤醒终审）；状态独立存在 `roles.v1.tsv`（纯 Bash 3.2 与 Node 双端零依赖）。 | [`roles.md`](./skills/codex-worker/references/roles.md) |
| **04** | **防过度防御 + 测试预算** | 约束 Codex 只在外层入口做参数校验，内部代码直来直去、不乱加无用抽象和水测试；交付必查 `git diff --stat`，臃肿就直接裁剪或续跑返修。 | [`backend.md`](./skills/codex-worker/references/backend.md) |
| **05** | **L0–L3 审查 + 两档终审门禁** | 按 `review.md` §1 分级表定义执行 L0 豁免；多轮纯 UI/局部展示交互快改快回、收口前一次总审，其余非 L0 改动当场必审；R1 审查**保持无倾向、不预设检查清单与禁言区**（释放真正第二大脑视角），在 Codex 主写模式（**Codex 全托管** `supervisor` 全栈及含 Codex 交付代码的**角色互换** `swapped`；**标准分工** `standard` 纯 Codex 高风险大改可选）中于 R1 **并行加派 1 个零上下文只读 `research` 子代理**消除同模型盲区、避免 `PASS` 后串行返工，由协调方对照源码与真实风险合并裁决；所有非 L0 改动提请提交/推送前须由**新开只读会话**对精确待提交快照或待推送范围确认达 `SIGN-OFF: PASS` 与 `ARCHITECTURE: PASS`（脚本机械锁 Codex 2 轮熔断；若 R2 报出实锤可局部修复缺陷且已修净验过，由 1 个零上下文只读 `research` 子代理接力复核最多 2 轮收口，避免带着未审新改动提交或卡停自主推进）。 | [`review.md`](./skills/codex-worker/references/review.md) |
| **06** | **双模式出图 + 跨媒介防锚定** | 跨架构、UI 与生图统一执行 **Core Rule 8**：方向已拍板走 **Mode A（共享规范批量生产）**，开放探索/推翻旧版/双边比稿强制 **Mode B（双向严格双盲比稿）**——仅传客观输入、双侧独立并行产出、以 `--cwd <项目> --isolated-dir <临时目录>` 隔离旧模板且不丢项目角色/预设与 Monitor 分组，并如实披露对比性质。 | [`imagegen.md`](./skills/codex-worker/references/imagegen.md) |

---

## 模型档位与额度纪律

标准 Skill 调用都会显式传 `--effort`（省略时继承 Codex CLI 配置或模型默认值）。默认命令**不写死 `--model`**，直接沿用你的 `$CODEX_WORKER_MODEL` 或本地 `~/.codex/config.toml`——注意如果本地配置默认切成了独立高耗旗舰档（如旧架构下的 `gpt-6.2-astra`），省略 `--model` 时脚本不会自动拦截，日常派活前请先确认有效模型，或设置 `CODEX_WORKER_MODEL` / 显式传主力档 `--model`：

> **强制边界说明**：参数与 UUID 校验、`review` 模式强制 `-s read-only`（且即使配置了 `CODEX_WORKER_SANDBOX`，`--mode exec --stage plan|review` 仍默认 `read-only`、`--mode resume` 未显式指定 `--sandbox` 时也不自动提权）、显式 `--model` 同步覆盖 `review_model`、带 `--milestone` 的 2 轮审查熔断与 `SIGN-OFF:`/`ARCHITECTURE:` 判定解析、`solo` 执行阻断、输出路径碰撞保护、防嵌套重入和取消时进程组清理均由 `run_codex.sh` **机械强制执行**；模型档位审批、待提交/推送快照绑定、Codex 主写模式的 R1 跨模型并行子代理审（**Codex 全托管** `supervisor` / 含 Codex 交付的**角色互换** `swapped`）、2 轮熔断后干净子代理接力收口、**AGY Solo**（`solo`）子代理软上限、文件所有权隔离和 Diff/图片验收由 Antigravity 协调端按 Skill 规范执行。

| 场景 / 档位 | 推荐模型档 | `--effort` | 怎么用、什么时候要问你 |
| :--- | :--- | :--- | :--- |
| **轻量 / 定点小修 / 批量出图** | 主力档（如 `gpt-6.3-astra`） | `medium` | `<=3` 文件定点小修或明确清单返修、`resume` 裁剪臃肿测试、Mode A 批量 `imagegen`、极小 R2 复核 |
| **常规开发 / 中型审稿 / 创意比稿 / L1 / R2** | 主力档（如 `gpt-6.3-astra`） | `high` | 默认平衡主力档：常规中小前后端功能、中型功能规划审稿、Mode B 视觉双盲比稿、L1 常规审查、R2 收敛复核 |
| **双盲规划 / 复杂开发 / L2 首审** | 主力档（如 `gpt-6.3-astra`） | `xhigh` | 双盲架构规划与 1 轮互批、复杂架构/跨层并发/状态机/大模块开发、L2 跨模块 R1 首轮深审 |
| **高风险规划 / 高风险 L2** | 主力档（如 `gpt-6.3-astra`） | `max` | 不可逆核心迁移/鉴权/同步规划、极端并发/算法、鉴权/资金/发版脚本高风险审查 |
| **终审门禁 / L3 审查** | 主力档 + `ultra`，或独立旗舰档 + `max` | `ultra` / `max` | 关键发版终审或 L2 没挖出来的疑难 Bug——**必须先征得你同意（或已在 Monitor 预设里显式配好），绝不自动调用** |

> **配合 Antigravity 原生 `Orchestrator` 模式使用**：本工作流与 Antigravity 内置的 **Orchestrator**（旗舰主控模型 + 轻量执行模型）天然互补、零冲突：
> - **主控模型（Orchestrator）**（接上 Codex 后日常开 `high` 档通常已绰绰有余）专职产品理解、架构与契约锁定、审 Diff 和实屏视觉把关。
> - **执行模型（Executor）**承担快速搜代码、跑构建/宿主测试与调用 `run_codex.sh`（默认分工下也负责轻量前端/UI 改动）。
> - **本地 Codex CLI** 提供真正的跨厂商独立第二大脑，既负责两档只读规划与非 L0 改动的提交前干净只读终审，也按当前角色承担后端/纯逻辑、前端界面设计（**角色互换** `swapped`）或全栈里程碑编码（**Codex 全托管** `supervisor`）——走你独立的 Codex 额度池，与 Antigravity 双核并行分摊额度消耗。
> - **堵住长上下文与碎轮询漏斗**：后台派单并完成必要的只读前瞻后，让 Antigravity 被动等完成通知，不要在长对话里反复查进度（装了插件直接看 **Codex Monitor** 面板、**0 Token 消耗**，纯 Skill 安装直接等宿主完成通知即可）；跑完一个大里程碑后及时 `/compact` 或开新对话，避免 200K+ 上下文滚雪球放大每一轮消耗。
> - 如果想在某个项目**长期默认开启 Codex 全托管（`supervisor`）**而不想每次对话重说，在该项目 `AGENTS.md` 或个人规则里加一行（例如“默认启用 `codex-worker` 的 `supervisor` / Codex 全托管模式”）即可。

---

## 封装脚本独立用法

`run_codex.sh` 也可以直接在终端或自己的脚本里单跑（默认省略 `--model` 继承本地配置；确认账号支持目标型号时再手传 `--model`）：

```bash
# 查询或一键互换当前协作角色（纯 Bash 执行，不启动 codex）
skills/codex-worker/scripts/run_codex.sh --get-role --cwd /path/to/repo
skills/codex-worker/scripts/run_codex.sh --swap-role
skills/codex-worker/scripts/run_codex.sh --set-role swapped --scope project --cwd /path/to/repo

# 只读双盲架构规划（默认 xhigh；不可逆核心迁移/鉴权/同步架构升 max）
skills/codex-worker/scripts/run_codex.sh \
  --mode exec \
  --sandbox read-only \
  --effort xhigh \
  --cwd /path/to/repo \
  --prompt "Perform a read-only architecture and failure-mode analysis..."

# 在独立 Git worktree 中并发开发后端模块（默认 high；复杂架构/大模块升 xhigh）
skills/codex-worker/scripts/run_codex.sh \
  --mode exec \
  --sandbox workspace-write \
  --worktree \
  --effort high \
  --cwd /path/to/repo \
  --prompt "Implement backend/ under the agreed contract..."

# 内置范围只读 L2 审查（支持 --uncommitted / --base main / --commit <sha>，不传 --prompt）
skills/codex-worker/scripts/run_codex.sh \
  --mode review \
  --effort xhigh \
  --cwd /path/to/repo \
  --review-flag --uncommitted

# 无过滤首轮只读 L2 正式签核（客观范围与目标 + 里程碑 2 轮熔断；若预设已配档位可省 --effort）
skills/codex-worker/scripts/run_codex.sh \
  --mode exec \
  --stage review \
  --sandbox read-only \
  --milestone M1 \
  --review-round 1 \
  --effort xhigh \
  --cwd /path/to/repo \
  --prompt "Perform an unfiltered READ-ONLY Round 1 independent review of uncommitted changes (see review.md Template 3a)."

# 按 session_id 续跑（必须传 --session；常规/worktree 任务显式传入第一轮报告输出的 `cwd:` 路径——
# 若第一轮开了 --worktree，这里必须填那个 worktree 路径，绝不要填主仓库路径，避免新旧版 Codex 漂回主目录；
# 若第一轮用了 --isolated-dir，续跑必须省略 --cwd，切勿把临时目录填回 --cwd，由脚本自动按 projectPath 恢复原项目与 solo 门禁）
skills/codex-worker/scripts/run_codex.sh \
  --mode resume \
  --session "<session_id>" \
  --cwd "<cwd_from_round_1>" \
  --effort medium \
  --prompt "Keep the core fix, remove redundant internal null-checks."
```

也支持通过环境变量设个人默认模型、推理强度和执行沙箱（命令行参数优先）：

```bash
export CODEX_WORKER_MODEL="gpt-6.3-astra"
export CODEX_WORKER_EFFORT="high"
# 可选：非只读 `exec` 阶段的默认沙箱（默认 workspace-write；
# 需跑 Blender/GPU 渲染、浏览器实测或联网装包时可设为 danger-full-access，
# `--mode review`、`--stage plan|review` 与 `--mode resume` 均机械防提权）：
# export CODEX_WORKER_SANDBOX="danger-full-access"
```

---

## 仓库结构

```text
antigravity-codex-workflow/
├── plugin.json                        # 官方 Antigravity 插件清单
├── mcp_config.json                    # 注册零运行时依赖的 SEP-1865 Codex Monitor MCP App
├── assets/
│   ├── logo.svg
│   ├── hero-en-light.svg / hero-en-dark.svg
│   ├── hero-zh-light.svg / hero-zh-dark.svg
│   ├── monitor-en-light.png / monitor-en-dark.png
│   ├── monitor-zh-light.png / monitor-zh-dark.png
│   ├── monitor-features-en-light.png / monitor-features-en-dark.png
│   ├── monitor-features-zh-light.png / monitor-features-zh-dark.png
│   └── social-preview.png
├── mcp/
│   ├── server.mjs                     # 零运行时依赖 MCP stdio 服务（SEP-1865）
│   ├── store.mjs                      # 本地运行态与进程存活检测
│   ├── log-parser.mjs                 # 有界实时 Codex CLI 日志解析器
│   ├── app.html                       # 单文件自包含监控面板（~1.0 MiB，< 10 MiB）
│   └── ui/                            # 面板源码（`app.mjs`、`role-prefs.{mjs,css}`）、3D WebP 资产与打包脚本
├── skills/
│   └── codex-worker/
│       ├── SKILL.md
│       ├── references/
│       │   ├── roles.md
│       │   ├── plan.md
│       │   ├── backend.md
│       │   ├── review.md
│       │   └── imagegen.md
│       └── scripts/
│           ├── run_codex.sh
│           ├── role_policy.sh
│           ├── review_state.sh
│           ├── run_state.sh
│           └── worker_prefs.sh
├── tests/
│   ├── run_codex.test.sh
│   ├── run_codex_review.test.sh
│   └── mcp_monitor.test.mjs
├── README.md
├── README.zh-CN.md
└── LICENSE
```

## 开源协议与免责声明

本项目基于 [MIT 协议](./LICENSE)开源。

*免责声明：本项目为独立社区开源工作流 Skill，与 Google（Antigravity / Gemini）及 OpenAI（Codex）无隶属、合作或官方背书关系。文中涉及的产品名称与商标均归各自权利人所有。*
