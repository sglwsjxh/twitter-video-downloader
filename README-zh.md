<h1 align="center">x-media-downloader</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2ea44f" alt="MIT License" /></a>
</p>

Manifest V3 浏览器扩展，给 X（x.com / twitter.com）的图片与视频右键菜单加上直接下载。X 自己的右键只有"复制照片链接"，本扩展在媒体上接管右键事件，走浏览器下载管理器保存原图或最高画质 MP4。无 popup、无服务器，除 X 自身公开媒体端点外不依赖任何第三方服务

## 快速开始

```bash
npm install
npm run build
```

打开 `chrome://extensions`，开启开发者模式，点"加载已解压的扩展程序"选择 `dist/` 目录。浏览 x.com，在任意推文图片或视频上右键：

- 图片 → "下载图片" 保存 `name=orig` 原图，"复制图片" 将图片以 PNG 写入剪贴板，"复制图片链接" 复制直链
- 视频 → "下载视频" 保存最高码率 MP4（通常 1280x720），"复制视频链接" 复制 MP4 直链

文件落到浏览器下载目录，命名格式 `x_<用户名>_<推文ID>.<扩展名>`

## 工作原理

三层结构，全部在 `manifest.json` 声明：

- `src/page.ts`（MAIN world，document_start）— 包装 `window.fetch`，解析 GraphQL 与 DM 接口响应，递归收集所有带 `media_url_https` 与 `video_info.variants` 的节点，通过 `window.postMessage` 广播给 content 层；`DOMContentLoaded` 时补扫 `window.__INITIAL_STATE__` 覆盖首屏数据
- `src/content.ts`（ISOLATED world，document_start）— 在 capture 阶段监听 `contextmenu`，先于 X 的 React 处理器。命中媒体时取消 X 的菜单，用 shadow DOM 渲染自绘菜单；非媒体右键完全不受影响
- `src/background.ts`（service worker）— 调用 `chrome.downloads.download`；页面内缓存查不中时，通过 X 公开的 `cdn.syndication.twimg.com/tweet-result` 端点解析视频地址

媒体判定基于元素与 URL 路径而非容器：X 对未登录访客不渲染 `data-testid="videoPlayer"` 或 `article[data-testid="tweet"]`，所以判定只认 `<video>` 元素、`<img>` 的 `src` 路径（`pbs.twimg.com/media/` 是图片，`*_video_thumb/` 是视频封面按视频处理），以及最近的 `/user/status/id` 链接。真实 X 在视频上盖全屏 button 遮罩、给推文 img 设 `pointer-events: none`，因此用 `elementsFromPoint` 层叠扫描加子树坐标捞回的双轮策略定位媒体

## 测试

```bash
npm test          # vitest 单测 55 用例，覆盖四个 lib 模块
npm run test:e2e  # Playwright 端到端：fixture 右键链路，经 chrome.downloads.search 断言真实落盘
```

E2E 把 `dist/` 载入 Playwright Chromium，用请求拦截把 `test/fixture/*.html` 挂到 `https://x.com/*` 下保证 content script 注入，断言真实字节落盘：140KB 原图与 3.8MB 1280x720 MP4（走 syndication 兜底路径）。`test/t43.mjs` 在未登录真实 X 页面复测同一链路

## 运行要求

- Chrome / Edge 111+（静态 content script 的 `world: "MAIN"` 需要），Chromium 137+ 同样可用，扩展为解压加载不受侧载策略影响
- 权限：仅 `downloads` 与 `cdn.syndication.twimg.com` 的 host 访问

## 已知限制

- 仅提供 HLS 无 MP4 variant 的视频会提示无法解析，扩展不做 `.m3u8` 分片合并
- 引用推文内嵌媒体在最近的 status 链接无法归属时可能失败；媒体曾出现在 API 响应里时 poster 缓存路径仍可用
- 私信视频完全依赖 fetch hook 缓存，DM 响应结构变化会导致这类下载失效
- X 前端改版可能改变选择器；判定层刻意做成路径优先、容器可选，以延缓失效

## 目录结构

```
src/
  page.ts  content.ts  background.ts  types.ts
  lib/
    extract.ts   # 递归媒体收集 + poster 归一化
    dom.ts       # 右键目标媒体识别与推文归属
    url.ts       # 原图转换、最高码率选择、安全文件名
    menu.ts      # shadow DOM 浮动菜单
test/
  *.test.ts      # vitest 单测
  e2e.mjs        # Playwright 端到端
  t43.mjs        # 真实 X 页面验证
  fixture/       # 仿 X DOM 夹具
manifest.json  build.mjs  tsconfig.json
```

## 许可证

[MIT](LICENSE)
