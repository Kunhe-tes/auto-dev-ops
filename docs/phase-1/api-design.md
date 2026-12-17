# Auto DevOps 第一期接口设计

[产品需求](product-requirements.md) · [开发任务清单](development-tasks.md) · [仓库接口规范](../frontend/api-and-data.md)

## 1. 契约范围

已确认的数据流为「获取项目 → 用户确认 → 一次提交 HTML、路由和菜单 → 外部分析 → 流式回答拆分方案 → 对话调整 → 确认生成骨架 → 返回画布地址」。菜单、创建任务、查询分析、对话调整与确认生成骨架使用同源 HTTP 接口。当前项目 ID 为 `p1`，其他研发流程仍由 Mock 提供。本文的端点、字段、异步查询和消息格式是前端开发草案，尚未与真实外部平台联调。

- 业务组件调用统一接口模块。以同源 `/api` 为根路径，下表均省略此前缀。开发开关显式启用 Mock，生产默认关闭。菜单读取按需求例外处理，失败时明确提示使用 Mock。
- 除原型创建外，正文使用 JSON。成功直接返回描述的对象，空列表返回 `[]`。ID 为字符串，时间为带时区的 ISO 8601 字符串。外部数据按 `unknown` 校验。
- 下文 `T` 代表 `/tasks/{taskId}`，`C` 代表 `T/components/{componentId}`。路径中的 ID 取自响应，不能用名称或数组下标替代。
- 创建、重试分析、启动开发、微调和整页锁定使用 `Idempotency-Key` 请求头。同一操作的网络重试复用键和内容，返回原结果。相同键不同内容返回 409，用户修改输入或主动重新执行时使用新键。
- API 是任务、版本和验收状态的依据。iframe 不负责创建任务、保存提交或批准验收。

## 2. 项目和菜单

| 编号 | 方法与路径 | 响应 | 使用时机 |
| --- | --- | --- | --- |
| P1 | GET `/projects/current` | `{ id, name, framework }` | 点击新页面开发，示例项目名为 `auto-dev-ops` |
| P2 | GET `/projects/{projectId}/menus` | `MenuNode[]` | 进入新页面开发时读取，可手动重试 |
| P3 | GET `/projects/{projectId}/routes` | `{ path: string }[]` | 校验业务路由是否已存在 |

```ts
interface MenuNode {
  id: string
  name: string
  path: string | null
  children: MenuNode[]
}

type MenuPlacement =
  | { parentId: string | null; referenceMenuId: string; position: 'before' | 'after' }
  | { parentId: null; referenceMenuId: null; position: 'first' }

interface PageConfig {
  projectId: string
  pageName: string
  routePath: string
  menu: MenuPlacement & { name: string }
  menuSource: 'api' | 'mock'
  menus: OrderedMenu[]
}

interface OrderedMenu extends Omit<MenuNode, 'children' | 'path'> {
  sort: number
  path?: string | null
  parentId?: string | null
  children: OrderedMenu[]
}
```

`parentId` 由选中节点所在层级推导，根级为 `null`。仅空树允许 `first`。选择目录作为参照时仍为同级插入。确认时复制完整树，保留已有元数据，按当前顺序重算每层从 1 开始的 sort。新节点使用 new- 加请求幂等键作为临时 ID，path 与 routePath 相同。路由校验按去除首尾空白和非根路径末尾斜杠后的值比较，提交时再次检查冲突。

## 3. 联合提交与异步分析

### 请求与降级

P2 接收数组或 `{ data: [...] }`，按返回的数组顺序展示。数字 ID 转为字符串，缺少 children 的叶子按空数组处理。空数组有效。网络错误、8 秒超时、非成功状态或无效树触发模拟菜单，用户可以重新读取。接口菜单中的路径也参与冲突校验。

