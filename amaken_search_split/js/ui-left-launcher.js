/**
 * ============================================================================
 * js/ui-left-launcher.js : 左ランチャー（フォルダー列・ピン留め・アイコン生成）の描画
 * ============================================================================
 * 【役割】
 * - ファビコン画像またはカスタム絵文字アイコンのDOM生成（`makeIcon` は右サイドバーでも共用）
 * - 左ランチャー内の各フォルダー列（HTMLファイル群および登録URL群）のDOM構築
 * - PCでのピン留め（📌/📍）およびスマホでのアコーディオン開閉（「開く」/「閉じる」）制御
 * - 「🗑 リセット」ボタンによる左ランチャー全消去処理
 */

import { extractCleanName } from './utils.js';
import {
    normalizeCustomIcon,
    isCustomIconUrl,
    isSteamShortcut,
    prepareShortcutLink
} from './validator.js';
import { readFolderTree, readPinnedFolders, writeStoredJSON } from './storage.js';
import { removeDirectoryHandle } from './indexeddb.js';
import { getHtmlFolderState, resetHtmlFolderState, openHTML } from './html-folder.js';

/**
 * Webサイト用のデフォルトファビコン（Google Favicon API）またはSteamアイコンを生成します。
 * @param {string} url - リンク先URL
 * @param {number} size - アイコン解像度（32 または 64）
 * @param {HTMLElement} holder - 格納先のコンテナ要素
 * @returns {HTMLElement}
 */
function makeDefaultFavicon(url, size, holder) {
    if (isSteamShortcut(url)) {
        holder.textContent = '🎮';
        holder.setAttribute('aria-hidden', 'true');
        return holder;
    }
    const img = document.createElement('img');
    img.alt = '';
    const hostname = new URL(url).hostname;
    img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=${size}`;
    img.addEventListener('error', () => {
        img.hidden = true;
    }, { once: true });
    holder.appendChild(img);
    return holder;
}

/**
 * ショートカット・お気に入り用のアイコン要素（カスタム画像／絵文字／自動ファビコン）を生成します。
 * @param {string} url - リンク先URL
 * @param {number} size - 32（左ランチャー用）または 64（右ショートカット用）
 * @param {string} customIcon - カスタムアイコン文字列（省略可）
 * @returns {HTMLDivElement}
 */
export function makeIcon(url, size, customIcon = '') {
    const holder = document.createElement('div');
    holder.className = size === 32 ? 'icon-wrapper' : 'shortcut-icon';
    const cleanIcon = normalizeCustomIcon(customIcon);

    if (cleanIcon) {
        if (isCustomIconUrl(cleanIcon)) {
            const img = document.createElement('img');
            img.alt = '';
            img.src = cleanIcon;
            // カスタム画像URLの読み込みに失敗した場合は自動ファビコンへフォールバック
            img.addEventListener('error', () => {
                img.remove();
                makeDefaultFavicon(url, size, holder);
            }, { once: true });
            holder.appendChild(img);
        } else {
            const glyph = document.createElement('span');
            glyph.className = 'shortcut-custom-glyph';
            glyph.textContent = cleanIcon;
            glyph.setAttribute('aria-hidden', 'true');
            holder.appendChild(glyph);
        }
        return holder;
    }

    return makeDefaultFavicon(url, size, holder);
}

/**
 * フォルダー列の上部ヘッダー（フォルダー名・ピン留めボタン・スマホ用開閉ボタン）を生成します。
 * @param {string} titleText - フォルダー名
 * @param {HTMLDivElement} column - 親のフォルダー列要素
 * @returns {HTMLDivElement}
 */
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

    // PC用ピン留めボタン
    const pinButton = document.createElement('button');
    pinButton.type = 'button';
    pinButton.className = 'pin-btn';
    pinButton.title = 'フォルダーを固定 / 解除';
    const pinned = readPinnedFolders();
    if (Object.hasOwn(pinned, titleText)) {
        pinButton.textContent = '📌';
        column.classList.add('pinned');
    } else {
        pinButton.textContent = '📍';
    }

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

    // スマホ用アコーディオン開閉ボタン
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

/**
 * 左ランチャー（HTMLファイル群およびURLフォルダー群）をDOMに描画します。
 */
export function renderFavorites() {
    const content = document.getElementById('launcher-content');
    if (!content) return;
    content.replaceChildren();

    let count = 0;
    const { htmlFolderHandleName, htmlFileHandles } = getHtmlFolderState();

    // 1. ローカルHTMLフォルダーが読み込まれている場合は先頭列として描画
    if (Object.keys(htmlFileHandles).length > 0) {
        count++;
        const col = document.createElement('div');
        col.className = 'folder-col';
        col.appendChild(createFolderHeader(extractCleanName(htmlFolderHandleName), col));

        for (const [name, entry] of Object.entries(htmlFileHandles)) {
            const a = document.createElement('a');
            a.className = 'dock-btn html-file-link';
            a.href = '#';
            a.addEventListener('click', event => {
                event.preventDefault();
                openHTML(entry);
            });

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

    // 2. LocalStorage に保存されているURLフォルダー群を描画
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

    // 3. 1件も登録がない場合は空のフォルダーアイコン列を表示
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

/**
 * 左ランチャーの登録リストおよび IndexedDB のHTMLフォルダー参照をすべて削除します。
 */
export function clearFavorites() {
    if (!confirm('左側に読み込んだリストをすべて消去してリセットしますか？\n（※HTMLフォルダの保存情報もクリアされます）')) {
        return;
    }
    localStorage.removeItem('myFolderFavoritesTree');
    resetHtmlFolderState();
    void removeDirectoryHandle();
    renderFavorites();
}
