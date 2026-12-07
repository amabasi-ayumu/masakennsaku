'use strict';

// Webページ起動
// index.html の順番で読み込むクラシックスクリプト。

// 検証済みWeb URLを新規タブで開く（背景表示はブラウザー依存）。
function openInBackground(url) {
    const safeUrl = normalizeWebUrl(url);
    if (!safeUrl) return;
    window.open(safeUrl, '_blank', 'noopener,noreferrer');
}
