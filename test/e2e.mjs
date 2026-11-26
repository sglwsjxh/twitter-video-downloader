// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import { chromium } from 'playwright';
import { readFileSync, existsSync, rmSync } from 'node:fs';

const CHROME = 'C:/Users/mark3/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe';
const EXT = new URL('../dist', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const PROFILE = 'C:/Users/mark3/AppData/Local/Temp/opencode/xmd-e2e-profile';

rmSync(PROFILE, { recursive: true, force: true });

const photoHtml = readFileSync('test/fixture/photo.html', 'utf8');
const videoHtml = readFileSync('test/fixture/video.html', 'utf8');

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failed++;
}

const context = await chromium.launchPersistentContext(PROFILE, {
  executablePath: CHROME,
  headless: false,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
let [sw] = context.serviceWorkers();
if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 }).catch(() => null);
check('service worker 启动', !!sw, sw?.url() ?? 'NONE');
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://x.com' });

// Playwright 会重写下载条目的 filename/name，无法断言原始请求文件名
// 在 SW 侧包一层记录 download 入参，验证扩展传参正确性
await sw.evaluate(() => {
  self.__xmdDlLog = [];
  const orig = chrome.downloads.download;
  chrome.downloads.download = (opts, cb) => {
    self.__xmdDlLog.push({ filename: opts.filename, url: opts.url });
    return orig.call(chrome.downloads, opts, cb);
  };
});

async function setupPage(url, html) {
  const page = await context.newPage();
  await page.route('https://x.com/**', (route) =>
    route.request().url().startsWith(url)
      ? route.fulfill({ body: html, contentType: 'text/html' })
      : route.continue(),
  );
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  return page;
}

// Playwright 会把下载移入 artifacts 目录并重命名 filename，断言改用新增条目 + name 字段
async function downloadSnapshot() {
  const items = await sw.evaluate(() => chrome.downloads.search({}));
  return new Set(items.map((i) => i.id));
}

async function waitForNewDownload(before) {
  for (let i = 0; i < 60; i++) {
    try {
      const items = await sw.evaluate(() => chrome.downloads.search({}));
      const hit = items.find((it) => !before.has(it.id) && (it.state === 'complete' || it.state === 'interrupted'));
      if (hit) return hit;
    } catch {
      // SW 可能因空闲被回收，下一轮重试
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}

async function menuItems(page) {
  return page.evaluate(() => {
    const h = document.getElementById('xmd-menu-host');
    return h?.shadowRoot ? [...h.shadowRoot.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent) : [];
  });
}

// 用例 1：图片右键 -> 原图下载落盘
{
  const page = await setupPage('https://x.com/fixture/photo', photoHtml);
  await page.click('img', { button: 'right' });
  const items = await menuItems(page);
  check('photo 右键弹出自绘菜单', items.length > 0, items.join(' | '));
  check('菜单三项且复制图片居中', items.join('|') === '下载图片|复制图片|复制图片链接', items.join('|'));
  const before = await downloadSnapshot();
  await page.getByRole('menuitem', { name: '下载图片' }).click();
  const dl = await waitForNewDownload(before);
  check('图片下载 state=complete', dl?.state === 'complete', JSON.stringify(dl && { state: dl.state, name: dl.name, bytes: dl.totalBytes }));
  const dlLog = await sw.evaluate(() => self.__xmdDlLog);
  check('图片请求文件名正确', dlLog.some((e) => e.filename === 'x_ATLHawks_1888061852606742755.jpg'), JSON.stringify(dlLog));
  check('图片文件真实落盘且 >100KB', !!dl && existsSync(dl.filename) && dl.totalBytes > 100_000, dl?.filename);

  // 复制图片：二次右键点复制，读回剪贴板断言 PNG 尺寸
  await page.click('img', { button: 'right' });
  await page.getByRole('menuitem', { name: '复制图片', exact: true }).click();
  await page.waitForTimeout(2000);
  const clip = await page.evaluate(async () => {
    for (const item of await navigator.clipboard.read()) {
      if (item.types.includes('image/png')) {
        const blob = await item.getType('image/png');
        const bmp = await createImageBitmap(blob);
        return { bytes: blob.size, w: bmp.width, h: bmp.height };
      }
    }
    return null;
  });
  check('复制图片写入剪贴板 PNG', !!clip && clip.bytes > 10_000 && clip.w > 0 && clip.h > 0, JSON.stringify(clip));
  await page.close();
}

// 用例 2：视频右键 -> 缓存 miss 走 syndication 兜底 -> mp4 落盘
{
  const page = await setupPage('https://x.com/fixture/video', videoHtml);
  await page.click('video', { button: 'right' });
  const items = await menuItems(page);
  check('video 右键弹出自绘菜单', items.includes('下载视频'), items.join(' | '));
  const before = await downloadSnapshot();
  await page.getByRole('menuitem', { name: '下载视频' }).click();
  const dl = await waitForNewDownload(before);
  check('视频下载 state=complete', dl?.state === 'complete', JSON.stringify(dl && { state: dl.state, name: dl.name, bytes: dl.totalBytes }));
  const dlLog = await sw.evaluate(() => self.__xmdDlLog);
  const vEntry = dlLog.find((e) => e.filename === 'x_eminem_943590594491772928.mp4');
  check('视频请求文件名正确', !!vEntry, JSON.stringify(dlLog));
  check('视频选中最高分辨率 variant', vEntry?.url?.includes('1280x720'), vEntry?.url);
  check('视频文件真实落盘且 >1MB', !!dl && existsSync(dl.filename) && dl.totalBytes > 1_000_000, dl?.filename);
  await page.close();
}

// 用例 3：非媒体区域不接管
{
  const page = await setupPage('https://x.com/fixture/photo', photoHtml);
  await page.click('[data-testid="tweetText"]', { button: 'right' });
  const items = await menuItems(page);
  check('非媒体右键不弹菜单', items.length === 0, items.join(' | '));
  await page.close();
}

await context.close();
console.log(failed === 0 ? '\nE2E ALL PASS' : `\nE2E FAILED: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
