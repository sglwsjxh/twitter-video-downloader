// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import { describe, it, expect } from 'vitest';
import { JSDOM } from 'jsdom';
import { findMediaTarget, findMediaTargetAt, findStatus } from '../src/lib/dom';

function makeDom(html: string) {
  const dom = new JSDOM(html);
  return dom.window.document;
}

describe('findMediaTarget', () => {
  it('右键 media/ 路径 img 返回 photo 且 src 正确', () => {
    const doc = makeDom('<img src="https://pbs.twimg.com/media/ABC123?format=jpg&name=small">');
    expect(findMediaTarget(doc.querySelector('img')!)).toEqual({ kind: 'photo', src: 'https://pbs.twimg.com/media/ABC123?format=jpg&name=small' });
  });

  it('右键 amplify_video_thumb 封面 img 返回 video 且 poster 为 src', () => {
    const doc = makeDom('<img src="https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J?format=jpg&name=medium">');
    expect(findMediaTarget(doc.querySelector('img')!)).toEqual({ kind: 'video', poster: 'https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J?format=jpg&name=medium' });
  });

  it('右键 ext_tw_video_thumb 封面 img 返回 video 且 poster 为 src', () => {
    const doc = makeDom('<img src="https://pbs.twimg.com/ext_tw_video_thumb/943590744647925760/pu/img/CtWz92Duwm6LYplR?format=jpg&name=medium">');
    expect(findMediaTarget(doc.querySelector('img')!)).toEqual({ kind: 'video', poster: 'https://pbs.twimg.com/ext_tw_video_thumb/943590744647925760/pu/img/CtWz92Duwm6LYplR?format=jpg&name=medium' });
  });

  it('右键裸 video 元素返回 video 且 poster 原样', () => {
    const doc = makeDom('<video poster="https://pbs.twimg.com/ext_tw_video_thumb/999/img/cover.jpg" src="blob:https://x.com/uuid"></video>');
    expect(findMediaTarget(doc.querySelector('video')!)).toEqual({ kind: 'video', poster: 'https://pbs.twimg.com/ext_tw_video_thumb/999/img/cover.jpg' });
  });

  it('右键 video 的父级 div（closest 到 video）返回 video', () => {
    const doc = makeDom(`
      <div class="wrap">
        <video poster="https://pbs.twimg.com/amplify_video_thumb/1/img/c.jpg" src="blob:https://x.com/uuid"></video>
      </div>
    `);
    expect(findMediaTarget(doc.querySelector('.wrap')!)).toEqual({ kind: 'video', poster: 'https://pbs.twimg.com/amplify_video_thumb/1/img/c.jpg' });
  });

  it('右键 img 的父级 div（closest 到 img）也能识别', () => {
    const doc = makeDom('<div class="wrap"><img src="https://pbs.twimg.com/media/XYZ?format=jpg&name=small"></div>');
    expect(findMediaTarget(doc.querySelector('.wrap')!)).toEqual({ kind: 'photo', src: 'https://pbs.twimg.com/media/XYZ?format=jpg&name=small' });
  });

  it('右键 profile_images 头像 img 返回 null', () => {
    const doc = makeDom('<img src="https://pbs.twimg.com/profile_images/123/abc_normal.jpg">');
    expect(findMediaTarget(doc.querySelector('img')!)).toBeNull();
  });

  it('右键 profile_banners 背景 img 返回 null', () => {
    const doc = makeDom('<img src="https://pbs.twimg.com/profile_banners/123/456.jpg">');
    expect(findMediaTarget(doc.querySelector('img')!)).toBeNull();
  });

  it('右键普通文字 span 返回 null', () => {
    const doc = makeDom('<span>hello</span>');
    expect(findMediaTarget(doc.querySelector('span')!)).toBeNull();
  });
});

