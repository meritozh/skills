---
name: ui-design
description: "Design, refine, and review the user interface of websites, apps, dashboards, and components: a one-line visual north star, three directions compared side by side on request, conflicts between design docs and code, real-browser screenshots checked by a script, and one independent visual and UX review. Working files go to .scratch/ui-design/<task>/; design docs, the design spec, and confirmed mockups go to docs/design/. Use when the user wants a new screen or page designed, an existing UI polished or reworked, design directions compared, a screenshot rebuilt, the project's design spec sorted out, or a UI reviewed (设计界面, 改版, 优化 UI, 比较设计方向, 截图还原, 设计规范, UI 评审, DESIGN.md). Not for business logic, APIs, code tidying with no visible change, a fully specified small edit (copy, a count, removing a named element, reusing an existing style), how a feature behaves (shape), or a broken render (code-bugfix)."
---

# ui-design

先定下一句设计北极星，再让构图、字体、色彩、素材和交互都朝它靠拢，做出一眼认得出来的界面。克制是留下最有力量的选择、删掉没有贡献的元素，不是把所有风格磨成中庸。界面好不好看、任务走不走得通，分开验收。

常见任务只读本文件和 [轻路径](references/light-path.md)，其余参考等下面点名的情况出现了再读。相对链接从本文件所在的目录算起，本目录记作 `<skill>`；前端怎么实现按项目自己的约定来。

## 文件放哪

- **过程文件**放 `.scratch/ui-design/<任务名>/`：候选方向、对比页、截图、素材缓存、日志。`project` skill 已把 `.scratch/` 写进 `.gitignore`，细则见 [任务工作区](references/workdir.md)。
- **正式产物**放 `docs/design/`：项目设计规范 `docs/design/DESIGN.md`，每个任务的设计说明 `docs/design/<任务名>.md`，用户确认过的设计稿 `docs/design/<任务名>/`。这些文件写的是设计现在是什么、为什么，用现在时，不记过程和计划；写完交给 `technical-writing` skill。
- 可运行的界面写进项目代码，页面引用的图片写进项目正式的资产目录。正式文件不引用 `.scratch`。

## 选择范围

