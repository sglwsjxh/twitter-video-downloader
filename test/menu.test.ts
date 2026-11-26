// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from 'vitest';
import { showMenu, hideMenu } from '../src/lib/menu';

afterEach(() => {
  hideMenu();
  document.body.innerHTML = '';
});

describe('menu', () => {
  it('showMenu 后存在宿主且 menuitem 数量与 items 一致', () => {
    showMenu(10, 20, [
      { label: '下载视频', onClick: vi.fn() },
      { label: '复制链接', onClick: vi.fn() },
    ]);
    const host = document.querySelector('#xmd-menu-host');
    expect(host).not.toBeNull();
    const items = host!.shadowRoot!.querySelectorAll('[role="menuitem"]');
    expect(items.length).toBe(2);
    expect(items[0]!.textContent).toBe('下载视频');
    expect(items[1]!.textContent).toBe('复制链接');
  });

  it('点击第一项触发其 onClick 且菜单关闭', () => {
    const onClick = vi.fn();
    showMenu(10, 20, [{ label: '下载视频', onClick }]);
    const host = document.querySelector('#xmd-menu-host')!;
    const item = host.shadowRoot!.querySelector('[role="menuitem"]')!;
    item.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(document.querySelector('#xmd-menu-host')).toBeNull();
  });

  it('disabled 项点击不触发 onClick 也不关闭', () => {
    const onClick = vi.fn();
    showMenu(10, 20, [
      { label: '已禁用', disabled: true, onClick },
      { label: '可用', onClick: vi.fn() },
    ]);
    const host = document.querySelector('#xmd-menu-host')!;
    const items = host.shadowRoot!.querySelectorAll('[role="menuitem"]');
    items[0]!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onClick).not.toHaveBeenCalled();
    expect(document.querySelector('#xmd-menu-host')).not.toBeNull();
  });

  it('第二次 showMenu 后旧宿主被替换', () => {
    showMenu(10, 20, [{ label: '旧', onClick: vi.fn() }]);
    showMenu(30, 40, [{ label: '新', onClick: vi.fn() }]);
    const hosts = document.querySelectorAll('#xmd-menu-host');
    expect(hosts.length).toBe(1);
    expect(hosts[0]!.shadowRoot!.querySelector('[role="menuitem"]')!.textContent).toBe('新');
  });

  it('hideMenu 后宿主移除，再次 hideMenu 不抛异常', () => {
    showMenu(10, 20, [{ label: 'x', onClick: vi.fn() }]);
    expect(() => hideMenu()).not.toThrow();
    expect(document.querySelector('#xmd-menu-host')).toBeNull();
    expect(() => hideMenu()).not.toThrow();
  });

  it('Escape 关闭菜单', () => {
    showMenu(10, 20, [{ label: 'x', onClick: vi.fn() }]);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('#xmd-menu-host')).toBeNull();
  });

  it('极端坐标不抛异常', () => {
    expect(() => showMenu(99999, 99999, [{ label: 'x', onClick: vi.fn() }])).not.toThrow();
    expect(document.querySelector('#xmd-menu-host')).not.toBeNull();
  });
});