T1 接受直接返回或 data 包装的 taskId。提交失败保留表单，重新提交相同配置复用幂等键。后端应将 `menuSource: "mock"` 视为模拟配置，禁止用它覆盖正式菜单。

本地开发配置 `VITE_API_PROXY_TARGET` 后，Vite 将请求转发到该地址。未配置代理且开发 Mock 开启时，Vite 提供任务回执、分析、树调整和骨架生成的模拟响应。生产环境需部署同源 /api 转发。

### T1 创建研发任务

`POST /api/tasks` 使用 `multipart/form-data`。表单只有两个部分，`prototype` 是原始 File，`config` 是 PageConfig 序列化后的 JSON 字符串。浏览器生成 multipart 边界。无需单独上传文件或先注册业务路由。

```ts
const config: PageConfig = {
  projectId: 'p1',
  pageName: '客户管理',
  routePath: '/customers',
  menu: { name: '客户管理', parentId: null, referenceMenuId: 'home', position: 'after' },
  menuSource: 'api',
  menus: [
    {id:'home',name:'Home',path:'/',sort:1,children:[]},
    {id:'new-example',name:'客户管理',path:'/customers',parentId:null,sort:2,children:[]},
  ],
}

const body = new FormData()
body.append('prototype', file, file.name)
body.append('config', JSON.stringify(config))
```

Mock 校验文件可读、非空白、扩展名和大小上限 2,000,000 字节，校验项目、必填字段、路径、参照节点及父子关系。成功返回 HTTP 202，表示已受理。

```json
{
  "taskId": "t1",
  "stage": "upload",
  "analysisId": "a1",
  "status": "pending"
}
```

提交失败保留用户输入。已经获得任务 ID 后，刷新或重新进入工作台先查 T3，禁止自动再次调用 T1。

### 任务查询与阶段变更

| 编号 | 方法与路径 | 请求或前置条件 | 响应 |
| --- | --- | --- | --- |
| T2 | GET `/tasks?projectId=p1` | 项目筛选可省略 | 按更新时间倒序的 `TaskSummary[]` |
| T3 | GET `T` | 进入工作台或恢复任务 | `TaskDetail` |
| T4 | GET `T/analysis/{analysisId}` | 订阅指定分析批次 | SSE 首轮回答，兼容旧 JSON |
| T5 | POST `T/analysis` | `{ previousAnalysisId }`，仅失败或无可用结果时 | 202，同 T1，任务 ID 不变，分析 ID 更新 |
| T6 | GET `T/components` | 缺少分析 ID 时使用 | 同 T4 |
| T6a | POST `T/components/messages` | `{ initial, history, message, tree?, previous? }` | SSE 后续回答 |
| T7 | PUT `T/components` | `{ initial, history, tree? }`，确认并生成骨架 | `{ previewUrl, tree? }`，成功后进入组件拆分预览 |
| T9 | POST `T/acceptance` | `{ versions: { "f": 2, "r": 1, "b": 1 } }` | `TaskDetail`，记录锁定清单与时间 |
| T10 | POST `T/reopen-split` | 仅首次生成需求规格前可用 | `TaskDetail`，返回拆分并保留上次名称和顺序 |

```ts
type Stage = 'upload' | 'review' | 'split' | 'development' | 'acceptance' | 'locked'
type ComponentStatus = 'draft' | 'spec' | 'tickets' | 'run' | 'failed' | 'preview' | 'accepted'

interface TaskSummary {
  taskId: string
  projectId: string
  projectName: string
  pageName: string
  stage: Stage
  updatedAt: string
}

interface TaskDetail extends TaskSummary {
  config: PageConfig
  fileName: string
  analysisId: string
  previewUrl: string | null
  groups: ComponentGroup[]
  lockedVersions: Record<string, number> | null
  lockedAt: string | null
  events: { at: string; text: string }[]
}

interface ComponentGroup {
  id: string
  name: string
  items: ComponentSummary[]
}

interface ComponentSummary {
  id: string
  name: string
  description: string
  dependencies: string[]
  status: ComponentStatus
  version: number
  acceptedVersion: number | null
}
```

