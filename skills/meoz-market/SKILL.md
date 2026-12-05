---
name: meoz-market
description: 使用猫头鹰数据的分钟、分笔、逐笔接口与实时订阅、文件下载能力，并从 t.meoz.cn 同步对应接口契约。
---

# 猫头鹰数据

通过本 Skill 自带的 `scripts/meoz.py` 使用猫头鹰数据。不要要求用户安装 CLI，不要自行拼接包含 API Key 的 curl、PowerShell 或其他命令。

## 接口范围

猫头鹰 `meoz-market` 提供股票、ETF、可转债和指数的分钟、常规分笔、逐笔历史、对应实时订阅与文件下载接口。基础资料、日周月行情、竞价及竞价分笔、情绪、财务、资金和龙虎榜等使用猫爪 `meoz`。

本 Skill 只同步本站分发的接口目录。执行 `list` 查看全部接口，用 `search` 检索接口。条目的 `edition` 区分网站，`service:live/history` 区分日内与历史；它们是文档元数据，不是请求体参数。详细参数以 `show` 返回的逐接口契约为准；目录条目不代表当前账号已获得该接口权限。

## 基本规则

1. 所有数据必须来自真实 API，不得编造。
2. 请求前根据本地最新 OpenAPI 文档确认接口、参数和字段。
3. API Key 只交给请求脚本处理，不在回复、日志、请求文件或命令参数中输出。
4. 向用户展示整理后的结果，不直接堆砌原始 JSON。
5. 明确区分接口返回数据、计算结果和分析判断。
6. 根据选中的接口确定日内或历史地址；不要根据日期或同名 apiname 猜测服务。
7. 接口文档可以自动更新；Skill 自身更新必须先获得用户确认。

## 使用脚本

定位本 Skill 目录，使用当前系统可用的 Python 3 解释器执行 `scripts/meoz.py`。Windows 和 macOS 使用同一份脚本。

```text
python scripts/meoz.py status
python scripts/meoz.py configure-key
python scripts/meoz.py set-history-line normal
python scripts/meoz.py set-history-line vip
python scripts/meoz.py test-endpoints --kind intraday
python scripts/meoz.py test-endpoints --kind history
python scripts/meoz.py sync
python scripts/meoz.py list
python scripts/meoz.py list --kind history
python scripts/meoz.py search "<关键词>"
python scripts/meoz.py show "<operation_id>"
python scripts/meoz.py query --operation-id "<operation_id>" --request-file "<JSON文件>" [--task-id "<任务ID>"]
python scripts/meoz.py query-batch --operation-id "<operation_id>" --request-file "<JSON数组文件>" [--task-id "<任务ID>"]
python scripts/meoz.py download --operation-id "<operation_id>" --request-file "<JSON文件>" --output "<Parquet文件>" [--task-id "<任务ID>"]
python scripts/meoz.py ticket --request-file "<JSON文件>" [--task-id "<任务ID>"]
python scripts/meoz.py check-skill-update
python scripts/meoz.py update-skill --confirm
```

请求文件只包含 API 的 `apiname`、`fields` 和 `params`，不得写入 API Key 或选线字段。通过命令参数 `--operation-id` 指定查找到的接口；脚本从接口文档确定日内或历史 URL。

## 首次使用

1. 执行 `status`，检查 API Key、日内／历史地址和本地文档。
2. 没有 API Key 时，提示用户设置环境变量 `MEOZ_API_KEY`，或者征得同意后执行 `configure-key`，通过隐藏输入保存。
3. 本地没有接口文档时执行 `sync`。
4. 配置和文档准备完成后继续原始查询，不要求用户重新提问。

API Key 读取优先级：

1. 环境变量 `MEOZ_API_KEY`
2. `~/.meoz-market/config.json`
3. 未配置时停止请求并提示用户

不要从浏览器 Cookie、网页会话、OpenAPI 或网页源代码中提取 API Key。

## 请求地址

