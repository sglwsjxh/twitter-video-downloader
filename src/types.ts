// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
// page.js 与 content.js 共享的媒体信息结构
export interface MediaVariant {
  content_type: string; // 'video/mp4' | 'application/x-mpegURL'
  bitrate?: number; // m3u8 无此字段
  url: string;
}

export interface MediaInfo {
  id: string; // GraphQL media 的 id_str
  poster: string; // media_url_https；photo 时即图片本身，video 时为封面
  type: 'photo' | 'video' | 'animated_gif';
  variants: MediaVariant[]; // photo 时为空数组
}

// key = 归一化后的 poster（去 query 与 hash）
export type MediaMap = Record<string, MediaInfo>;

// content.js 识别出的右键目标
export type MediaTarget =
  | { kind: 'photo'; src: string }
  | { kind: 'video'; poster: string };

export interface StatusRef {
  user: string;
  id: string;
}

// content.js -> background.js
export type BgRequest =
  | { type: 'download'; url: string; filename: string }
  | { type: 'resolveVideo'; tweetId: string };

export type BgResponse = { ok: true; url?: string } | { ok: false; error: string };

// page.js -> content.js 的 postMessage 载荷
export interface MediaBroadcast {
  source: 'xmd';
  kind: 'media';
  items: MediaInfo[];
}
