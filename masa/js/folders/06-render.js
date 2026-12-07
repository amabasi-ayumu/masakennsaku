'use strict';

// 左ランチャー描画
// index.html の順番で読み込むクラシックスクリプト。

// HTML・URLフォルダーを左ランチャーへ描画する。
function renderFavorites() {
    const content = document.getElementById('launcher-content');
    content.replaceChildren();
    let count = 0;
    if (Object.keys(htmlFileHandles).length > 0) {
        count++;
        const col = document.createElement('div');
        col.className = 'folder-col';
        col.appendChild(createFolderHeader(extractCleanName(htmlFolderHandleName), col));
        for (const [name, entry] of Object.entries(htmlFileHandles)) {
            const a = document.createElement('a');
            a.className = 'dock-btn html-file-link';
            a.href = '#';
            a.addEventListener('click', event => { event.preventDefault(); openHTML(entry); });
            const wrapper = document.createElement('div');
            wrapper.className = 'icon-wrapper';
            const img = document.createElement('img');
            img.alt = '';
            img.src = 'data:image/svg+xml;charset=UTF-8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%239aa0a6"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" /></svg>';
            wrapper.appendChild(img);
            const span = document.createElement('span');
            span.className = 'text';
            span.textContent = extractCleanName(name);
            a.append(wrapper, span);
            col.appendChild(a);
        }
        content.appendChild(col);
    }
    const tree = readFolderTree();
    for (const [folderName, items] of Object.entries(tree.folders)) {
        if (!items.length) continue;
        count++;
        const col = document.createElement('div');
        col.className = 'folder-col';
        col.appendChild(createFolderHeader(extractCleanName(folderName), col));
        for (const favorite of items) {
            const a = document.createElement('a');
            a.className = 'dock-btn';
            prepareShortcutLink(a, favorite.url);
            const span = document.createElement('span');
            span.className = 'text';
            span.textContent = extractCleanName(favorite.name);
            a.append(makeIcon(favorite.url, 32, favorite.icon), span);
            col.appendChild(a);
        }
        content.appendChild(col);
    }
    if (!count) {
        const col = document.createElement('div');
        col.className = 'folder-col';
        const label = document.createElement('div');
        label.className = 'folder-title';
        label.textContent = '📁';
        col.appendChild(label);
        content.appendChild(col);
    }
}
