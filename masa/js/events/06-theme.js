'use strict';

// テーマの切替と画面幅変更
// index.html の順番で読み込むクラシックスクリプト。

function bindThemeEvents() {
    const themeButton = document.getElementById('theme-toggle');
    updateThemeButtonLabel(initialTheme, themeButton);
    window.matchMedia('(max-width: 900px)').addEventListener('change', () => {
        const current = document.documentElement.getAttribute('data-theme') || initialTheme;
        updateThemeButtonLabel(current, themeButton);
    });
    themeButton.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('myTheme', next);
        updateThemeButtonLabel(next, themeButton);
    });
}
