'use strict';

// 右ショートカットの操作イベント
// index.html の順番で読み込むクラシックスクリプト。

function bindShortcutEvents() {
    // 右ショートカットの保存・読込
    document.getElementById('save-shortcuts-btn').addEventListener('click', exportShortcuts);
    document.getElementById('load-shortcuts-btn').addEventListener('click', () => document.getElementById('import-shortcuts-input').click());
    document.getElementById('import-shortcuts-input').addEventListener('change', importShortcuts);
    document.getElementById('add-shortcut-btn').addEventListener('click', addShortcut);
}
