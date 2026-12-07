'use strict';

// 右ショートカット描画
// index.html の順番で読み込むクラシックスクリプト。

// 右側の登録リンクと各編集ボタンを描画する。
function renderShortcuts() {
    const container = document.getElementById('shortcut-list');
    container.replaceChildren();
    const shortcuts = readShortcuts();
    shortcuts.forEach((sc, index) => {
        const a = document.createElement('a');
        a.className = 'shortcut';
        prepareShortcutLink(a, sc.url);
        const span = document.createElement('span');
        span.className = 'text';
        span.textContent = sc.name;
        const controls = document.createElement('div');
        controls.className = 'shortcut-controls';
        for (const [label, title, className, action] of [
            ['✎', 'アイコン変更', 'ctrl-btn edit-icon-btn', event => editShortcutIcon(event, index)],
            ['▲', '上へ移動', 'ctrl-btn' + (index === 0 ? ' disabled' : ''), event => moveShortcut(event, index, -1)],
            ['▼', '下へ移動', 'ctrl-btn' + (index === shortcuts.length - 1 ? ' disabled' : ''), event => moveShortcut(event, index, 1)],
            ['×', '削除', 'ctrl-btn del-btn', event => deleteShortcut(event, index)]
        ]) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = className;
            button.textContent = label;
            button.title = title;
            button.setAttribute('aria-label', sc.name + '：' + title);
            button.disabled = className.includes('disabled');
            button.addEventListener('click', action);
            controls.appendChild(button);
        }
        a.append(makeIcon(sc.url, 64, sc.icon), span);
        const row = document.createElement('div');
        row.className = 'shortcut-row';
        row.append(a, controls);
        container.appendChild(row);
    });
}
