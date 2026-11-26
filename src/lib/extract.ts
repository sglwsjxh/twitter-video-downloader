// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import type { MediaInfo, MediaMap, MediaVariant } from '../types';

const MAX_DEPTH = 12;

const MEDIA_TYPES = new Set(['photo', 'video', 'animated_gif']);

// 归一化 poster 为缓存键
export function normalizePoster(url: string): string {
  return url.split(/[?#]/)[0].replace(/\.(jpe?g|png|webp)$/i, '');
}

// 递归收集媒体节点
export function collectMedia(json: unknown): MediaInfo[] {
  const seen = new WeakSet<object>();
  const map = new Map<string, MediaInfo>();

  function walk(node: unknown, depth: number): void {
    if (depth > MAX_DEPTH || node === null || typeof node !== 'object') return;
    if (seen.has(node)) return;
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

// 写入缓存 map
export function indexMedia(items: MediaInfo[], map: MediaMap): MediaMap {
  for (const item of items) {
    map[normalizePoster(item.poster)] = item;
  }
  return map;
}

// 校验并转换媒体节点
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

// 提取 variants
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
