// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import { findMediaTargetAt, findStatus } from './lib/dom';
import { indexMedia, normalizePoster } from './lib/extract';
import { toOriginalImage, pickBestMp4, extFromUrl, buildFilename } from './lib/url';
import { showMenu, type MenuItem } from './lib/menu';
import type { BgRequest, BgResponse, MediaBroadcast, MediaMap, MediaTarget, StatusRef } from './types';

// poster 归一化 key -> GraphQL/DM 媒体信息，由 page.js 广播填充
const cache: MediaMap = {};

window.addEventListener('message', (e: MessageEvent) => {
  if (e.source !== window) return;
  const data = e.data as MediaBroadcast;
  if (data?.source !== 'xmd' || data.kind !== 'media') return;
  indexMedia(data.items, cache);
});

function mediaIdFromSrc(src: string): string | null {
  const m = /pbs\.twimg\.com\/(?:media|amplify_video_thumb|ext_tw_video_thumb)\/([^/?#]+)/.exec(src);
  return m?.[1] ?? null;
}

async function sendDownload(url: string, filename: string, x: number, y: number): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: 'download', url, filename } satisfies BgRequest);
  } catch {
    // 扩展刚重载、旧 content script 失联时给出可见反馈
    failMenu(x, y, '下载失败，刷新页面重试');
  }
}

// 解析顺序：poster 缓存 -> syndication 兜底 -> null
async function resolveVideoUrl(poster: string, status: StatusRef | null): Promise<string | null> {
  const best = cache[normalizePoster(poster)] && pickBestMp4(cache[normalizePoster(poster)].variants);
  if (best) return best.url;
  if (status) {
    try {
      const res = (await chrome.runtime.sendMessage({ type: 'resolveVideo', tweetId: status.id } satisfies BgRequest)) as BgResponse | undefined;
      if (res?.ok && res.url) return res.url;
    } catch {
      // 扩展失联时落到 null 分支，由调用方给出反馈
    }
  }
  return null;
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // 剪贴板不可用时静默
  }
}

// Chrome ClipboardItem 写入只接受 image/png，jpg/webp 需经 canvas 转码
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

function failMenu(x: number, y: number, label: string): void {
  showMenu(x, y, [{ label, disabled: true, onClick: () => {} }]);
}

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

// capture 阶段先于 X 的 React 处理器；非媒体区域完全不接管，保留页面原有右键行为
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
