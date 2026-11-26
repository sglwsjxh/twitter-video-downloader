// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import { describe, it, expect } from 'vitest';
import { collectMedia, indexMedia, normalizePoster } from '../src/lib/extract';
import type { MediaMap } from '../src/types';

const VIDEO_NODE = {
  id_str: '943561926340218880',
  media_url_https: 'https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J.jpg',
  type: 'video',
  video_info: {
    variants: [
      { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/.../x59Uiv.m3u8' },
      { bitrate: 256000, content_type: 'video/mp4', url: 'https://video.twimg.com/.../320x180/a.mp4' },
      { bitrate: 832000, content_type: 'video/mp4', url: 'https://video.twimg.com/.../640x360/b.mp4' },
      { bitrate: 2512000, content_type: 'video/mp4', url: 'https://video.twimg.com/.../1280x720/c.mp4' },
    ],
  },
};

describe('normalizePoster', () => {
  it('去掉 query 与 hash', () => {
    expect(normalizePoster('https://pbs.twimg.com/media/ABC?format=jpg&name=small#frag')).toBe(
      'https://pbs.twimg.com/media/ABC',
    );
  });

  it('无 query 时原样返回', () => {
    expect(normalizePoster('https://pbs.twimg.com/media/ABC')).toBe('https://pbs.twimg.com/media/ABC');
  });

  it('去 query 同时去尾部扩展名', () => {
    expect(normalizePoster('https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J?format=jpg&name=medium')).toBe(
      'https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J',
    );
    expect(normalizePoster('https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J.jpg')).toBe(
      'https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J',
    );
  });

  it('带 hash 只去 hash', () => {
    expect(normalizePoster('https://pbs.twimg.com/media/ABC#frag')).toBe('https://pbs.twimg.com/media/ABC');
  });
});

describe('collectMedia', () => {
  it('提取视频节点并保留全部 variants', () => {
    const items = collectMedia({ legacy: { extended_entities: { media: [VIDEO_NODE] } } });
    expect(items).toHaveLength(1);
    const item = items[0];
    expect(item.id).toBe('943561926340218880');
    expect(item.type).toBe('video');
    expect(item.poster).toBe(
      'https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J.jpg',
    );
    expect(item.variants).toHaveLength(4);
    expect(item.variants[0].content_type).toBe('application/x-mpegURL');
    expect(item.variants[0].bitrate).toBeUndefined();
    expect(item.variants[1]).toMatchObject({ bitrate: 256000, content_type: 'video/mp4' });
    expect(item.variants[3]).toMatchObject({ bitrate: 2512000 });
  });

  it('提取深层嵌套的 photo 节点', () => {
    const items = collectMedia({
      a: { b: { c: { d: { media: [{ id_str: '1', media_url_https: 'https://pbs.twimg.com/media/ABC?format=jpg&name=small', type: 'photo' }] } } } },
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: '1', type: 'photo', poster: 'https://pbs.twimg.com/media/ABC?format=jpg&name=small' });
    expect(items[0].variants).toEqual([]);
  });

  it('同一 media_url_https 去重且后到覆盖先到', () => {
    const items = collectMedia({
      media: [
        { id_str: '1', media_url_https: 'https://pbs.twimg.com/media/ABC?format=jpg&name=small', type: 'photo' },
        { id_str: '2', media_url_https: 'https://pbs.twimg.com/media/ABC', type: 'photo' },
      ],
    });
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('2');
  });

  it('跳过非白名单 type', () => {
    const items = collectMedia({ media: [{ id_str: '1', media_url_https: 'https://pbs.twimg.com/media/ABC', type: 'gif' }] });
    expect(items).toHaveLength(0);
  });

  it('循环引用不抛异常不死循环', () => {
    const node: Record<string, unknown> = {
      id_str: '1',
      media_url_https: 'https://pbs.twimg.com/media/ABC',
      type: 'photo',
    };
    node.self = node;
    const items = collectMedia({ a: node, b: { back: node } });
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('1');
  });

  it('畸形输入安全返回空数组', () => {
    expect(collectMedia(null)).toEqual([]);
    expect(collectMedia('str')).toEqual([]);
    expect(collectMedia(42)).toEqual([]);
  });

  it('深度超过 12 不再下探', () => {
    let node: unknown = 'leaf';
    for (let i = 0; i < 14; i++) node = { child: node };
    const deep = { id_str: '1', media_url_https: 'https://pbs.twimg.com/media/ABC', type: 'photo', child: node };
    const items = collectMedia(deep);
    expect(items).toHaveLength(1);
  });
});

describe('indexMedia', () => {
  it('按归一化 poster 建索引', () => {
    const map: MediaMap = {};
    const items = collectMedia({ legacy: { extended_entities: { media: [VIDEO_NODE] } } });
    const ret = indexMedia(items, map);
    expect(ret).toBe(map);
    expect(map['https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J']).toBeDefined();
    expect(map['https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J'].variants).toHaveLength(4);
  });

  it('带 query 的 poster 也能按归一化 key 查到', () => {
    const map: MediaMap = {};
    indexMedia([{ id: '1', poster: 'https://pbs.twimg.com/media/ABC?format=jpg&name=small', type: 'photo', variants: [] }], map);
    expect(map['https://pbs.twimg.com/media/ABC']).toBeDefined();
  });
});