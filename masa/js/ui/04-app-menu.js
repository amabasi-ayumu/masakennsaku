'use strict';

// Googleアプリメニュー開閉と配置
// index.html の順番で読み込むクラシックスクリプト。

// ボタンと画面幅に合わせてアプリメニューの位置を調整する。
function positionAppMenu() {
    const menu = document.getElementById('app-launcher-menu');
    const btn = document.getElementById('app-launcher-btn');
    if (!menu || !btn || !menu.classList.contains('is-open')) return;

    const rect = btn.getBoundingClientRect();
    const menuWidth = menu.offsetWidth || 280;
    const margin = 10;
    const btnCenterX = rect.left + (rect.width / 2);
    let left = btnCenterX - (menuWidth / 2);
    left = Math.max(margin, Math.min(left, window.innerWidth - menuWidth - margin));

    menu.style.left = left + 'px';
    menu.style.right = 'auto';
    menu.style.top = (rect.bottom + 10) + 'px';

    const arrowOffset = Math.max(18, Math.min(btnCenterX - left, menuWidth - 18));
    menu.style.setProperty('--arrow-left', arrowOffset + 'px');
}

// メニューの開閉とARIA属性を同期する。
function setAppMenuState(open) {
    const menu = document.getElementById('app-launcher-menu');
    const btn = document.getElementById('app-launcher-btn');
    if (!menu) return;

    menu.classList.toggle('is-open', open);
    if (btn) btn.setAttribute('aria-expanded', String(open));
    if (open) positionAppMenu();
}

// クリック時にアプリメニューの開閉状態を反転する。
function toggleAppMenu(event) {
    event.stopPropagation();
    const menu = document.getElementById('app-launcher-menu');
    if (!menu) return;
    setAppMenuState(!menu.classList.contains('is-open'));
}

document.addEventListener('click', (event) => {
    const menu = document.getElementById('app-launcher-menu');
    const btn = document.getElementById('app-launcher-btn');
    if (menu && menu.classList.contains('is-open') && !menu.contains(event.target) && (!btn || !btn.contains(event.target))) {
        setAppMenuState(false);
    }
});

window.addEventListener('resize', positionAppMenu);
