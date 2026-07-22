# 重构跨浏览器快速登录插件

## Goal

以 `../switchuserextension` 的实际行为为业务基线，在当前 WXT + Solid + TypeScript 工程中重构跨浏览器快速登录插件，产出 Chrome、Firefox 构建与 zip 包。登录语义必须保持；已确认的安全缺陷、竞态和跨浏览器 API 错误不得照搬。

## Confirmed Facts

- 来源扩展只有 toolbar popup，无 background/content script（`research/core-login-logic.md`）。
- 核心切换顺序是：按 UID 实时查询新凭据、保存不在托管列表中的当前会话、顺序写入 `PPU` 与 `uid` cookie、刷新最初捕获的 tab。
- 当前账号由活动 tab 的 `PPU` cookie 推导，不持久化“选中账号”。
- 普通账号保留 2 天，常驻账号保留 7 天；点击过期账号仍会实时刷新并重新登录。
- Chrome 构建默认 MV3，Firefox 构建默认 MV2；WXT 已生成对应 `action` / `browser_action`（`research/current-wxt-architecture.md`）。
- Chrome `sidePanel` 与 Firefox `sidebarAction` 不兼容；toolbar popup 是最低复杂度、两端一致的主入口（`research/interaction-options.md`）。
- 来源扩展版本为 `1.6`；当前仓没有旧 Chrome 商店身份、Firefox Gecko ID 或签名配置，不能承诺原地升级或跨扩展身份读取旧 storage。
- 辅助用户信息接口使用明文 HTTP 传输 UID；不更换接口时只能按内部安装包交付，不能宣称商店上架就绪。

## Requirements

- **R1 — 核心登录保真**
  - 仅在 `zhuanzhuan.com` apex 或真实子域活动 tab 上操作。
  - 每次切换都按 canonical UID 重新请求凭据；不得使用 storage/import 中的旧凭据登录。
  - 覆盖当前 cookie 前，只有当前 UID 不在托管列表时才保存可恢复会话。
  - 先成功写入 `PPU`，再写入 `uid`；两者成功后才刷新捕获的 tab。
  - 清除登录时移除两枚 cookie 与可恢复会话；恢复登录时写回仍未过期的两枚 cookie。
- **R2 — 功能保留**
  - 保留单个添加、UID 批量添加、nickname 查询、常驻标记、最近添加优先、当前/常驻/过期/线上环境状态。
  - 批量添加按英文逗号、中文逗号、换行切分，trim、去空、保持首次顺序去重；逐个串行处理，失败后继续，全部非驻留。
  - 保留复制 UID、删除托管账号、清除当前登录、恢复外部账号、导入、导出。
  - 导入已有 UID 时跳过，不覆盖；兼容旧文件中的 `ppu` 字段，但新 storage 与导出不得保留凭据。
  - 保留 `storage.sync` 到 `storage.local` 的一次性升级读取；继续使用 `users`、`otherUser`、`_migratedFromSync` 键。
- **R3 — 安全与确定性修正**
  - 修正宽松域名后缀判断、固定位置解析 PPU、cookie 过期时间毫秒/秒错误、未等待 cookie 写入、未指定 reload tab ID。
  - API、storage、导入 JSON、cookie 结构均在边界以 `unknown` 校验。
  - 不记录、展示、导出 PPU；不使用 `innerHTML` 渲染 API 数据。
  - 操作进行中禁用重复提交；错误对用户可见，不用 `alert`。
- **R4 — 浏览器与权限**
  - 使用 `wxt/browser` Promise API；核心逻辑不得分叉 `chrome` / `firefox`。
  - 仅申请 `storage`、`cookies`、`activeTab`，以及目标站点和两个现有 API 的精确 host permissions；不申请 `tabs`、`scripting`、`downloads`、clipboard 权限。
  - 正常浏览模式为本次兼容范围；Firefox private/container 与 Chrome incognito 不宣称支持。
- **R5 — 交互**
  - 主入口继续使用 toolbar popup；不增加 side panel/sidebar、content script、context menu 或 omnibox surface。
  - 账号行保持一次点击切换，使用原生可聚焦控件，支持 Tab、Shift+Tab、Enter、Space 和可见焦点。
  - Firefox 新安装默认将入口放在 navbar；Chrome 固定位置仍由用户控制。
  - 为 Chrome MV3 / Firefox MV2 分别生成正确的 reserved action shortcut，打开同一个 popup；快捷键冲突不得影响图标入口。
- **R6 — UI**
  - 使用 Solid、Tailwind CSS 4、daisyUI 5；采用 `frontend-design` 中的“QA identity switchboard”方向。
  - 使用 daisyUI `list` 表达账号选择，`fieldset` + `textarea` / `input` / `checkbox` 表达添加，`dropdown` 表达账号次级操作，`alert` / `toast` / `loading` 表达状态。
  - 具备 loading、empty、unsupported-domain、success、error、validation 状态；支持 reduced motion。
- **R7 — 工具链与产物**
  - 保留现有 ESLint 配置，不增加 linter、formatter、状态库、请求库或 WebExtension polyfill。
  - 使用 Node 24 可直接运行的最小 core check，不新增测试依赖。
  - 通过 Vite+ 调用现有 WXT compile/build/zip 脚本，生成 Chrome、Firefox 目录与 zip。

## Acceptance Criteria

- [ ] 三份 `research/*.md` 分别固化核心登录、交互选型、当前 WXT 边界，含精确源码证据和官方能力依据。
- [ ] 核心模块与 UI/浏览器 adapter 分离；`App.tsx` 不解析 PPU、不计算 TTL、不声明 endpoint/cookie/storage 常量。
- [ ] 最小 core check 覆盖域名判断、批量 UID 解析、PPU 字段解析、2/7 天保留、导入校验及凭据剥离。
- [ ] 单个/批量添加、切换、清除、恢复、删除、复制、导入、导出行为符合 R1–R3。
- [ ] Chrome/Firefox 生成 manifest 的版本、action key、reserved shortcut、API 权限、host permissions 与设计一致。
- [ ] UI 使用 R6 组件组合，所有主要操作可键盘完成；状态文本可读；reduced motion 生效。
- [ ] `vp run compile`、最小 core check、改动文件 ESLint 全部通过。
- [ ] `vp run build:chrome`、`vp run build:firefox` 全部通过。
- [ ] `vp run zip:chrome`、`vp run zip:firefox` 生成两个交付压缩包。
- [ ] 对 Chrome、Firefox 各执行一次最小手工 smoke；若本机浏览器/真实接口不可用，明确列出未验证项，不伪报通过。

## Out of Scope

- 修改 `../switchuserextension`。
- 新登录协议、后端接口、HTTP 辅助接口升级。
- Chrome Web Store / AMO 提交、签名、隐私申报审核。
- 旧商店身份原地升级、不同扩展 ID 间自动迁移 storage。
- Firefox private/container、Chrome incognito 支持。
- side panel/sidebar、background、content script、context menu、omnibox。
- 额外 linter、formatter、状态/请求/校验依赖。

## Decision

- 2026-07-22 用户确认按内部安装包推进：不要求商店上架、签名或旧扩展 ID 原地升级。
