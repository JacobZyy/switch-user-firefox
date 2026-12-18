# Switch User

面向内部 QA 的跨浏览器快速登录插件。它在当前 `zhuanzhuan.com` 页面读取实时登录状态，并通过同一套 WXT + Solid 代码生成 Chrome 与 Firefox 扩展。

## 功能

- 按 UID 或 nickname 添加测试账号，UID 支持逗号、中文逗号和换行批量输入。
- 在 `zhuanzhuan.com` 页面点击账号即可实时获取新凭据并切换，普通账号保留 2 天，常驻账号保留 7 天。
- 支持清除登录、恢复切换前的外部账号、复制 UID、删除、导入和导出。
- 「页面 Cookie T 值」实时显示网页的 `t` 和 `zz_t`。展开后可手输编号或查字典。输入框会优先填入上次保存的建议值，只有显示「正在保持 <值>」时，插件才会持续补写。
  - 「应用一次」只写入一次，之后网页可自行修改这两个 Cookie。
  - 「应用并保持」写入后，网页改写或删除任一字段时，插件会自动补回。更换目标值前先点「停止保持」。
  - 如果保持来自其他子域，面板会显示来源。在当前页点「停止保持」也会停止来源页及其他共享页面的这项保持。停止不会清除现有 Cookie，后续 T 值由网页决定。
  - 在转转页面展开面板即可点「刷新当前页」，无需先应用 T 值。
- 托管账号与导出文件不保存 PPU；恢复外部账号所需的会话只保留至原 cookie 过期或手动清除。
- 插件图标与 `Command+Shift+U`（macOS）/ `Alt+Shift+U` 打开同一个弹窗。

当前版本按内部安装包交付。Firefox 2.0.0 已通过 AMO 非公开签名；签名 XPI 由 AMO 单独交付，仓库不保存签名或发布凭据。辅助用户信息接口仍是 HTTP。

## 开发与校验

```sh
vp install
vp run check:core
vp run compile
vp run dev:chrome
vp run dev:firefox
vp run build:chrome
vp run build:firefox
vp run zip:chrome
vp run zip:firefox
```

Vite+ 负责脚本执行和本地 Vite 工具链，WXT 负责编译 WebExtension。构建目录分别是 `.output/chrome-mv3` 与 `.output/firefox-mv2`，压缩包由两个 `zip:*` 命令生成。

## 本地安装

- Chrome：打开 `chrome://extensions`，启用开发者模式，选择“加载已解压的扩展程序”，指向 `.output/chrome-mv3`。
- Firefox：打开 `about:debugging#/runtime/this-firefox`，选择“临时载入附加组件”，打开 `.output/firefox-mv2/manifest.json`。

在任意页面点击插件图标，都可以浏览和搜索账号、复制 UID 或昵称、删除账号，以及展开「页面 Cookie T 值」查字典。点击「添加账号」可单个或批量添加账号，在「更多操作」中可导入、导出账号。

切换登录、清除登录、恢复原账号，以及应用或持续保持 T 值、刷新当前页，都需要从 `zhuanzhuan.com` 页面打开插件。在其他页面点击这些操作时，插件会提示切换页面，不会读写登录或 T 值 Cookie。
