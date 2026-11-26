// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import { collectMedia } from './lib/extract';
import type { MediaBroadcast, MediaInfo } from './types';

// 只解析 GraphQL 与 DM 接口
const INTEREST = /\/i\/api\/(graphql|1\.1\/dm)/;

// 广播媒体信息到 content 层
function broadcast(items: MediaInfo[]): void {
  if (items.length === 0) return;
  const payload: MediaBroadcast = { source: 'xmd', kind: 'media', items };
  window.postMessage(payload, location.origin);
}

// 包装 fetch 捕获媒体响应，异常不影响页面请求
const origFetch = window.fetch;
window.fetch = function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const p = origFetch.call(this, input, init);
  try {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    if (INTEREST.test(url)) {
      p.then((res) => {
        res
          .clone()
          .json()
          .then((data: unknown) => broadcast(collectMedia(data)))
          .catch(() => {});
      }).catch(() => {});
    }
  } catch {
    // ignore
  }
  return p;
};

// 首屏数据可能在 SSR state 里
document.addEventListener('DOMContentLoaded', () => {
  try {
    const state = (window as unknown as { __INITIAL_STATE__?: unknown }).__INITIAL_STATE__;
    if (state) broadcast(collectMedia(state));
  } catch {
    // ignore
  }
});
