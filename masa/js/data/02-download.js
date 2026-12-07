'use strict';

// テキストファイル出力
// index.html の順番で読み込むクラシックスクリプト。

// 文字列をBlob化し、ブラウザーのダウンロードを開始する。
function downloadTextFile(content, filename, mimeType) {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
