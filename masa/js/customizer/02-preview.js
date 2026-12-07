'use strict';

// 別窓で利用するアイコンプレビュー
// index.html の順番で読み込むクラシックスクリプト。

function createCustomizerPreview(doc) {
    // URLまたは文字アイコンを編集画面のプレビューに反映する。
    function updatePreviewBox(box, url, iconVal) {
        box.replaceChildren();
        const cleanIcon = normalizeCustomIcon(iconVal);
        if (cleanIcon && !isCustomIconUrl(cleanIcon)) {
            box.textContent = cleanIcon;
            return;
        }
        const img = doc.createElement('img');
        img.alt = '';
        if (cleanIcon && isCustomIconUrl(cleanIcon)) {
            img.src = cleanIcon;
        } else {
            const validUrl = normalizeShortcutUrl(url, true);
            if (validUrl && isSteamShortcut(validUrl)) {
                box.textContent = '🎮';
                return;
            }
            if (validUrl) {
                img.src = 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(new URL(validUrl).hostname) + '&sz=64';
            } else {
                box.textContent = '🌐';
                return;
            }
        }
        img.addEventListener('error', () => { box.textContent = '🌐'; }, { once: true });
        box.appendChild(img);
    }
    return updatePreviewBox;
}