describe('findStatus', () => {
  it('从推文图片元素向上找到所属 status', () => {
    const doc = makeDom(`
      <article data-testid="tweet">
        <a href="/eminem/status/943590594491772928"><time datetime="2026-01-01">t</time></a>
        <div data-testid="tweetPhoto"><img src="https://pbs.twimg.com/media/ABC123?format=jpg&name=small"></div>
      </article>
    `);
    const img = doc.querySelector('img')!;
    expect(findStatus(img)).toEqual({ user: 'eminem', id: '943590594491772928' });
  });

  it('带 /photo/1 尾巴的 href 同样能提取', () => {
    const doc = makeDom(`
      <article data-testid="tweet">
        <a href="/eminem/status/943590594491772928/photo/1"><time datetime="2026-01-01">t</time></a>
      </article>
    `);
    expect(findStatus(doc.querySelector('article')!)).toEqual({ user: 'eminem', id: '943590594491772928' });
  });

  it('无 article、无 data-testid 容器的最小结构也能提取', () => {
    const doc = makeDom(`
      <div>
        <a href="/Eminem/status/943590594491772928"><time datetime="2026-01-01">t</time></a>
        <video poster="https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J?format=jpg&name=medium" src="blob:https://x.com/uuid"></video>
      </div>
    `);
    const video = doc.querySelector('video')!;
    expect(findStatus(video)).toEqual({ user: 'Eminem', id: '943590594491772928' });
    expect(findMediaTarget(video)).toEqual({ kind: 'video', poster: 'https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J?format=jpg&name=medium' });
  });

  it('外层 div 含主推文链接、内层 div 含引用链接时优先内层 id', () => {
    const doc = makeDom(`
      <div>
        <a href="/eminem/status/943590594491772928"><time datetime="2026-01-01">outer</time></a>
        <div>
          <a href="/kanye/status/111222333"><time datetime="2026-01-01">inner</time></a>
          <img src="https://pbs.twimg.com/media/INNER?format=jpg&name=small">
        </div>
      </div>
    `);
    const img = doc.querySelector('img')!;
    expect(findStatus(img)).toEqual({ user: 'kanye', id: '111222333' });
  });

  it('无 status 链接的孤立 img 返回 null', () => {
    const doc = makeDom('<div><img src="https://example.com/a.jpg"></div>');
    expect(findStatus(doc.querySelector('img')!)).toBeNull();
  });
});

describe('findMediaTargetAt', () => {
  const POSTER = 'https://pbs.twimg.com/amplify_video_thumb/943561926340218880/img/s0HDjV8X4Qhvpg3J?format=jpg&name=medium';

  type Patchable = { elementsFromPoint: (x: number, y: number) => Element[] };

  it('遮罩 button 层叠在 video 之上时返回 video（真实 X 视频页场景）', () => {
    const doc = makeDom(`
      <div>
        <video poster="${POSTER}" src="blob:https://x.com/uuid"></video>
        <button class="absolute"></button>
      </div>
    `);
    const button = doc.querySelector('button')!;
    const video = doc.querySelector('video')!;
    (doc as unknown as Patchable).elementsFromPoint = () => [button, video];
    expect(findMediaTargetAt(100, 100, doc as unknown as Document)).toEqual({ kind: 'video', poster: POSTER });
  });

  it('层叠含 media/ img 返回 photo', () => {
    const doc = makeDom('<div><img src="https://pbs.twimg.com/media/ABC?format=jpg&name=small"><button></button></div>');
    const button = doc.querySelector('button')!;
    const img = doc.querySelector('img')!;
    (doc as unknown as Patchable).elementsFromPoint = () => [button, img];
    expect(findMediaTargetAt(5, 5, doc as unknown as Document)).toEqual({ kind: 'photo', src: 'https://pbs.twimg.com/media/ABC?format=jpg&name=small' });
  });

  it('层叠只有头像与文字返回 null', () => {
    const doc = makeDom('<div><img src="https://pbs.twimg.com/profile_images/1/a_normal.jpg"><span>x</span></div>');
    (doc as unknown as Patchable).elementsFromPoint = () => [...doc.querySelectorAll('*')];
    expect(findMediaTargetAt(5, 5, doc as unknown as Document)).toBeNull();
  });

  it('img 不在层叠列表（pointer-events:none）时从包裹容器子树按坐标捞回', () => {
    const doc = makeDom('<div><a href="#"><img src="https://pbs.twimg.com/media/ABC?format=jpg&name=large"></a></div>');
    const a = doc.querySelector('a')!;
    const img = doc.querySelector('img')!;
    img.getBoundingClientRect = () => ({ left: 0, top: 0, right: 100, bottom: 100 } as DOMRect);
    (doc as unknown as Patchable).elementsFromPoint = () => [a];
    expect(findMediaTargetAt(50, 50, doc as unknown as Document)).toEqual({ kind: 'photo', src: 'https://pbs.twimg.com/media/ABC?format=jpg&name=large' });
  });

  it('子树媒体按坐标过滤，不覆盖右键点的头像不误取', () => {
    const doc = makeDom('<article><img src="https://pbs.twimg.com/profile_images/1/a_normal.jpg"><a href="#"><img src="https://pbs.twimg.com/media/ABC?format=jpg&name=large"></a></article>');
    const article = doc.querySelector('article')!;
    const [avatar, photo] = [...doc.querySelectorAll('img')];
    avatar.getBoundingClientRect = () => ({ left: 0, top: 0, right: 32, bottom: 32 } as DOMRect);
    photo.getBoundingClientRect = () => ({ left: 100, top: 100, right: 400, bottom: 300 } as DOMRect);
    (doc as unknown as Patchable).elementsFromPoint = () => [article];
    expect(findMediaTargetAt(200, 200, doc as unknown as Document)).toEqual({ kind: 'photo', src: 'https://pbs.twimg.com/media/ABC?format=jpg&name=large' });
  });
});