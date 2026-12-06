/**
 * ============================================================================
 * js/ui-right-sidebar.js : 右ショートカットバーの描画・追加・アイコン編集・並び替え
 * ============================================================================
 * 【役割】
 * - 右ショートカット一覧のDOM描画
 * - 「＋ 追加」ボタンによる新規ショートカット（Web / Steam）の対話式追加
 * - 各行の「✎（アイコン変更）」「▲（上へ移動）」「▼（下へ移動）」「×（削除）」操作
 */

import { MAX_SHORTCUTS } from './config.js';
import { extractCleanName } from './utils.js';
import {
    normalizeShortcutUrl,
    normalizeCustomIcon,
    shortcutDefaultName,
    prepareShortcutLink
} from './validator.js';
import { readShortcuts, writeStoredJSON } from './storage.js';
import { makeIcon } from './ui-left-launcher.js';

/**
 * 右ショートカット一覧をDOMに再描画します。
 */
export function renderShortcuts() {
    const container = document.getElementById('shortcut-list');
    if (!container) return;
    container.replaceChildren();

    const shortcuts = readShortcuts();
    shortcuts.forEach((sc, index) => {
        const a = document.createElement('a');
        a.className = 'shortcut';
        prepareShortcutLink(a, sc.url);

        const span = document.createElement('span');
        span.className = 'text';
        span.textContent = sc.name;

        // 行右端の操作ボタン群（アイコン変更・上移動・下移動・削除）
        const controls = document.createElement('div');
        controls.className = 'shortcut-controls';

        const buttonsSpec = [
            ['✎', 'アイコン変更', 'ctrl-btn edit-icon-btn', event => editShortcutIcon(event, index)],
            ['▲', '上へ移動', 'ctrl-btn' + (index === 0 ? ' disabled' : ''), event => moveShortcut(event, index, -1)],
            ['▼', '下へ移動', 'ctrl-btn' + (index === shortcuts.length - 1 ? ' disabled' : ''), event => moveShortcut(event, index, 1)],
            ['×', '削除', 'ctrl-btn del-btn', event => deleteShortcut(event, index)]
        ];

        for (const [label, title, className, action] of buttonsSpec) {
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

/**
 * 指定インデックスのショートカットのアイコン（絵文字 or 画像URL）を編集します。
 * @param {MouseEvent} event
 * @param {number} index
 */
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

    if (writeStoredJSON('myShortcuts', shortcuts)) {
        renderShortcuts();
    }
}

/**
 * ショートカットの表示順序を上下（direction: -1 または +1）に入れ替えます。
 * @param {MouseEvent} event
 * @param {number} index
 * @param {-1 | 1} direction
 */
function moveShortcut(event, index, direction) {
    event.preventDefault();
    event.stopPropagation();

    const shortcuts = readShortcuts();
    const target = index + direction;
    if (target < 0 || target >= shortcuts.length) return;

    const item = shortcuts.splice(index, 1)[0];
    shortcuts.splice(target, 0, item);

    if (writeStoredJSON('myShortcuts', shortcuts)) {
        renderShortcuts();
    }
}

/**
 * 指定インデックスのショートカットを削除します。
 * @param {MouseEvent} event
 * @param {number} index
 */
function deleteShortcut(event, index) {
    event.preventDefault();
    event.stopPropagation();

    if (!confirm('このショートカットを削除しますか？')) return;
    const shortcuts = readShortcuts();
    shortcuts.splice(index, 1);

    if (writeStoredJSON('myShortcuts', shortcuts)) {
        renderShortcuts();
    }
}

/**
 * 「＋ 追加」ボタン押下時にプロンプト入力で新しいショートカットを1件追加します。
 */
export function addShortcut() {
    const name = prompt('ショートカットの名前を入力:\n（例: Yahoo!ニュース）');
    if (!name) return;

    const rawUrl = prompt('URLを入力:\n（例: https://news.yahoo.co.jp）\nSteamゲーム: steam://rungameid/123456\nSteam本体: steam://open/main');
    if (!rawUrl) return;

    const url = normalizeShortcutUrl(rawUrl, true);
    if (!url) {
        alert('URLが無効です。http(s) URL、または指定形式のSteam起動URLのみ使用できます。');
        return;
    }

    const shortcuts = readShortcuts();
    if (shortcuts.length >= MAX_SHORTCUTS) {
        alert('登録数の上限に達しました。');
        return;
    }
    if (shortcuts.some(item => item.url === url)) {
        alert('同じURLは登録済みです。');
        return;
    }

    const rawIcon = prompt('アイコンをカスタマイズする場合は入力（空欄で自動アイコン）:\n（例: 📰 や https://example.com/icon.png）', '');
    if (rawIcon === null) return;

    const customIcon = normalizeCustomIcon(rawIcon);
    const newEntry = {
        name: extractCleanName(name) || shortcutDefaultName(url),
        url
    };
    if (customIcon) newEntry.icon = customIcon;

    shortcuts.push(newEntry);
    if (writeStoredJSON('myShortcuts', shortcuts)) {
        renderShortcuts();
    }
}
