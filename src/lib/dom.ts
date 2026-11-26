// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import type { MediaTarget, StatusRef } from '../types';

function classifyVideo(video: Element): MediaTarget | null {
  const poster = video.getAttribute('poster');
  return poster ? { kind: 'video', poster } : null;
}

function classifyImg(img: Element): MediaTarget | null {
  const src = (img as HTMLImageElement).src;
  if (src.includes('pbs.twimg.com/media/')) return { kind: 'photo', src };
  if (src.includes('pbs.twimg.com/amplify_video_thumb/') || src.includes('pbs.twimg.com/ext_tw_video_thumb/')) {
    return { kind: 'video', poster: src };
  }
  return null;
}

// 坐标版：X 在媒体上盖全屏 button 遮罩，事件 target 与媒体是兄弟节点，
// elementsFromPoint 返回光标下层叠的全部元素，能捞到底下的 video/img
function mediaInSubtree(root: Element, x: number, y: number): MediaTarget | null {
  for (const m of root.querySelectorAll('video, img')) {
    const r = m.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const t = m.tagName === 'VIDEO' ? classifyVideo(m) : classifyImg(m);
    if (t) return t;
  }
  return null;
}

export function findMediaTargetAt(x: number, y: number, doc: Document): MediaTarget | null {
  const stack = doc.elementsFromPoint(x, y);
  // 第一轮：层叠元素本身就是媒体（video 场景）
  for (const el of stack) {
    if (el.tagName === 'VIDEO') {
      const t = classifyVideo(el);
      if (t) return t;
    } else if (el.tagName === 'IMG') {
      const t = classifyImg(el);
      if (t) return t;
    }
  }
  // 第二轮：X 给推文 img 设 pointer-events:none，img 不在层叠列表，
  // 从包裹它的 a/div 子树里捞，且只认 boundingRect 覆盖右键坐标的那个
  for (const el of stack) {
    const t = mediaInSubtree(el, x, y);
    if (t) return t;
  }
  return null;
}

export function findMediaTarget(target: EventTarget | null): MediaTarget | null {
  // 不依赖全局 Element，跨 realm 的元素（jsdom、iframe）也能识别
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
