'use strict';

// 右ショートカットの追加・編集・移動・削除
// index.html の順番で読み込むクラシックスクリプト。

// 指定項目のアイコンを変更する。
function editShortcutIcon(event, index) {
    event.preventDefault();
    event.stopPropagation();
    const shortcuts = readShortcuts();
    const target = shortcuts[index];
    if (!target) return;

    const current = target.icon || '';
    const input = prompt(
        `「${target.name}」のアイコンを設定:\n` +
        `・絵文字や文字（例: 📺, 🛒, ★）\n` +
        `・画像のURL（例: https://example.com/icon.png）\n` +
        `※空欄にしてOKを押すと標準アイコンに戻ります。`,
        current
    );
    if (input === null) return;

    const trimmed = input.trim();
    if (!trimmed) {
        delete target.icon;
    } else {
        const validIcon = normalizeCustomIcon(trimmed);
        if (!validIcon) {
            alert('アイコンの入力内容が無効です。絵文字・短い文字、または有効な画像URLを入力してください。');
            return;
        }
        target.icon = validIcon;
    }

    if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
}

// 指定項目を上下へ移動する。
function moveShortcut(event, index, direction) {
    event.preventDefault();
    event.stopPropagation();
    const shortcuts = readShortcuts();
    const target = index + direction;
    if (target < 0 || target >= shortcuts.length) return;
    const item = shortcuts.splice(index, 1)[0];
    shortcuts.splice(target, 0, item);
    if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
}

// 指定項目を削除する。
function deleteShortcut(event, index) {
    event.preventDefault();
    event.stopPropagation();
    if (!confirm('このショートカットを削除しますか？')) return;
    const shortcuts = readShortcuts();
    shortcuts.splice(index, 1);
    if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
}

// 入力されたURL等から右側の項目を追加する。
function addShortcut() {
    const name = prompt('ショートカットの名前を入力:\n（例: Yahoo!ニュース）');
    if (!name) return;
    const rawUrl = prompt('URLを入力:\n（例: https://news.yahoo.co.jp）\nSteamゲーム: steam://rungameid/123456\nSteam本体: steam://open/main');
    if (!rawUrl) return;
    const url = normalizeShortcutUrl(rawUrl, true);
    if (!url) { alert('URLが無効です。http(s) URL、または指定形式のSteam起動URLのみ使用できます。'); return; }
    const shortcuts = readShortcuts();
    if (shortcuts.length >= MAX_SHORTCUTS) { alert('登録数の上限に達しました。'); return; }
    if (shortcuts.some(item => item.url === url)) { alert('同じURLは登録済みです。'); return; }

    const rawIcon = prompt('アイコンをカスタマイズする場合は入力（空欄で自動アイコン）:\n（例: 📰 や https://example.com/icon.png）', '');
    if (rawIcon === null) return;
    const customIcon = normalizeCustomIcon(rawIcon);
    const newEntry = { name: extractCleanName(name) || shortcutDefaultName(url), url };
    if (customIcon) newEntry.icon = customIcon;

    shortcuts.push(newEntry);
    if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
}
