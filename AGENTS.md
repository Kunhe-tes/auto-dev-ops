# AGENTS.md · 前端开发规范

本仓库使用 React 18、TypeScript strict、Vite、React Router 和 Less。开发以现有项目配置、已确认的需求和接口契约为准。

## 项目结构与依赖

```text
.
├── index.html          唯一 HTML 入口，提供 #root 容器并加载 main.tsx
├── public/             直接提供给浏览器的静态文件，按需创建
│   └── env_control.js  公开运行时配置
├── src/
│   ├── main.tsx        挂载 React 应用并导入全局样式
│   ├── App.tsx         装配路由，处理页面加载和未知路径
│   ├── routes.tsx      登记独立 URL 页面并配置按需加载
│   └── pages/
│       └── <PageName>/
│           ├── index.tsx                  页面装配、查询与跨区块状态
│           ├── index.less                 整页布局、区块间距与滚动边界
│           ├── components/
│           │   ├── <Section>/
│           │   │   ├── index.tsx          业务区块入口
│           │   │   ├── index.less         区块内部样式
│           │   │   └── components/
│           │   │       └── <ChildComponent>/
│           │   │           ├── index.tsx  区块专用子组件
│           │   │           └── index.less
│           │   └── common/
│           │       ├── <CommonComponent>/
│           │       │   ├── index.tsx      页内复用组件
│           │       │   └── index.less
│           │       └── styles/            页内多个区块共用的基础样式
│           ├── data/                      页面专用的数据获取与转换
│           └── other/                     页面专用辅助代码与元数据，按需创建
│               ├── types.ts               本页多个区块共用的展示和交互类型
│               ├── state/                 需要单独维护的页面共享状态逻辑
│               ├── utils/                 本页共用的格式化等纯函数
│               └── metadata/
│                   └── components.registry.json  页面组件登记配置
└── docs/
    └── frontend/       依赖、页面开发、接口和部署的详细规范
```

- 页面代码按「页面入口 → 业务区块 → 子组件」组织。入口 `src/pages/<PageName>/index.tsx` 直接装配各区块并管理跨区块状态，同目录的 `index.less` 管理整页布局和滚动边界。
- 业务区块放在页面的 `components/`，独立子组件放在所属区块的 `components/`。页内共用组件和基础样式归入 `components/common/`，页面专用数据逻辑归入 `data/`。页面组件登记配置放在 `other/metadata/components.registry.json`。目录按实际需要创建。 [页面目录结构与文件职责](docs/frontend/pages-and-components.md#目录路由与样式)
- 使用 Node.js 22.9.0 或以上、npm 9.8.0 或以上，通过 `npm ci` 安装。`react` 和 `react-dom` 均声明为 `^18`，实际锁定版本须一致。
- 优先复用现有依赖，变更依赖时同步更新 `package-lock.json`。选用或升级依赖前核对候选版本和兼容性。 [依赖管理与可选依赖范围](docs/frontend/dependencies.md)

## 页面、组件与状态

- 新建页面前先明确核心流程。有原型时按原型核对布局和交互，无原型时先实现可运行的核心流程。 [页面与组件开发](docs/frontend/pages-and-components.md)
- 使用函数组件和声明式渲染，用户操作放在事件回调中。局部状态留在使用它的组件，共享状态放在最近的共同父层。派生值从现有数据计算。
- 在模块顶层定义组件。图表等重型模块按页面或功能按需加载，针对已定位的渲染开销再使用记忆化。 [组件编码与性能](docs/frontend/pages-and-components.md#加载与渲染性能)

## 接口、类型与配置

- 复用已有请求入口，默认使用同源路径。接口失败时展示约定的错误或空态。接入新接口、Mock 或持久化时查阅对应约定。 [接口、Mock 与持久化](docs/frontend/api-and-data.md)
- 并发发起相互独立的请求，复用同一次查询的结果，防止过期响应覆盖当前结果。
- 显式定义 Props 和业务类型，外部数据在边界校验。`public/env_control.js` 和带 `VITE_` 前缀的变量只放公开值，凭据由服务端管理。

## 样式、兼容性与交付

- 组件样式随组件维护，父层负责布局和滚动边界。遵循仓库的 Prettier 和 ESLint 配置，控制语句使用大括号。
- JS 和 CSS 的构建目标为 Chromium 108。功能变更在浏览器验证受影响的流程。调整环境、部署子路径或核对验收步骤时查阅部署细则。 [验证与部署](docs/frontend/verification-and-deployment.md)
- 提交前运行 `npm run format:check`、`npm run typecheck`、`npm run lint` 和 `npm run build`。
