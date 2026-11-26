<h1 align="center">x-media-downloader</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="AGPL-3.0 License" /></a>
</p>

A browser extension that lets you right-click to download images and videos from X. X's own context menu on media only copies a link; this extension intercepts the right-click on tweet photos and videos and saves the original image or the highest-quality MP4 through the browser download manager. No popup, no server, no third-party service beyond X's own public media endpoints

## Quick start

```bash
npm install
npm run build
```

Open `chrome://extensions`, enable Developer mode, click Load unpacked and select the `dist/` folder. Right-click any tweet photo or video on x.com:

- photo → 下载图片 saves the `name=orig` original, 复制图片 copies the image to the clipboard as PNG, 复制图片链接 copies the direct URL
- video → 下载视频 saves the highest-bitrate MP4, usually 1280x720, 复制视频链接 copies the direct MP4 URL

Downloaded files are saved to the browser Downloads folder as `x_<user>_<tweetId>.<ext>`

## How it works

Three layers, all declared in `manifest.json`:

- `src/page.ts`, MAIN world, document_start — wraps `window.fetch`, parses GraphQL and DM API responses, recursively collects every node carrying `media_url_https` and `video_info.variants`, and broadcasts them to the content script via `window.postMessage`; re-scans `window.__INITIAL_STATE__` on `DOMContentLoaded` for first-paint data
- `src/content.ts`, ISOLATED world, document_start — listens for `contextmenu` in the capture phase, before X's React handlers; when the target is media it cancels X's menu and renders its own floating menu in a shadow DOM, non-media right-clicks are never touched
- `src/background.ts`, service worker — calls `chrome.downloads.download`, and resolves video URLs through X's public `cdn.syndication.twimg.com/tweet-result` endpoint when the in-page cache misses

Media detection is element- and URL-based rather than container-based. X does not render `data-testid="videoPlayer"` or `article[data-testid="tweet"]` for logged-out visitors, so detection keys off `<video>` elements, `<img>` `src` paths where `pbs.twimg.com/media/` is a photo and `*_video_thumb/` is a video cover treated as video, and the nearest `/user/status/id` link. X overlays a full-size button on videos and sets `pointer-events: none` on tweet images, therefore detection uses `elementsFromPoint` stack scanning with a subtree fallback filtered by click coordinates

## Tests

```bash
npm test          # vitest, 55 cases over the four lib modules
npm run test:e2e  # Playwright end-to-end: right-click fixtures, downloads asserted via chrome.downloads.search
```

The E2E suite loads the unpacked `dist/` into Playwright Chromium, serves `test/fixture/*.html` under `https://x.com/*` via request interception, and verifies real bytes on disk: a 140 KB original photo and a 3.8 MB 1280x720 MP4 resolved through the syndication fallback, plus a PNG clipboard round-trip read back at 1254x1118. `test/t43.mjs` repeats the same checks against real x.com pages without login

## Requirements

- Chrome or Edge 111+, required for `world: "MAIN"` in static content scripts; Chromium 137+ also works since the extension is loaded unpacked
- Permissions: `downloads` and host access to `cdn.syndication.twimg.com` only

## Known limitations

- Videos served as HLS without any MP4 variant are reported as unresolvable; `.m3u8` segment remuxing is not implemented
- Media inside quoted tweets may fail when the nearest status link cannot be attributed; the poster cache path still works when the media appeared in an API response
- Direct-message videos depend entirely on the fetch hook cache; a change to the DM response shape breaks those downloads
- X frontend refactors can break selectors; detection is path-based and container-optional to tolerate typical refactors

## Layout

```
src/
  page.ts  content.ts  background.ts  types.ts
  lib/
    extract.ts   # recursive media collector and poster normalization
    dom.ts       # right-click media detection and tweet attribution
    url.ts       # orig conversion, best-mp4 selection, safe filenames
    menu.ts      # shadow-DOM floating menu
test/
  *.test.ts      # vitest units
  e2e.mjs        # Playwright end-to-end
  t43.mjs        # real x.com verification
  fixture/       # X-like DOM fixtures
manifest.json  build.mjs  tsconfig.json
```

## License

[AGPL-3.0](LICENSE)
