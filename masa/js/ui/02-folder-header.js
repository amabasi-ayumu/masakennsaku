'use strict';

// 左側の見出し・ピン・展開
// index.html の順番で読み込むクラシックスクリプト。

// 左側の見出し、ピン、携帯用展開操作を生成する。
function createFolderHeader(titleText, column) {
    const header = document.createElement('div');
    header.className = 'folder-title';
    const inner = document.createElement('div');
    inner.className = 'folder-title-inner';
    const label = document.createElement('span');
    label.append(document.createTextNode('📁 '));
    const title = document.createElement('span');
    title.className = 'title-text';
    title.textContent = titleText;
    label.appendChild(title);
    const pinButton = document.createElement('button');
    pinButton.type = 'button';
    pinButton.className = 'pin-btn';
    pinButton.title = 'フォルダーを固定 / 解除';
    const pinned = readPinnedFolders();
    if (Object.hasOwn(pinned, titleText)) {
        pinButton.textContent = '📌';
        column.classList.add('pinned');
    } else pinButton.textContent = '📍';
    pinButton.addEventListener('click', event => {
        event.stopPropagation();
        const next = readPinnedFolders();
        if (column.classList.contains('pinned')) {
            column.classList.remove('pinned');
            delete next[titleText];
            pinButton.textContent = '📍';
        } else {
            column.classList.add('pinned');
            next[titleText] = true;
            pinButton.textContent = '📌';
        }
        writeStoredJSON('myPinnedFolders', next);
    });
    const expandButton = document.createElement('button');
    expandButton.type = 'button';
    expandButton.className = 'folder-expand-btn';
    expandButton.textContent = '開く';
    expandButton.setAttribute('aria-expanded', 'false');
    expandButton.setAttribute('aria-label', titleText + 'を開く');
    expandButton.addEventListener('click', () => {
        const open = column.classList.toggle('mobile-expanded');
        expandButton.setAttribute('aria-expanded', String(open));
        expandButton.setAttribute('aria-label', titleText + (open ? 'を閉じる' : 'を開く'));
        expandButton.textContent = open ? '閉じる' : '開く';
    });
    inner.append(label, pinButton, expandButton);
    header.appendChild(inner);
    return header;
}
