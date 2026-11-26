// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
// 图片与视频 URL 处理工具
import type { MediaVariant } from '../types';

// 白名单只留 [A-Za-z0-9_-]，清洗后为空视为缺失
const SAFE_RE = /[^A-Za-z0-9_-]/g;

function sanitize(s: string | null | undefined): string {
  return s ? s.replace(SAFE_RE, '') : '';
}

export function toOriginalImage(src: string): string {
  if (!src.startsWith('http://') && !src.startsWith('https://')) return src;
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return src;
  }
  if (!url.search) return src;
  url.searchParams.set('name', 'orig');
  return url.toString();
}

// syndication 的 mp4 variant 无 bitrate，用 URL 路径里的 WxH 分辨率兜底比较
function qualityScore(v: MediaVariant): number {
  if (typeof v.bitrate === 'number') return v.bitrate;
  const m = /\/(\d+)x(\d+)\//.exec(v.url);
  return m ? Number(m[1]) * Number(m[2]) : 0;
}

export function pickBestMp4(variants: MediaVariant[]): MediaVariant | null {
  let best: MediaVariant | null = null;
  for (const v of variants) {
    if (v.content_type !== 'video/mp4') continue;
    if (!best || qualityScore(v) > qualityScore(best)) best = v;
  }
  return best;
}

export function extFromUrl(url: string): string {
  let pathname = url;
  const hashIdx = pathname.indexOf('#');
  if (hashIdx >= 0) pathname = pathname.slice(0, hashIdx);
  const qIdx = pathname.indexOf('?');
  if (qIdx >= 0) {
    const query = pathname.slice(qIdx + 1);
    pathname = pathname.slice(0, qIdx);
    for (const pair of query.split('&')) {
      const [key, value] = pair.split('=');
      if (key === 'format' && value) return value.toLowerCase();
    }
  }
  const last = pathname.slice(pathname.lastIndexOf('/') + 1);
  const dotIdx = last.lastIndexOf('.');
  if (dotIdx > 0 && dotIdx < last.length - 1) return last.slice(dotIdx + 1).toLowerCase();
  return 'bin';
}

export function buildFilename(
  user: string | null,
  tweetId: string | null,
  mediaId: string | null,
  ext: string,
): string {
  const u = sanitize(user);
  const t = sanitize(tweetId);
  const m = sanitize(mediaId);
  const e = sanitize(ext).slice(0, 10);
  let base: string;
  if (u && t) base = `x_${u}_${t}`;
  else if (m) base = `x_${m}`;
  else base = 'x_media';
  return e ? `${base}.${e}` : base;
}