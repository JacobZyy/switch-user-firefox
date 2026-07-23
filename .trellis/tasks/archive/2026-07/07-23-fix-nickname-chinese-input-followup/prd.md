# 修复 popup 中文输入并重构账号界面

## Goal

绕过 Zen/Firefox toolbar popup 的原生 IME 故障：popup 只负责账号筛选、
复制和快速切换；所有新增账号输入移到普通扩展标签页。同时用 daisyUI
与 Catppuccin Frappé 主题重做精简界面。

## Confirmed Facts

- 同一最小扩展页面在 toolbar popup 中，裸 `<input>`、样式化 `<input>`、
  transform 祖先下的 `<input>` 和 `<textarea>` 全部失败。
- popup 日志只有原始按键，始终 `isComposing=false`，没有
  `compositionstart/update/end`，字段值保持空字符串。
- 同一页面在普通扩展标签页中收到完整 composition 事件，空格提交后
  `value="测试"`。
- 移除受控 nickname、composition handler 和根节点 transform 均未改变
  popup 结果。故障发生在页面 JavaScript 收到 IME 事件之前。
- Firefox manifest 已要求 `authenticationInfo`、
  `personallyIdentifyingInfo`、`websiteContent` 三类
  `data_collection_permissions`，必须保留。

## Requirements

### Popup

- 不渲染 UID、nickname、常驻账号等新增账号表单。
- 保持 360 px 宽；只保留标题、添加入口、UID/nickname 筛选、账号列表和
  操作反馈。
- 每个账号展示头像、nickname 与 UID；缺失头像使用图标占位，缺失 nickname
  显示明确占位，不再用 `用户 <uid>` 混淆两个字段。
- nickname 与 UID 各有 icon-only 复制按钮；只有图标按钮触发复制，复制不得
  触发账号切换。
- 整个账号 item 使用原生按钮热区触发切换；复制与删除按钮作为同级独立
  按钮置于其上，不嵌套交互元素，当前账号状态清晰。
- 筛选同时匹配 UID 与 nickname，忽略首尾空白和英文大小写；无账号和
  无匹配结果使用不同空态。
- 删除使用 icon-only 按钮并保留为低频账号操作。导入、导出、清除登录、
  恢复外部登录不再占用 popup 主界面。

### Add / management tab

- popup 的“添加账号”打开当前 `popup.html` 的普通扩展标签页模式，不增加
  第二套表单或复制业务逻辑。
- 打开前捕获目标转转 tab ID；标签页初始化及每次目标相关操作都用
  `tabs.get` 重新校验该 tab 仍存在、协议为 HTTP(S)、hostname 为
  `zhuanzhuan.com` 或其子域。
- 标签页直接展示 UID 批量输入、nickname 单行输入、常驻选项和保存按钮。
- nickname 必须在字段内显示系统 IME 预编辑文本；空格选词后提交最终中文。
- 添加全部成功后直接关闭添加标签页；批量添加部分失败时保留标签页并显示
  成功/失败数量。
- 导入、导出、清除登录、恢复外部登录放入标签页低强调“更多操作”，保持
  既有能力但不干扰新增账号主任务。

### Visual and compatibility

- 精确引入 `@catppuccin/daisyui@2.1.1`，使用 `frappe` 作为唯一主题；不复制
  Catppuccin 色值、不维护自定义主题变量。
- 使用 daisyUI 组件类和语义色；仅增加 `@iconify/tailwind4` 与
  `@iconify-json/lucide` 构建期图标依赖，不增加运行时图标组件。
- 保持现有 API、账号存储、cookie 顺序、TTL、批量添加、常驻规则和凭据隔离。
- 保持 Chrome MV3、Firefox MV2、快捷键、图标、hosts、permissions 和
  Firefox 数据收集声明。
- 不覆盖用户现有 `README.md`、`package.json`、`wxt.config.ts`、
  `SOURCE_CODE_REVIEW.md` 无关改动。

## Acceptance Criteria

- [x] popup DOM 中不存在新增账号 UID/nickname/resident 表单。
- [x] popup 每行展示头像、nickname 与 UID；头像缺失时显示稳定占位。
- [x] nickname/UID 仅点击各自复制 icon 时复制准确文本，且不触发切换。
- [x] popup 查询能按 UID 或 nickname 缩小列表；清空后恢复全部账号。
- [x] 点击账号 item 背景或文字可切换；键盘 Enter/Space 可触发同一原生
      按钮，当前状态和 pending 状态清晰。
- [x] 删除使用带 `aria-label` 的 icon button；复制、删除与整行切换互不触发。
- [x] “添加账号”打开普通扩展标签页，并携带数值 target tab ID。
- [x] target tab 关闭或离开目标域后，标签页拒绝添加且不修改存储。
- [x] 标签页 nickname 原生中文预编辑与空格提交通过真实 Zen/Firefox +
      搜狗输入法验收。
- [x] 添加全部成功后标签页直接关闭；批量部分失败时标签页保留并显示数量。
- [x] UID 单个/批量、nickname 查询、常驻限制、导入/导出、清除/恢复行为保持。
- [x] 页面仅使用 Catppuccin Frappé；popup 360 px、标签页响应式且无水平滚动。
- [x] `check:core`、compile、changed-file ESLint、Chrome/Firefox build 与 zip
      全部通过。
- [x] 生成 Firefox manifest 仍包含三项
      `data_collection_permissions.required`。

## Known Platform Limit

受影响的 toolbar popup 无法接收任何系统 CJK composition 事件。因此 popup
筛选可正常使用 UID、英文 nickname 和粘贴到 DOM 的中文 nickname；不宣称
修复 popup 内直接中文组词。新增账号中文输入全部位于普通扩展标签页。

## Out of Scope

- 修改 Zen、Firefox、Gecko 或搜狗输入法。
- 在 popup 内重写拼音输入法或人工合成 composition 事件。
- API、存储 schema、cookie 数据或 manifest 数据分类变更。