日内接口使用下列 HTTPS 节点：

- 深圳：`https://sz.meoz.cn:6688/api`
- 上海：`https://sh.meoz.cn:6688/api`

历史接口使用独立地址：

- 普通历史：`https://hist.meoz.cn:6688/api`
- VIP 历史：`https://hist-vip.meoz.cn:6688/api`

根据 `search/show` 找到的具体 `operation_id` 确定服务。历史默认使用普通历史地址；用户明确要求 VIP 历史节点时执行 `set-history-line vip`。同名日内和历史接口通过各自的接口标识区分，请求 JSON 不增加选线字段。日期参数遵循该接口的文档规则，历史服务只能查询已发布数据，失败时不回退到日内。

日内查询在深圳、上海节点中选择首选地址。用相同的 `--task-id` 保持组合查询和分页的首选节点一致；只有连接失败或超时时尝试另一日内节点，HTTP 和业务错误不会切换节点。

数据请求和文档同步均使用官方 HTTPS 地址；`status` 显示实际配置的日内、历史和 Manifest 地址。

## 文档同步

文档 Manifest 来自 `https://t.meoz.cn/api/docs/manifest`，其 OpenAPI 资产是本站逐接口契约的汇总目录，不是旧版通用 `/api` Schema。单接口页面与该目录使用同一份契约；`show` 给出单接口说明链接和 `/api/openapi?slug=...` 链接，并展示契约中的请求、响应和服务器信息。

每次触发本 Skill 时先执行 `sync`：

1. 距上次 Manifest 检查不足一小时，脚本直接使用本地文档。
2. 超过一小时，脚本携带本地 ETag 检查 Manifest。
3. 文档版本或 SHA256 变化时下载固定发布版本的文件，校验 SHA256 和大小后原子替换本地文档。
4. 下载或校验失败时保留旧文档。
5. 比较本站完整清单中的稳定文档 ID：新增返回 `added_interfaces`，版本或 SHA256 改变返回 `updated_interfaces`，从公开清单消失返回 `removed_interfaces`。首次同步返回 `initialized:true` 和接口总数，不将已有接口全部当作新增。菜单调整不报接口修改。
6. 完整清单校验失败保留旧目录；成功同步后撤下的接口停止出现在检索结果中，也不能借助旧缓存继续调用。所选文档更新失败时只复用已验证缓存，并给出提示。
7. 普通命令的 `updates` 返回文档版本、上述变更、本次更新说明和 `skill_update`；跨版本时补齐中间更新日志。日志补齐失败不影响已校验文档，需说明 `changelog_warning`。

网络不可用但已有有效文档时继续工作，并简要说明更新检查失败。首次使用且没有可用文档时停止查询并说明原因。

## 查询工作流

### 1. 理解需求

识别数据对象、时间范围、证券代码或市场、字段、排序、筛选、分页、统计和展示要求。可以从接口默认值或上下文可靠推断时采用合理默认值；缺失信息会明显改变结果时才询问用户。

### 2. 查找接口

需要完整清单时执行 `list`，可按 `--kind intraday/history` 筛选。按需求执行 `search`，根据标签、标题、描述和 `apiname` 选择候选操作；再执行 `show` 读取操作的 `apiname`、参数 Schema、必填项、默认值、字段说明、示例、响应结构和特殊限制。不要只凭记忆猜测参数或字段。

### 3. 构造并执行请求

单次请求文件示例：

```json
{
  "apiname": "minute",
  "fields": "tradedate,symbol,trademin,close",
  "params": {"symbols": "600000", "tradedate": "20260924"}
}
```

使用 `show` 返回的 `operation_id` 调用，例如：`python scripts/meoz.py query --operation-id reference_history_stock_minute --request-file request.json`。历史接口同样使用这一方式，请求 JSON 不增加任何选线参数。直接调用 API 时，使用对应文档的 URL 与原有请求体。