- 只读和任务相关的页面与资料，不先通读整个项目。只有缺的信息会改变核心方向、又推断不出来时，才按 [references/asking.md](references/asking.md) 集中问一次；改得回来的细节自己决定，并说明假设。
- 回复、设计说明和交付说明用用户使用的语言；界面文案用产品面向用户的语言，没有说明时跟随用户。本 Skill 用中文写成，用户用英文时不要因此夹带中文。
- 用户定下的品牌、参考、页面结构和交互约束优先。项目里的设计文档（包括 Agent 指令文件里写视觉的段落）彼此冲突或和代码对不上时，不强行同时满足，在方向确认时挑明打算按哪份做；没有确认环节时写进交付说明。分清用户要的是借鉴风格、重新设计还是精准还原，不自己换目标。
- 设计说明、设计稿、原型和可运行的产品是不同的交付物：只要评审时不改文件，只要设计时不改业务代码。
- 新建界面、多方向探索或存量重塑时，先定用哪个生图工具，见下面的[生图工具](#生图工具)。无生图能力时不问，直接写代码。
- 要留多方向候选、过程截图或中间素材时，放进 `.scratch/ui-design/<任务名>/`，见 [任务工作区](references/workdir.md)；直接实现单页或改现有代码时写目标文件，不预建过程目录。

| 当前范围 | 怎么走 |
| --- | --- |
| 小改动：用户点名了要改的元素和改法，例如改文案、调数量、删指定元素，或“保存按钮换成绿色”“这里间距大一点” | 直接改，一两句话交付；不盘点现状、不定方向、不派评审。只改文案、数量或复用现有样式的，改完就交；改了颜色、间距或样式的，在目标视口看一眼改动处和相邻元素。只说别扭、不好看、想优化而没点名改哪里的，不算小改动 |
| 新界面；用户已选定方向，或继续已确认的方向 | [轻路径](references/light-path.md)，第 1 步“方向”那一行按下一节的页面类型写。方向没经用户确认、又没授权直接做时，在第 1 步发出方案后停下；继续已确认的方向时只检查受影响的区域与状态 |
| 明确要求比较设计方向或版式 | 在原任务上叠加 [显式探索](references/task-explore.md)；数量服从用户，未指定时才默认三个 |
| 要比较的是流程或交互结构（界面上放什么、放哪里、用户怎样完成任务），而不是长相 | 交给 `prototype` skill：它在真实页面里用现有样式做结构变体 |
| 单个组件，要打磨到极致或做出辨识度 | 走轻路径，范围只是这个组件，只做一个方向：先定一个视觉主角，从它取色，力气集中在主操作那一刻 |
| 把用户已认可的原型实现为真实项目的代码 | 原型只当视觉标准：不用 iframe 嵌入，不把原型的样式和脚本整段搬进工程；用项目已有的组件、样式变量和组件库实现，不引入同类的第二个库 |
| 存量项目里优化 UI、改流程或加新功能 | 先分清用户要哪一种：优化 UI 可以重新决定偶然形成的视觉默认值，品牌资产保留；改流程和加新功能沿用现有视觉，不走视觉方向探索。盘点现有页面、设计变量和共享组件，留基线截图，从源头修改 |
| 整理或沉淀项目设计规范：几份设计文档打架、文档和代码对不上，或要从现有页面提炼规范 | 列出找到的规范文件和互相冲突的地方交给用户，不擅自合并、改写或删除这些文档。用户定下以哪份为准以后，规范写成一份 `docs/design/DESIGN.md`，旧文件按用户的决定删除或移走 |
| 截图还原 | [布局与视口](references/layout-and-viewport.md) 的“精准还原”，再从轻路径第 2 步进入 |
| UI/UX 评审 | 读 [只读评审](references/task-review.md)，交付证据与建议后停止；不生成新方向，不进入修正循环 |

## 生图工具

静默运行 `node <skill>/scripts/oiloil-image.mjs pref`，并探测宿主有没有原生生图。确定要生图后再读 [生图设计与还原校准](references/image-ideation.md)。

| `pref` | 做法 |
| --- | --- |
| `oiloil` | 运行 `oiloil-image.mjs balance`。已登录且余额 ≥ 3 时沿用 `oiloil-image.mjs`，不每轮重问授权；余额不足或登录失效时回退宿主生图，提示一次，不改偏好 |
| `host` | 用宿主生图，不查余额，不提 Oil 登录和积分；宿主不能生图时直接写代码 |
| `unset`，两个都能用（Oil 已登录且余额 ≥ 3） | 在方向确认点合并问一次：Oil 耗积分，构图和参考图稳定性略好；宿主不耗 Oil 积分。选后运行 `pref set oiloil` 或 `pref set host`，用户随时可以改口 |
| `unset`，只有 Oil 能用 | 在方向确认点写明耗积分、待确认，不落盘偏好 |
| `unset`，只有宿主能用 | 直接用宿主生图，不问，不落盘偏好 |

没有确认点、又没授权积分时，用宿主生图或直接写代码。

## 页面类型

按本次页面的实际任务选，“App”“SaaS”这些说法本身不决定类型。它决定轻路径第 1 步“方向”那一行要多交什么：

| 页面实际任务 | 多交什么 |
| --- | --- |
| 说服、品牌表达、发布或展览 | 从 [说服型骨架](references/direction-persuasion.md) 选一个首屏骨架，骨架定了再写文案 |
| 处理对象的工具与后台，浏览与挑选内容的页面 | 首屏就是第一排内容或工作区本身：页头压成一行，第一排内容完整出现在首屏，不放首屏口号和解释这个页面的段落 |
| 小游戏、抽奖、计时养成或强手感操控 | 先读 [游玩](references/play.md) 的对象与状态盘点 |

## 什么时候加深

轻路径里方向由主 Agent 自己定，只做一个，不拆标杆、不派概念子 Agent。下面的情况出现时才加深；加深只换第 1 步的做法，实现、截图、评审和交付不变。

| 情况 | 加深成什么 |
| --- | --- |
| 用户要比较方向或版式 | [显式探索](references/task-explore.md)；方向卡和差异检验按 [设计方向](references/design-direction.md) |
| 用户要更有辨识度的方向、对第一版方向不满意，或明确要在定方向上多花成本 | [设计方向](references/design-direction.md) 的“用生成引擎起方向”：全新子 Agent 出概念，主 Agent 选，另一位评审者把关 |
| 用户给了要对标的产品，或要求先看同类怎么做 | [设计方向](references/design-direction.md) 的“认品类，拆标杆”，取到真实画面再拆 |

## 按需再读

页面里出现了左列的东西，或评审指出这一类问题时再读，不预读。

| 出现了什么 | 读 |
| --- | --- |
| 字体、色彩、层级、图标拿不准，或评审指出层级与可读性问题 | [视觉语言](references/visual-language.md) |
| 需要图：选素材、生成配图、让图和页面接成一体、3D 与视频 | [素材](references/media.md) |
| 先生成 UI 设计稿再实现 | [生图设计与还原校准](references/image-ideation.md) |
| 动效手感、界面过渡、时长 | [动效](references/motion.md) |
| 落地页、品牌页、发布页、展览页的滚动动效：要有按内容出场的区块，和至少一段滑动驱动的叙事 | [滚动叙事](references/scroll-narrative.md) |
| 跨端视口、触控尺寸、窄屏弹窗与键盘遮挡 | [布局与视口](references/layout-and-viewport.md) |
| 截图工具的其他用法、检索下载素材、拼图对比 | [工具](references/tools.md) |

展示功能特性或业务证据时，先判断内容适不适合用卡片：靠大图和连续排版建立气氛的页面，不强塞卡片。表单、复杂状态与浮层的专项设计细则不在本版本内，项目或宿主已有相应规范时照用。

## 评审与交付

轻路径第 4 步的评审按改动选方式，评审标准由评审者读，主 Agent 只交接材料：

| 改动 | 评审 |
| --- | --- |
| 方向探索阶段的对比页 | 先交给用户；几个首屏和版式变体不派画面评审，用户要求时再评 |
| 新界面、整体改版，选定方向之后 | 做完代表性页面、自查过截图以后派一轮，单页也照做，按问题改完再交付；10 分制，报告评分和剩余差距 |
| 已有界面润色一整页以上，或只要求评审现有界面 | 按“存量已有界面润色评审”，一轮，不打分 |
| 小改动、局部低风险修改 | 主 Agent 自己看，不派评审者 |

- 页面有主要操作流程时，UX 走查按 [轻量 UX 走查派发](references/ux-review.md)：不给具体用户案例和预期路径，让走查者从真实页面推断目标并走一条主要路径。修正后由主 Agent 做功能验证，不强制再派。
- 风格开始漂移、意见反复时，保留最合适的版本并说明取舍；没完成的必需功能照实列出。
- 并行制作时按独立页面、素材或方向分工，不让多个执行者同时改同一份共享样式。
- 文案空泛或读着不自然时，标题、说明这类成段的文字用 `unslop` skill 改；按钮、标签和报错仍按本 Skill 的规则写。

### 接下来可以做

交付说明的最后，列出用户接下来可以选的事，最多三条，按 [references/asking.md](references/asking.md) 用提问工具发出，推荐的放第一个。小改动、本轮停在确认点、用户已经说了下一步，或者无人值守时不列。

- 只列当前真能做、还没做过的：做完整页、沿用这一页做其他页面、补动效、换一个方向对比、先生成设计稿再实现、按评审最重要的两三条建议修改。接后端这类工程任务写在“哪些没做”里。
- 每条一句话，用用户的说法，写清做完能得到什么、要付出什么（时间、Token、新建或修改哪些文件、生图积分）。代价没实测过就用粗略的说法，不编数字。

## 能力边界

看不了图时写明“未验证实际视觉”，不给视觉打分；没有可运行的环境时，不说交互已经通过。用户要能运行的界面、却只能交出方案时，标出没做完的部分。不能生成图片时，用手头合适的素材，或交一份素材需求加一个能用的占位版本。只用任务已经授权的服务，不自己接入付费服务；上不了网时用已有的参考，并说明来源。
