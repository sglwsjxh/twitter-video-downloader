// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import type { MediaVariant } from '../types';

const SAFE_RE = /[^A-Za-z0-9_-]/g;

// 清洗非法字符
function sanitize(s: string | null | undefined): string {
  return s ? s.replace(SAFE_RE, '') : '';
}

// 缩略图 URL 转原图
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

// bitrate 缺失时按 URL 分辨率兜底
function qualityScore(v: MediaVariant): number {
  if (typeof v.bitrate === 'number') return v.bitrate;
  const m = /\/(\d+)x(\d+)\//.exec(v.url);
  return m ? Number(m[1]) * Number(m[2]) : 0;
}

// 选最高画质 mp4
export function pickBestMp4(variants: MediaVariant[]): MediaVariant | null {
  let best: MediaVariant | null = null;
  for (const v of variants) {
    if (v.content_type !== 'video/mp4') continue;
    if (!best || qualityScore(v) > qualityScore(best)) best = v;
  }
  return best;
}

// 取扩展名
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

// 生成安全文件名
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