JSON 请求使用 `query`。同一接口的多个查询或分页使用 `query-batch`，文件为请求 JSON 数组，各项必须与命令指定的接口匹配。不同接口或相互依赖的请求分别执行命令，并传入相同的 `--task-id`。脚本在内存中注入 API Key，负责选线、有限重试和错误脱敏。

三个逐笔下载页（`level2/quote-history`、`level2/trade-history`、`level2/order-history`）也属于历史服务。保存 Parquet 时使用 `download`，按文档在 `params` 中设置 `format=parquet`；脚本注入密钥、流式保存并校验文件头尾，输出大小和 SHA-256，拒绝覆盖已有文件。保存后按需求回读数据；文件校验不能证明上游数据完整。`query`/`query-batch` 处理 JSON，逐笔分页查询应显式使用 `format=json`。`code_samples` 用于理解请求，不复制 API Key 到命令。

实时连接票据使用 `ticket`，请求文件中可以包含 `channel`、`symbols`、`groups`、`fields`、`event_types`、`ttl_seconds` 和 `stream_version`，按所选票据接口的文档传入。脚本只申请票据，不建立或持续消费 WebSocket。

### 4. 处理错误

- 400或参数错误：重新读取操作文档，修正一次后重试。
- 401：提示 API Key 无效或失效，不重复请求。
- 403：提示权限、套餐或额度问题。
- 429：遵循 `Retry-After`，单次等待最多30秒并有限重试。
- 5xx：有限指数退避重试。
- 连接错误：日内接口可尝试另一日内节点；历史接口不跨服务回退。
- 空结果：检查日期、证券代码和筛选参数，不描述成接口故障。

不得形成无限重试。

## 整理结果

1. 根据响应中的 `fields` 顺序解释二维数组。
2. 优先采用 OpenAPI 的中文字段说明。
3. 股票代码、日期和标识符按字符串处理。
4. 金额、比例和数量按文档单位格式化，不猜测单位。
5. 多条对比数据优先使用紧凑表格。
6. 时间序列说明趋势、变化范围和关键节点。
7. 数据量较大时先概括，再展示最相关部分。
8. 用户要求保存时再输出 CSV、JSON 或其他文件。
9. 分析结论必须能追溯到本次查询结果。

最终答复跟随用户使用的语言。

## Skill 自身更新

每小时检查 Manifest 时同时比较 Skill 版本和资产 SHA256；没有变化时保持静默。发现新版时读取 `skill_update.remote_version` 和 `release_notes` 并告知用户（旧 Manifest 无说明时读取 Skill 更新日志），不得在普通查询中静默替换。

用户明确同意后才执行 `update-skill --confirm`。更新必须重新获取 Manifest、校验 SHA256 和大小、检查压缩包路径安全、确认 Skill 名称为 `meoz-market`、原子替换并在失败时保留原版本。用户配置和文档缓存存放在 `~/.meoz-market`，不随 Skill 替换。新版本从下一次调用生效。

## 配置意图映射

- “查看请求地址” → `status`
- “测试日内地址” → `test-endpoints --kind intraday`
- “测试历史地址” → `test-endpoints --kind history`
- “列出接口” → `list`
- “列出历史接口” → `list --kind history`
- “更新接口文档” → `sync --force`
- “检查 Skill 更新” → `check-skill-update`

不展示完整 API Key。历史节点的实际选择以 `status` 返回结果为准。

## 文档与 Skill 更新

运行普通命令时检查官方 Manifest，检查间隔为一小时，并返回 `updates`。新清单提供逐接口版本，`list` / `search` 只读取清单，`show` / 查询按需下载所选接口及其引用 Schema，验证大小和 SHA256。接口文档校验失败时保留旧缓存并提示失败；清单缺少逐接口字段时兼容完整 OpenAPI。

`updates` 包含文档版本、本次说明、跨版本变更和 Skill 升级提醒。向用户说明可用的新 Skill 版本和更新说明；仅在用户明确确认后执行 `update-skill`。升级保留用户配置和文档缓存。
