// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import type { MediaInfo, MediaMap, MediaVariant } from '../types';

const MAX_DEPTH = 12;

const MEDIA_TYPES = new Set(['photo', 'video', 'animated_gif']);

export function normalizePoster(url: string): string {
  return url.split(/[?#]/)[0].replace(/\.(jpe?g|png|webp)$/i, '');
}

export function collectMedia(json: unknown): MediaInfo[] {
  const seen = new WeakSet<object>();
  const map = new Map<string, MediaInfo>();

  function walk(node: unknown, depth: number): void {
    if (depth > MAX_DEPTH || node === null || typeof node !== 'object') return;
    if (seen.has(node)) return; // 循环引用保护
    seen.add(node);
    const obj = node as Record<string, unknown>;
    const info = toMediaInfo(obj);
    if (info) map.set(normalizePoster(info.poster), info);
    for (const value of Object.values(obj)) {
      walk(value, depth + 1);
    }
  }

  walk(json, 0);
  return [...map.values()];
}

export function indexMedia(items: MediaInfo[], map: MediaMap): MediaMap {
  for (const item of items) {
    map[normalizePoster(item.poster)] = item;
  }
  return map;
}

function toMediaInfo(obj: Record<string, unknown>): MediaInfo | null {
  const poster = obj.media_url_https;
  const type = obj.type;
  if (typeof poster !== 'string' || typeof type !== 'string' || !MEDIA_TYPES.has(type)) return null;
  return {
    id: typeof obj.id_str === 'string' ? obj.id_str : '',
    poster,
    type: type as MediaInfo['type'],
    variants: extractVariants(obj.video_info),
  };
}

function extractVariants(videoInfo: unknown): MediaVariant[] {
  if (videoInfo === null || typeof videoInfo !== 'object') return [];
  const variants = (videoInfo as Record<string, unknown>).variants;
  if (!Array.isArray(variants)) return [];
  const out: MediaVariant[] = [];
  for (const v of variants) {
    if (v === null || typeof v !== 'object') continue;
    const vo = v as Record<string, unknown>;
    if (typeof vo.url !== 'string') continue;
    const variant: MediaVariant = {
      content_type: typeof vo.content_type === 'string' ? vo.content_type : '',
      url: vo.url,
    };
    if (typeof vo.bitrate === 'number') variant.bitrate = vo.bitrate;
    out.push(variant);
  }
  return out;
}