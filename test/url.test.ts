// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import { describe, it, expect } from 'vitest';
import { toOriginalImage, pickBestMp4, extFromUrl, buildFilename } from '../src/lib/url';
import type { MediaVariant } from '../src/types';

describe('toOriginalImage', () => {
  it('把 small/medium/900x900 转成 orig 且保留 format', () => {
    for (const name of ['small', 'medium', '900x900']) {
      const src = `https://pbs.twimg.com/media/ABC123?format=jpg&name=${name}`;
      expect(toOriginalImage(src)).toBe('https://pbs.twimg.com/media/ABC123?format=jpg&name=orig');
    }
  });

  it('无 query 的 URL 原样返回', () => {
    const src = 'https://pbs.twimg.com/media/ABC123.jpg';
    expect(toOriginalImage(src)).toBe(src);
  });

  it('非 http URL 原样返回', () => {
    const src = 'data:image/png;base64,abc';
    expect(toOriginalImage(src)).toBe(src);
  });
});

describe('pickBestMp4', () => {
  const variants: MediaVariant[] = [
    { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/amplify_video/943561926340218880/pl/x59Uiv_rr3j4Uko0.m3u8' },
    { bitrate: 256000, content_type: 'video/mp4', url: 'https://video.twimg.com/amplify_video/943561926340218880/vid/320x180/Ba5efLU6DjP9_j0N.mp4' },
    { bitrate: 2512000, content_type: 'video/mp4', url: 'https://video.twimg.com/amplify_video/943561926340218880/vid/1280x720/2RNJO2a6D60ZDTTi.mp4' },
  ];

  it('混 m3u8 时选中最高码率 mp4', () => {
    expect(pickBestMp4(variants)?.url).toContain('1280x720');
  });

  it('全 m3u8 返回 null', () => {
    expect(pickBestMp4([variants[0]])).toBeNull();
  });

  it('mp4 无 bitrate 不抛异常且视为 0', () => {
    const noBitrate: MediaVariant[] = [
      { content_type: 'video/mp4', url: 'https://x/a.mp4' },
      { bitrate: 1000, content_type: 'video/mp4', url: 'https://x/b.mp4' },
    ];
    expect(() => pickBestMp4(noBitrate)).not.toThrow();
    expect(pickBestMp4(noBitrate)?.url).toContain('b.mp4');
  });

  it('syndication 形状：全部无 bitrate 时按 URL 分辨率选最高', () => {
    const sy: MediaVariant[] = [
      { content_type: 'video/mp4', url: 'https://video.twimg.com/amplify_video/943561926340218880/vid/320x180/Ba5efLU6DjP9_j0N.mp4' },
      { content_type: 'video/mp4', url: 'https://video.twimg.com/amplify_video/943561926340218880/vid/640x360/sUCXvkCEDMjG-49f.mp4' },
      { content_type: 'video/mp4', url: 'https://video.twimg.com/amplify_video/943561926340218880/vid/1280x720/2RNJO2a6D60ZDTTi.mp4' },
    ];
    expect(pickBestMp4(sy)?.url).toContain('1280x720');
  });
});

describe('extFromUrl', () => {
  it('优先取 query 的 format', () => {
    expect(extFromUrl('https://pbs.twimg.com/media/ABC123?format=png&name=orig')).toBe('png');
  });

  it('无 format 时取路径扩展名', () => {
    expect(extFromUrl('https://video.twimg.com/amplify_video/1/vid/320x180/abc.mp4')).toBe('mp4');
  });

  it('无扩展名返回 bin', () => {
    expect(extFromUrl('https://pbs.twimg.com/media/ABC123')).toBe('bin');
  });
});

describe('buildFilename', () => {
  it('正常拼接', () => {
    expect(buildFilename('elonmusk', '123', '456', 'jpg')).toBe('x_elonmusk_123.jpg');
  });

  it('缺 user 退化为 mediaId', () => {
    expect(buildFilename(null, '123', '456', 'mp4')).toBe('x_456.mp4');
  });

  it('全 null 返回 x_media', () => {
    expect(buildFilename(null, null, null, 'jpg')).toBe('x_media.jpg');
  });

  it('非法字符被清洗且结果不含路径分隔符', () => {
    const outputs = [
      buildFilename('..', '/', '..', '../..\\jpg'),
      buildFilename('用户', '中/文', '测', '试.j/pg'),
      buildFilename('a/../b', '1\\2', '3', 'jpg'),
    ];
    for (const fn of outputs) {
      expect(fn).not.toMatch(/[/\\]/);
      expect(fn.length).toBeGreaterThan(0);
    }
  });

  it('边界固定值', () => {
    expect(buildFilename('a', '1', '2', 'jpg')).toBe('x_a_1.jpg');
  });

  it('扩展名截断到 10', () => {
    expect(buildFilename('a', '1', '2', 'x'.repeat(20))).toBe('x_a_1.' + 'x'.repeat(10));
  });
});