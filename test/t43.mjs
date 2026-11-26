// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import { chromium } from 'playwright';
import { existsSync, rmSync, mkdirSync } from 'node:fs';

const CHROME = 'C:/Users/mark3/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe';
const EXT = new URL('../dist', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const PROFILE = 'C:/Users/mark3/AppData/Local/Temp/opencode/xmd-t43-profile';
const SHOTS = new URL('../test-results/shots', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');

rmSync(PROFILE, { recursive: true, force: true });
mkdirSync(SHOTS, { recursive: true });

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
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://x.com' });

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
    } catch {}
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

// 真实视频推文：验证 fetch hook 缓存命中路径（fixture 只测了 syndication 兜底）
{
  const page = await context.newPage();
  await page.goto('https://x.com/Eminem/status/943590594491772928', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForSelector('video', { timeout: 30000 });
  await page.waitForTimeout(6000);
  const box = await page.locator('video').first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/real-video-menu.png` });
  const items = await menuItems(page);
  check('真实视频页右键弹菜单', items.length > 0, items.join(' | '));
  if (items.includes('下载视频')) {
    const before = await downloadSnapshot();
    await page.getByRole('menuitem', { name: '下载视频' }).click();
    const dl = await waitForNewDownload(before);
    check('真实页视频下载落盘', !!dl && dl.state === 'complete' && existsSync(dl.filename) && dl.totalBytes > 1_000_000,
      dl && JSON.stringify({ state: dl.state, bytes: dl.totalBytes, file: dl.filename }));
  } else {
    check('真实页视频下载落盘', false, `菜单项异常: ${items.join(' | ')}`);
  }
  await page.close();
}

// 真实图片推文：验证 media/ 路径 photo 分支
{
  const page = await context.newPage();
  await page.goto('https://x.com/ATLHawks/status/1888061852606742755', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForSelector('img[src*="pbs.twimg.com/media/"]', { timeout: 30000 });
  await page.waitForTimeout(3000);
  const box = await page.locator('img[src*="pbs.twimg.com/media/"]').first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/real-photo-menu.png` });
  const items = await menuItems(page);
  check('真实图片页右键弹菜单', items.includes('下载图片'), items.join(' | '));
  check('真实图片菜单含复制图片', items.includes('复制图片'), items.join(' | '));
  if (items.includes('下载图片')) {
    const before = await downloadSnapshot();
    await page.getByRole('menuitem', { name: '下载图片' }).click();
    const dl = await waitForNewDownload(before);
    check('真实页图片下载落盘', !!dl && dl.state === 'complete' && existsSync(dl.filename) && dl.totalBytes > 100_000,
      dl && JSON.stringify({ state: dl.state, bytes: dl.totalBytes, file: dl.filename }));
  } else {
    check('真实页图片下载落盘', false, `菜单项异常: ${items.join(' | ')}`);
  }

  // 真实页复制图片到剪贴板（独立页面，避免首次交互后登录遮罩把主内容 inert）
  {
    const p2 = await context.newPage();
    await p2.goto('https://x.com/ATLHawks/status/1888061852606742755', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await p2.waitForSelector('img[src*="pbs.twimg.com/media/"]', { timeout: 30000 });
    await p2.waitForTimeout(3000);
    const b2 = await p2.locator('img[src*="pbs.twimg.com/media/"]').first().boundingBox();
    await p2.mouse.click(b2.x + b2.width / 2, b2.y + b2.height / 2, { button: 'right' });
    await p2.waitForTimeout(800);
    const copyItem = p2.getByRole('menuitem', { name: '复制图片', exact: true });
    if (await copyItem.isVisible().catch(() => false)) {
      await copyItem.click();
      await p2.waitForTimeout(2000);
      const clip = await p2.evaluate(async () => {
        for (const item of await navigator.clipboard.read()) {
          if (item.types.includes('image/png')) {
            const blob = await item.getType('image/png');
            const bmp = await createImageBitmap(blob);
            return { bytes: blob.size, w: bmp.width, h: bmp.height };
          }
        }
        return null;
      });
      check('真实页复制图片写入剪贴板 PNG', !!clip && clip.bytes > 10_000 && clip.w > 0 && clip.h > 0, JSON.stringify(clip));
    } else {
      check('真实页复制图片写入剪贴板 PNG', false, '复制图片菜单项不可见');
    }
    await p2.close();
  }
  await page.close();
}

await context.close();
console.log(failed === 0 ? '\nT4.3 ALL PASS' : `\nT4.3 FAILED: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
