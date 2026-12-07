'use strict';

// テーマ切替ボタンの表示
// index.html の順番で読み込むクラシックスクリプト。

// テーマと画面幅に応じてボタンの表示文字を更新する。
function updateThemeButtonLabel(theme, button) {
    const isMobile = window.matchMedia('(max-width: 900px)').matches;
    if (isMobile) {
        button.textContent = theme === 'dark' ? '☀️ 明るいテーマ' : '🌙 暗いテーマ';
    } else {
        button.textContent = theme === 'dark' ? '☀️' : '🌙';
    }
}
