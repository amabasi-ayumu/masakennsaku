'use strict';

// 別窓の起動とテンプレート挿入
// index.html の順番で読み込むクラシックスクリプト。

// 総合カスタマイズ画面を別ウィンドウに開く。
function openCustomizerWindow() {
    if (customizerWindowRef && !customizerWindowRef.closed) {
        customizerWindowRef.focus();
        return;
    }

    const popup = window.open('about:blank', 'AmakenCustomizerWindow', 'width=980,height=780,resizable=yes,scrollbars=yes');
    if (!popup) {
        alert('別ウィンドウを開けませんでした。ブラウザーのポップアップブロック設定を許可してください。');
        return;
    }
    customizerWindowRef = popup;

    const doc = popup.document;
    doc.open();

    // 生成済みのHTMLを同期的に書き込み、別窓のDOMを確定する。
    doc.write(CUSTOMIZER_HTML);
    doc.close();

    initCustomizerPopup(popup);
}
