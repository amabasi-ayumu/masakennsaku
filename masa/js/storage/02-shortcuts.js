'use strict';

// 右側の保存データ検証
// index.html の順番で読み込むクラシックスクリプト。

// 登録項目の名前・URL・アイコンを検証する。
function normalizeShortcut(item) {
    if (!isPlainObject(item)) return null;
    const url = normalizeShortcutUrl(item.url);
    if (!url) return null;
    const name = extractCleanName(item.name) || shortcutDefaultName(url);
    const icon = normalizeCustomIcon(item.icon);
    return icon ? { name, url, icon } : { name, url };
}

// 右ショートカットの保存データを読み、検証する。
function readShortcuts() {
    const stored = readStoredJSON('myShortcuts', []);
    if (!Array.isArray(stored)) return [];
    const shortcuts = [];
    const seen = new Set();
    for (const item of stored) {
        const valid = normalizeShortcut(item);
        if (!valid || seen.has(valid.url)) continue;
        shortcuts.push(valid);
        seen.add(valid.url);
        if (shortcuts.length >= MAX_SHORTCUTS) break;
    }
    return shortcuts;
}
