'use strict';

// 初期テーマの判定と適用
// index.html の順番で読み込むクラシックスクリプト。

// 保存済みテーマを優先し、未設定ならOSの配色設定を返す。
function getEffectiveTheme() {
    const savedTheme = localStorage.getItem('myTheme');
    if (savedTheme === 'dark' || savedTheme === 'light') return savedTheme;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const initialTheme = getEffectiveTheme();
document.documentElement.setAttribute('data-theme', initialTheme);
