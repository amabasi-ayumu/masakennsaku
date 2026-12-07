'use strict';

// 携帯メニューの開閉とナビゲーション
// index.html の順番で読み込むクラシックスクリプト。

function bindMobileEvents() {
    const mobileMenuButton = document.getElementById('mobile-menu-toggle');
    const mobilePanel = document.getElementById('mobile-action-panel');
    const closeMobileMenu = () => {
        mobilePanel.classList.remove('is-open');
        mobileMenuButton.setAttribute('aria-expanded', 'false');
        mobileMenuButton.textContent = '☰ メニュー';
    };
    mobileMenuButton.addEventListener('click', () => {
        const open = mobilePanel.classList.toggle('is-open');
        mobileMenuButton.setAttribute('aria-expanded', String(open));
        mobileMenuButton.textContent = open ? '✕ 閉じる' : '☰ メニュー';
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            closeMobileMenu();
            setAppMenuState(false);
        }
    });
    document.querySelectorAll('.mobile-bottom-nav a').forEach(link => {
        link.addEventListener('click', closeMobileMenu);
    });
}
