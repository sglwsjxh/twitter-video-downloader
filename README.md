<h1 align="center">x-media-downloader</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2ea44f" alt="MIT License" /></a>
</p>

A Manifest V3 browser extension that adds a download entry to the right-click menu on images and videos in X (x.com / twitter.com). X's own context menu only offers "Copy link"; this extension intercepts the right-click on media and downloads the original image or the highest-quality MP4 directly through the browser's download manager. No popup, no server, no third-party service beyond X's own public media endpoints.

## Quick start

```bash
npm install
npm run build
```

Then open `chrome://extensions`, enable Developer mode, click "Load unpacked" and select the `dist/` folder. Browse x.com, right-click any tweet photo or video:

- photo → "下载图片" saves the `name=orig` original, "复制图片" puts the image on the clipboard as PNG, "复制图片链接" copies its direct URL
- video → "下载视频" saves the highest-bitrate MP4 (usually 1280x720), "复制视频链接" copies the direct MP4 URL

Files land in your browser Downloads folder named `x_<user>_<tweetId>.<ext>`.

## How it works

Three layers, all defined in `manifest.json`:

- `src/page.ts` (MAIN world, document_start) — wraps `window.fetch`, parses GraphQL and DM API responses, recursively collects every node carrying `media_url_https` plus `video_info.variants`, and broadcasts them to the content script via `window.postMessage`. Also re-scans `window.__INITIAL_STATE__` on `DOMContentLoaded` for first-paint data
- `src/content.ts` (ISOLATED world, document_start) — listens for `contextmenu` in the capture phase, before X's React handlers. When the target is media it cancels X's menu and renders its own floating menu in a shadow DOM. Non-media right-clicks are never touched
- `src/background.ts` (service worker) — calls `chrome.downloads.download`, and resolves video URLs through X's public `cdn.syndication.twimg.com/tweet-result` endpoint when the in-page cache misses

Media detection is element- and URL-based, not container-based: X does not render `data-testid="videoPlayer"` or `article[data-testid="tweet"]` for logged-out visitors, so the extension keys off `<video>` elements, `<img>` `src` paths (`pbs.twimg.com/media/` for photos, `*_video_thumb/` for video covers), and the nearest `/user/status/id` link

## Tests

```bash
npm test        # vitest unit tests (50 cases over the four lib modules)
npm run test:e2e  # Playwright end-to-end: right-click fixtures, real downloads asserted via chrome.downloads.search
```

The E2E suite loads the unpacked `dist/` into Playwright's Chromium, serves `test/fixture/*.html` under `https://x.com/*` via request interception, and asserts real bytes on disk: a 140 KB original photo and a 3.8 MB 1280x720 MP4 downloaded through the syndication fallback path

## Requirements

- Chrome / Edge 111+ (for `world: "MAIN"` in static content scripts), Chromium 137+ works too since the extension is unpacked, not sideloaded
- Permissions: `downloads` plus host access to `cdn.syndication.twimg.com` only

## Known limitations

- Videos served as HLS-only without any MP4 variant are reported as unresolvable; the extension does not remux `.m3u8` segments
- Media inside quoted tweets may fail when the nearest status link cannot be attributed; the poster cache path still works when the media was seen in an API response
- Direct-message videos depend entirely on the fetch hook cache; if the DM response shape changes, those downloads miss
- X frontend refactors can break selectors; the detection layer is deliberately tolerant (path-based, container-optional) to slow that down

## Layout

```
src/
  page.ts  content.ts  background.ts  types.ts
  lib/
    extract.ts   # recursive media collector + poster normalization
    dom.ts       # right-click target and status attribution
    url.ts       # orig conversion, best-mp4 picking, safe filenames
    menu.ts      # shadow-DOM floating menu
test/
  *.test.ts      # vitest units
  e2e.mjs        # Playwright end-to-end
  t43.mjs        # real x.com verification
  fixture/       # X-like DOM fixtures
manifest.json  build.mjs  tsconfig.json
```

## License

[MIT](LICENSE)
