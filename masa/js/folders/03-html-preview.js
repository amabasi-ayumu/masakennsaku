'use strict';

// 隔離HTMLプレビュー
// index.html の順番で読み込むクラシックスクリプト。

// ローカルHTMLをsandbox付きiframeで隔離表示する。
async function openHTML(entry) {
    const tab = window.open('about:blank', '_blank');
    if (!tab) { alert('新しいタブを開けませんでした。'); return; }
    tab.opener = null;
    try {
        const file = await entry.getFile();
        const blobUrl = URL.createObjectURL(file);
        const doc = tab.document;
        doc.title = 'HTMLプレビュー（隔離表示）';
        doc.body.style.margin = '0';
        const frame = doc.createElement('iframe');
        frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups');
        frame.setAttribute('referrerpolicy', 'no-referrer');
        frame.setAttribute('title', '隔離されたHTMLプレビュー');
        frame.style.cssText = 'display:block;width:100vw;height:100vh;border:0;';
        frame.src = blobUrl;
        doc.body.appendChild(frame);
        frame.addEventListener('load', () => {
            setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
        }, { once: true });
        frame.addEventListener('error', () => URL.revokeObjectURL(blobUrl), { once: true });
    } catch (error) {
        console.error('HTMLを開けませんでした:', error);
        tab.close();
        alert('ファイルを開けませんでした。');
    }
}
