// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
export interface MediaVariant {
  content_type: string; // 'video/mp4' | 'application/x-mpegURL'
  bitrate?: number;
  url: string;
}

export interface MediaInfo {
  id: string;
  poster: string; // photo 为图片本身，video 为封面
  type: 'photo' | 'video' | 'animated_gif';
  variants: MediaVariant[]; // photo 时为空
}

// key 为归一化 poster
export type MediaMap = Record<string, MediaInfo>;

// 右键媒体目标
export type MediaTarget =
  | { kind: 'photo'; src: string }
  | { kind: 'video'; poster: string };

export interface StatusRef {
  user: string;
  id: string;
}

// content -> background 消息
export type BgRequest =
  | { type: 'download'; url: string; filename: string }
  | { type: 'resolveVideo'; tweetId: string };

export type BgResponse = { ok: true; url?: string } | { ok: false; error: string };

// page -> content 广播
export interface MediaBroadcast {
  source: 'xmd';
  kind: 'media';
  items: MediaInfo[];
}
