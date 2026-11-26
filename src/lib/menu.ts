// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
export interface MenuItem {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

const HOST_ID = 'xmd-menu-host';

const MENU_STYLE = `
:host {
  position: fixed;
  z-index: 2147483647;
  background: #15202b;
  color: #f7f9f9;
  border-radius: 8px;
  padding: 4px;
  font-size: 14px;
  min-width: 160px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
}
.xmd-item {
  padding: 8px 12px;
  border-radius: 4px;
  cursor: pointer;
  white-space: nowrap;
}
.xmd-item:hover {
  background: #2f3336;
}
.xmd-item.xmd-disabled {
  color: #6a7176;
  cursor: default;
}
.xmd-item.xmd-disabled:hover {
  background: transparent;
}
`;

let host: HTMLDivElement | null = null;

// 点击外部关闭
function onPointerDown(e: PointerEvent): void {
  if (host && !host.contains(e.target as Node)) hideMenu();
}

// ESC 关闭
function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape') hideMenu();
}

// 滚动关闭
function onScroll(): void {
  hideMenu();
}

// 绑定全局关闭监听，scroll 不冒泡需 capture
function bindGlobal(): void {
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('scroll', onScroll, true);
}

// 解绑全局关闭监听
function unbindGlobal(): void {
  document.removeEventListener('pointerdown', onPointerDown, true);
  document.removeEventListener('keydown', onKeyDown, true);
  document.removeEventListener('scroll', onScroll, true);
}

// 菜单位置收进视口
function clampToViewport(x: number, y: number): { left: number; top: number } {
  const menuW = host?.offsetWidth ?? 0;
  const menuH = host?.offsetHeight ?? 0;
  let left = x;
  let top = y;
  if (menuW > 0 && left + menuW > window.innerWidth) left = Math.max(0, window.innerWidth - menuW);
  if (menuH > 0 && top + menuH > window.innerHeight) top = Math.max(0, window.innerHeight - menuH);
  return { left, top };
}

// 渲染菜单项
function renderItems(items: MenuItem[]): void {
  const shadow = host!.shadowRoot!;
  for (const item of items) {
    const el = document.createElement('div');
    el.setAttribute('role', 'menuitem');
    el.classList.add('xmd-item');
    el.textContent = item.label;
    if (item.disabled) {
      el.classList.add('xmd-disabled');
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
    } else {
      el.addEventListener('click', () => {
        item.onClick();
        hideMenu();
      });
    }
    shadow.appendChild(el);
  }
}

// 显示浮动菜单
export function showMenu(x: number, y: number, items: MenuItem[]): void {
  hideMenu();
  host = document.createElement('div');
  host.id = HOST_ID;
  host.style.position = 'fixed';
  host.style.zIndex = '2147483647';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = MENU_STYLE;
  shadow.appendChild(style);
  document.documentElement.appendChild(host);
  renderItems(items);
  const pos = clampToViewport(x, y);
  host.style.left = `${pos.left}px`;
  host.style.top = `${pos.top}px`;
  bindGlobal();
}

// 隐藏菜单
export function hideMenu(): void {
  unbindGlobal();
  if (host) {
    host.remove();
    host = null;
  }
}
