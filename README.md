# Atoms Demo

通过自然语言构建、预览和持续修改网页应用的 AI 工作台。

## 本地运行

需要 Node.js 22.13 或更高版本。

```powershell
cd web
npm ci
Copy-Item .dev.vars.example .dev.vars
# 在 .dev.vars 中填写模型配置
npm run dev
```

打开终端输出的本地地址，默认是 http://localhost:5173。

模型使用 OpenAI 兼容的 Chat Completions API。设置以下服务端变量。

```dotenv
MODEL_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
MODEL_NAME=qwen-plus
MODEL_ENABLE_THINKING=false
MODEL_API_KEY=你的密钥
```

如果服务商的地址包含 `/v1`，请将它包含在 `MODEL_BASE_URL` 中。应用会追加 `/chat/completions`。本地配置更新后重启开发服务，线上配置在托管平台单独设置。界面仅显示密钥是否存在，真实可用性通过生成请求验证。

未配置模型时，可以打开明确标注的内置待办示例，体验预览、数据保存、代码查看和导出。

## 已实现

- 新建项目、切换项目、删除项目。
- 需求分析智能体生成实现计划，代码智能体据此生成完整网页。
- 分阶段状态反馈、取消生成、错误提示与重试。
- 根据当前版本继续修改，保留每次成功结果并支持恢复版本。
- 沙箱网页预览、桌面与手机视口、运行错误反馈与 AI 修复入口。
- 查看代码，导出独立 HTML 和项目 JSON。
- 项目、对话、版本及预览应用内的 localStorage 数据在当前浏览器保存。
- 存储不可用或容量不足时显示提示，保留内存中的内容供导出。

## 实现与取舍

应用源码位于 `web/`。界面使用 Next.js App Router、React 与 TypeScript，通过 Vinext 和 Cloudflare Vite 插件构建为可托管的 Worker。服务端路由使用标准 Web Request/Response API，模型配置按请求传递，密钥不会发送到前端。

生成链路先请求模型输出需求计划，再携带计划和当前代码请求模型生成单文件 HTML，随后校验文档完整性及外部脚本、样式依赖。服务端以 NDJSON 返回实际阶段事件与最终结果。每轮生成最多调用模型两次，单轮总超时为 180 秒。取消或失败时保留之前的可用版本。

首版输出范围为 HTML、内联 CSS、原生 JavaScript。预览以无同源权限的 iframe 运行，并通过 CSP 禁止网络请求、外部脚本和表单外发。存储桥用独立消息通道及 source-window 校验，把预览 localStorage 的数据保存到所属项目。预览应用数据上限为 100 KB，工作空间总容量受浏览器 localStorage 配额约束。

持久化范围是同一域名、同一浏览器。版本恢复只切换代码，沿用该项目当前的应用数据。HTML 导出包含代码，应用已有数据可通过项目 JSON 留存。项目 JSON 导入、跨设备同步、生成应用的后端服务与多文件构建留待后续扩展。

## 检查与构建

```powershell
cd web
npm run typecheck
npm test
npm run build
```

测试直接编译实际服务端 TypeScript 模块，使用模拟模型响应验证生成、追问上下文、上游错误、输入校验与沙箱存储桥。构建后可运行 `npm start`，在 http://127.0.0.1:8787 检查本地生产版本。

## 验收流程

1. 输入“做一个可以新增、完成和删除任务的待办清单”，观察需求分析、代码生成、结果校验。
2. 在预览中新增任务并勾选，刷新页面，确认项目与任务数据恢复。
3. 追问“增加一个只显示未完成任务的筛选按钮”，验证筛选及已有功能。
4. 在版本页恢复先前版本，再基于该版本提出修改。
5. 取消一次生成，再重新发送需求，确认旧版本仍可操作。
6. 导出 HTML，在独立浏览器页面中验证功能。切换手机预览检查布局。

## 后续优先级

1. 增加浏览器自动执行的生成结果验收，并把实际错误反馈给模型修复。
2. 加入项目备份导入和 IndexedDB，支持更大的历史记录。
3. 引入服务端项目存储，再扩展多文件生成与隔离构建环境。

## 仓库

https://github.com/Sandra2004min/atoms-demo

## 在线体验与验证状态

已部署的公开地址为 https://sandra-atoms-demo.spiffyfancy9.chatgpt.site 。

已通过 TypeScript 检查、5 项核心测试和生产构建。本地浏览器已使用百炼 qwen-plus 验证真实需求生成、操作生成应用、追问新增筛选功能、任务数据保留、版本恢复、刷新恢复、取消生成和 HTML 导出。取消按钮的重复提交问题已修复并复测。

模型配置已作为服务端环境变量应用到线上，API 密钥以 Secret 保存。托管平台已确认部署成功，日志中首页和配置接口均有 200 响应。本次环境访问公开域名时遇到 Cloudflare 403 拦截，线上交互仍待从可访问环境复核。

## Vercel 部署准备

用户侧也已确认原 Sites 地址出现 Cloudflare 拦截页，当前地址尚未满足公开测试的交付要求。项目已准备原生 Next.js 部署配置，待连接 Vercel 账户后发布并验证新地址。

- 导入本仓库时将 Root Directory 设为 `web`。
- `web/vercel.json` 指定 Next.js 框架、`npm ci` 和 `npm run build:vercel`。
- 在服务端环境中设置前述模型变量，`MODEL_API_KEY` 保存为敏感值。生成路由执行时限为 180 秒。

原生 Next.js 生产构建和核心测试已通过。本地原生生产服务已成功调用 qwen-plus，按需求分析、代码生成、校验顺序返回完整 HTML。新的公开地址将在完成部署与匿名访问验证后填写。
