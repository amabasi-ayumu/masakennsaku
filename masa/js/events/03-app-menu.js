'use strict';

// アプリメニューと総合カスタマイズ
// index.html の順番で読み込むクラシックスクリプト。

function bindAppEvents() {
    document.getElementById('app-launcher-btn').addEventListener('click', toggleAppMenu);
    document.getElementById('open-customizer-btn').addEventListener('click', openCustomizerWindow);
}