### 拆分确认页与骨架预览

- T1 提交 HTML、菜单及路由后由服务端启动模型分析，前端凭任务 ID 进入拆分助手。存在分析 ID 时请求 T4，否则请求 T6。重连同一批次应重放完整回答。旧 JSON 的 pending 和 running 状态沿用轮询，完成后可返回 reply 或结构数据。
- T4、T6、T6a 使用 `text/event-stream`，UTF-8 编码。每个事件以空行结束。delta.text 可在任意位置切分 Markdown 正文。前端按顺序拼接后实时渲染，历史记录保留原文。前端不从回答推断组件树。以下为一次回答示例。

```text
data: {"type":"delta","text":"页面结构\n"}

data: {"type":"delta","text":"  - ReportFilters 全局报表筛选"}

data: {"type":"done","taskId":"task1"}

```

- done 可附带最新完整 tree，首轮也可附带 previewUrl。若没有 tree，本轮仅保存回答，T7 必须返回最终树。收到 `{"type":"error","message":"分析失败"}` 或意外缺失 done 视为失败，丢弃未完成内容。
- 用户主动停止时，前端中止当前请求并保存已显示的 Markdown。首轮用 `initialStopped: true` 标记，后续轮次在对应 history 项附加 `stopped: true`。服务端应在连接断开时取消上游生成，后续请求只将已停止的回答作为对话上下文，保留最后一次完整方案。
- 树节点使用稳定的字符串 `id`、`name`、可选英文组件名 `componentName`（如 `ReportFilters`，与中文 `name` 同行展示，缺省时仅显示 `name`）、可选 `description`、`children` 和 `dependencies`。有子节点的项用于分组，叶子参与开发验收。依赖应指向其他叶子且无环。保留后端业务扩展字段。演示组件的 `kind` 为 0、1、2，其他组件按通用模板展示。
- initial 为首轮回答，history 是按时间排列的 `{ text, reply }` 数组。T6a 另带本轮 message。Mock 支持按名称改名、添加、删除、拆分、组内排序及通过 previous 快照撤销。
- T7 只在用户点击「确认拆分并开始需求澄清」时调用。相同版本失败重试复用幂等键。返回的 `previewUrl` 优先，也可复用分析结果中的地址。仅允许同源或 `VITE_PREVIEW_ORIGINS` 列出的 HTTP(S) 来源，多个来源以逗号分隔。iframe 使用对应 origin 及任务 ID 通信。进入「组件拆分」后自动展示当前组件的澄清问题，生成首份规格后进入 development。工作台不再调用 T7，修改方案需返回独立确认页。

T9 校验组件集合完整且版本与当前已验收版本逐一相符。若有变更，返回 409 并刷新任务，不能锁定过期清单。

### 分析结果示例（T4）

状态为 `pending` 或 `running` 时返回 `{ taskId, analysisId, status }`。失败时状态为 `failed` 并附带 `error`。成功示例如下。

```json
{
  "taskId": "t1",
  "analysisId": "a1",
  "status": "completed",
  "stage": "review",
  "previewUrl": "/mock-preview/t1",
  "groups": [
    {
      "id": "query",
      "name": "筛选与查询",
      "items": [
        { "id": "f", "name": "筛选条件", "description": "发布查询条件", "dependencies": [], "status": "draft", "version": 0, "acceptedVersion": null },
        { "id": "r", "name": "结果列表", "description": "展示匹配客户", "dependencies": ["f"], "status": "draft", "version": 0, "acceptedVersion": null }
      ]
    },
    {
      "id": "actions",
      "name": "结果操作",
      "items": [
        { "id": "b", "name": "批量操作", "description": "处理选中客户", "dependencies": ["r"], "status": "draft", "version": 0, "acceptedVersion": null }
      ]
    }
  ]
}
```

