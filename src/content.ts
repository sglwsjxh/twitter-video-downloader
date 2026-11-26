// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import { findMediaTargetAt, findStatus } from './lib/dom';
import { indexMedia, normalizePoster } from './lib/extract';
import { toOriginalImage, pickBestMp4, extFromUrl, buildFilename } from './lib/url';
import { showMenu, type MenuItem } from './lib/menu';
import type { BgRequest, BgResponse, MediaBroadcast, MediaMap, MediaTarget, StatusRef } from './types';

// poster 归一化 key -> 媒体缓存
const cache: MediaMap = {};

// 接收 page 层广播
window.addEventListener('message', (e: MessageEvent) => {
  if (e.source !== window) return;
  const data = e.data as MediaBroadcast;
  if (data?.source !== 'xmd' || data.kind !== 'media') return;
  indexMedia(data.items, cache);
});

// 从 src 提取 media id
function mediaIdFromSrc(src: string): string | null {
  const m = /pbs\.twimg\.com\/(?:media|amplify_video_thumb|ext_tw_video_thumb)\/([^/?#]+)/.exec(src);
  return m?.[1] ?? null;
}

// 请求 background 下载
async function sendDownload(url: string, filename: string, x: number, y: number): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: 'download', url, filename } satisfies BgRequest);
  } catch {
    failMenu(x, y, '下载失败，刷新页面重试');
  }
}

// 解析顺序：缓存 -> syndication 兜底 -> null
async function resolveVideoUrl(poster: string, status: StatusRef | null): Promise<string | null> {
  const best = cache[normalizePoster(poster)] && pickBestMp4(cache[normalizePoster(poster)].variants);
  if (best) return best.url;
  if (status) {
    try {
      const res = (await chrome.runtime.sendMessage({ type: 'resolveVideo', tweetId: status.id } satisfies BgRequest)) as BgResponse | undefined;
      if (res?.ok && res.url) return res.url;
    } catch {
      // ignore
    }
  }
  return null;
}

// 写文本到剪贴板
async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // ignore
  }
}

// ClipboardItem 只收 PNG，需 canvas 转码
async function toPngBlob(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0);
  bmp.close();
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob returned null'))), 'image/png');
  });
}

// 原图转 PNG 写入剪贴板
async function copyImage(url: string, x: number, y: number): Promise<void> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`http ${res.status}`);
    const png = await toPngBlob(await res.blob());
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
  } catch {
    failMenu(x, y, '复制图片失败');
  }
}

// 单条禁用提示菜单
function failMenu(x: number, y: number, label: string): void {
  showMenu(x, y, [{ label, disabled: true, onClick: () => {} }]);
}

// 按媒体类型渲染菜单项
function openMenu(x: number, y: number, mt: MediaTarget, el: HTMLElement): void {
  const status = findStatus(el);

  if (mt.kind === 'photo') {
    const url = toOriginalImage(mt.src);
    const filename = buildFilename(status?.user ?? null, status?.id ?? null, mediaIdFromSrc(mt.src), extFromUrl(url));
    showMenu(x, y, [
      { label: '下载图片', onClick: () => void sendDownload(url, filename, x, y) },
      { label: '复制图片', onClick: () => void copyImage(url, x, y) },
      { label: '复制图片链接', onClick: () => void copyText(url) },
    ]);
    return;
  }

  const { poster } = mt;
  const cached = cache[normalizePoster(poster)];
  const resolvable = !!(cached && pickBestMp4(cached.variants)) || !!status;
  if (!resolvable) {
    failMenu(x, y, '未捕获到视频来源');
    return;
  }
  const items: MenuItem[] = [
    {
      label: '下载视频',
      onClick: () => {
        void resolveVideoUrl(poster, status).then((url) => {
          if (!url) {
            failMenu(x, y, '视频解析失败');
            return;
          }
          const filename = buildFilename(status?.user ?? null, status?.id ?? null, mediaIdFromSrc(poster), extFromUrl(url));
          void sendDownload(url, filename, x, y);
        });
      },
    },
    {
      label: '复制视频链接',
      onClick: () => {
        void resolveVideoUrl(poster, status).then((url) => {
          if (url) void copyText(url);
        });
      },
    },
  ];
  showMenu(x, y, items);
}

// capture 先于 X 的 React；非媒体不接管
window.addEventListener(
  'contextmenu',
  (e: MouseEvent) => {
    const mt = findMediaTargetAt(e.clientX, e.clientY, document);
    if (!mt) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    openMenu(e.clientX, e.clientY, mt, e.target as HTMLElement);
  },
  true,
);
