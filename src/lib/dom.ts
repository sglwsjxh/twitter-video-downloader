// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import type { MediaTarget, StatusRef } from '../types';

// video 元素取 poster
function classifyVideo(video: Element): MediaTarget | null {
  const poster = video.getAttribute('poster');
  return poster ? { kind: 'video', poster } : null;
}

// 按 src 路径分档，thumb 封面归 video
function classifyImg(img: Element): MediaTarget | null {
  const src = (img as HTMLImageElement).src;
  if (src.includes('pbs.twimg.com/media/')) return { kind: 'photo', src };
  if (src.includes('pbs.twimg.com/amplify_video_thumb/') || src.includes('pbs.twimg.com/ext_tw_video_thumb/')) {
    return { kind: 'video', poster: src };
  }
  return null;
}

// 子树内按坐标过滤媒体
function mediaInSubtree(root: Element, x: number, y: number): MediaTarget | null {
  for (const m of root.querySelectorAll('video, img')) {
    const r = m.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const t = m.tagName === 'VIDEO' ? classifyVideo(m) : classifyImg(m);
    if (t) return t;
  }
  return null;
}

// 按右键坐标定位媒体：X 给 img 设 pointer-events:none、video 上有遮罩 button，
// 故先层叠扫描，再从容器子树按坐标回退查找
export function findMediaTargetAt(x: number, y: number, doc: Document): MediaTarget | null {
  const stack = doc.elementsFromPoint(x, y);
  for (const el of stack) {
    if (el.tagName === 'VIDEO') {
      const t = classifyVideo(el);
      if (t) return t;
    } else if (el.tagName === 'IMG') {
      const t = classifyImg(el);
      if (t) return t;
    }
  }
  for (const el of stack) {
    const t = mediaInSubtree(el, x, y);
    if (t) return t;
  }
  return null;
}

// 按事件目标定位媒体
export function findMediaTarget(target: EventTarget | null): MediaTarget | null {
  const el = target && typeof (target as Element).closest === 'function' ? (target as Element) : null;
  if (!el) return null;

  const video = el.closest('video') ?? el.querySelector('video') ?? el.closest('[data-testid="videoPlayer"]')?.querySelector('video');
  if (video) return classifyVideo(video);

  const img = el.tagName === 'IMG'
    ? el
    : el.closest('img') ?? el.querySelector('img') ?? el.closest('[data-testid="tweetPhoto"]')?.querySelector('img');
  if (img) return classifyImg(img);
  return null;
}

const STATUS_HREF_RE = /^\/([^/]+)\/status\/(\d+)/;

// 向上找最近的 status 链接
export function findStatus(el: Element | null): StatusRef | null {
  const body = el?.ownerDocument.body ?? null;
  for (let cur = el; cur && cur !== body; cur = cur.parentElement) {
    const a = cur.querySelector('a[href*="/status/"]');
    if (!a) continue;
    const href = a.getAttribute('href');
    if (!href) continue;
    const m = STATUS_HREF_RE.exec(href);
    if (m) return { user: m[1], id: m[2] };
  }
  return null;
}