展示树前校验组件非空、ID 唯一、依赖存在且无环。生成后校验预览地址。空结果或结构异常显示不可用原因，保留任务供重试。T4 已返回完整树时直接复用，避免紧接着再调用 T6。

建议每次响应结束后间隔 2 秒再查，等待 60 秒后暂停并提供「继续查询」。超时不等同分析失败。切换任务或离开页面时取消轮询，丢弃任务 ID、分析 ID 或开发批次不匹配的响应。

## 4. 组件研发与版本

C2 按任务和组件 ID 隔离对话。选中没有记录的草稿组件时发送 `start`，此时 text 为空。用户输入后发送 `answer`。component 包含 id、name、description 与 dependencies。initial 与 history 仅取自当前组件，历史轮次包含 text、reply 和可选 stopped。后端据此调用模型，凭据由服务端管理。

- 复用 T6a 的 SSE 格式，done 可附带 taskId、componentId 和 canConfirm。兼容 JSON 的 reply。若未返回 canConfirm，首轮用户消息得到完整回复后允许确认。
- 切换组件时保留原连接，按发起请求的组件 ID 更新。主动停止会断开当前请求并记录部分回复，已停止轮次不进入规格。异常中断保留输入，允许重试。
- 本地开发环境使用 Vite 模拟 C2，无真实推理。C3 清空和 C4 规格生成仍由本地 Mock 处理。配置代理后 C2 请求转发到后端。

C1 返回当前组件详情。除 C11 的总结草稿外，C3 至 C12 成功均返回组件详情。C8 在详情中提供本轮 `runId`，C9 用于查询执行中的进度。每次状态变更后同步组件树摘要和阶段。

| 编号 | 方法与路径 | 输入 | 作用 |
| --- | --- | --- | --- |
| C1 | GET `C` | 无 | 获取 `ComponentDetail` |
| C2 | POST `C/messages` | `{ action, pageName, component, text, initial?, initialStopped?, history }` | SSE 模型回答，结束事件可返回 `canConfirm` |
| C3 | DELETE `C/messages` | 用户已二次确认 | 清空当前对话，草稿阶段重置未确认答案 |
| C4 | POST `C/spec` | 当前组件已有完整问答且允许确认 | 生成规格并进入 `spec` |
| C5 | PUT `C/spec` | `{ markdown }`，非空 | 内容变化后回到 `spec`，旧预览保留 |
| C6 | POST `C/tickets` | 已确认当前规格 | 生成任务，进入 `tickets` |
| C7 | POST `C/tune` | `{ text, version }` | 应用受支持的微调，未命中仅记录对话 |
| C8 | POST `C/runs` | `tickets` 或 `failed` 且依赖就绪 | 202，启动或重试开发，进入 `run` |
| C9 | GET `C/runs/{runId}` | 当前批次 | 返回详情，进入 `preview` 或 `failed` 后停止查询 |
| C10 | POST `C/review` | `{ decision: "accept" 或 "return", version, feedback? }` | 验收或退回，退回后进入 `tickets` |
| C11 | POST `C/knowledge/summary` | 有可总结内容 | 返回 `{ draftMarkdown }`，不直接写入知识 |
| C12 | PUT `C/knowledge` | `{ markdown }`，非空 | 保存用户审阅后的知识，不改变版本 |

```ts
interface ComponentDetail extends ComponentSummary {
  taskId: string
  stage: Stage
  messages: { role: 'user' | 'agent'; text: string }[]
  suggestions: string[]
  canConfirm: boolean
  specMd: string
  knowledgeMd: string
  tickets: { id: string; title: string; status: 'pending' | 'running' | 'done' | 'failed' }[]
  runId: string | null
  logs: string[]
  feedback: string | null
}
```

