// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import { pickBestMp4 } from './lib/url';
import type { BgRequest, BgResponse, MediaVariant } from './types';

// syndication 用 type/src，GraphQL 用 content_type/url
interface RawVariant {
  type?: string;
  content_type?: string;
  bitrate?: number;
  src?: string;
  url?: string;
}

interface SyndicationTweet {
  video?: { variants?: RawVariant[] };
}

// syndication token 算法
function tokenFor(id: string): string {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
}

// 调用浏览器下载
async function handleDownload(url: string, filename: string): Promise<BgResponse> {
  try {
    await chrome.downloads.download({ url, filename, conflictAction: 'uniquify' });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

// syndication 解析最高码率 mp4
async function resolveVideo(tweetId: string): Promise<BgResponse> {
  try {
    const endpoint = `https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&lang=en&token=${tokenFor(tweetId)}`;
    const res = await fetch(endpoint);
    if (!res.ok) return { ok: false, error: `syndication http ${res.status}` };
    const data = (await res.json()) as SyndicationTweet;
    const variants: MediaVariant[] = (data.video?.variants ?? []).map((v) => ({
      content_type: v.content_type ?? v.type ?? '',
      bitrate: v.bitrate,
      url: v.url ?? v.src ?? '',
    }));
    const best = pickBestMp4(variants);
    return best ? { ok: true, url: best.url } : { ok: false, error: 'no mp4 variant' };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

chrome.runtime.onMessage.addListener(
  (msg: BgRequest, _sender, sendResponse: (r: BgResponse) => void) => {
    if (msg.type === 'download') {
      handleDownload(msg.url, msg.filename).then(sendResponse);
      return true;
    }
    if (msg.type === 'resolveVideo') {
      resolveVideo(msg.tweetId).then(sendResponse);
      return true;
    }
    return false;
  },
);