- `version = 0` 表示尚无可用预览。每个依赖的版本大于零方可开发。六项示例任务依次为联动契约、布局交互、模拟数据、异常状态、联动验证、更新预览。
- 构建成功或有效微调将版本加一，状态变为 `preview`，清空 `acceptedVersion`。失败或退回保留旧版画布。规格实质变化时清空旧任务进度和验收标记。运行中拒绝并发修改。
- C10 通过后记录当前版本。当所有组件均通过时进入 `acceptance`，此时仍可微调。任何导致验收失效的操作都退回 `development`。T9 成功后禁止所有写操作，幂等重放除外。

## 5. 画布通信

上传文件用独立的静态沙箱预览，不注册研发消息。开发预览使用 T7 或 T4 的 `previewUrl`。示例地址表示独立的 Mock 画布，部署于子路径时需返回包含部署前缀的地址，不使用用户填写的业务路由。

建议消息格式为 `{ version: 1, type, taskId, payload }`。父窗口收到就绪消息后同步当前选中项，刷新 iframe 后重新同步。

| 方向 | type | payload | 用途 |
| --- | --- | --- | --- |
| 画布 → 工作台 | `PREVIEW_READY` | `{}` | 当前任务画布可交互 |
| 工作台 → 画布 | `SELECT_COMPONENT` | `{ componentId }` | 定位组件 |
| 画布 → 工作台 | `COMPONENT_SELECTED` | `{ componentId }` | 更新选中项与控制台，避免回发循环 |
| 工作台 → 画布 | `REFRESH_PREVIEW` | `{}` | 重新读取最新预览 |
| 画布 → 工作台 | `EXIT_VIEWER` | `{}` | 退出用户视角，不改变验收记录 |
| 画布 → 工作台 | `PREVIEW_ERROR` | `{ message }` | 显示失败与重试入口 |

仅加载配置允许的来源和路径。发送时指定目标 origin，接收时核对 `event.origin`、`event.source`、版本、任务 ID 和消息结构，忽略未知组件或旧窗口事件。消息不携带 HTML、令牌或验收指令。等待就绪超时提供重载，卸载时移除监听。用户视角下，焦点在画布内时由画布转发 Esc 退出请求，工作台始终保留可操作的退出入口。

## 6. 错误、Mock 与联调

错误正文统一为 `{ error: { code, message, field?, retryable } }`，异步失败沿用相同的 error 结构。例子如下。

```json
{ "error": { "code": "ROUTE_CONFLICT", "message": "该路由已存在", "field": "routePath", "retryable": false } }
```

| HTTP 状态 | 示例错误码 | 工作台处理 |
| --- | --- | --- |
| 400 / 413 | `INVALID_FILE`、`FILE_TOO_LARGE`、`INVALID_CONFIG` | 标记字段，保留其余输入 |
| 404 | `TASK_NOT_FOUND` | 提示任务不可用，返回首页 |
| 409 | `ROUTE_CONFLICT`、`MENU_CHANGED`、`VERSION_CONFLICT`、`TASK_LOCKED` | 按冲突类型刷新菜单或任务，让用户重新核对 |
| 422 | `DEPENDENCY_PENDING`、`INVALID_STAGE` | 展示未满足条件和允许操作 |
| 503 / 网络中断 | `SERVICE_UNAVAILABLE` | 保留界面，提供重试，避免重复创建 |

Mock 使用相同字段、状态和错误模型。为正常、空菜单、重复路由、分析失败、空树、过期响应、预览超时、构建失败与版本冲突准备可切换场景。仅保存允许恢复的非敏感数据，建议键为 `auto-dev-ops:{projectId}:tasks:v1`，按任务 ID 分隔，校验损坏时回退。刷新后基于已有分析或开发批次继续查询，不重放写入。

**真实接入前待确认**：项目身份与鉴权、路由冲突规则、文件保存期限和重新预览方式、分析与开发进度传输方式、可嵌入地址与消息协议。以上事项不阻塞一期 Mock。
