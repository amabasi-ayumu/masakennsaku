/**
 * ============================================================================
 * js/backup.js : 右ショートカット・左ランチャーのJSON/CSVエクスポート＆インポート
 * ============================================================================
 * 【役割】
 * - 右ショートカット一覧の JSON / CSV 保存（exportShortcuts）と結合読込（importShortcuts）
 * - 左ランチャー（フォルダー一覧）の JSON / CSV 保存（exportFolders）と結合読込（importFolders）
 */

import { MAX_SHORTCUTS, MAX_IMPORT_SIZE } from './config.js';
import {
    extractCleanName,
    buildCsvString,
    parseCsvString,
    downloadTextFile
} from './utils.js';
import {
    normalizeShortcut,
    readShortcuts,
    readFolderTree,
    writeStoredJSON
} from './storage.js';
import { extractFolderEntriesFromText } from './url-importer.js';
import { renderShortcuts } from './ui-right-sidebar.js';
import { renderFavorites } from './ui-left-launcher.js';

/**
 * 右ショートカット一覧を JSON または CSV ファイルとしてダウンロード保存します。
 */
export function exportShortcuts() {
    const shortcuts = readShortcuts();
    const asJson = confirm('保存形式を選択してください：\n[OK] → JSON形式 (shortcuts.json)\n[キャンセル] → CSV形式 (shortcuts.csv)');

    if (asJson) {
        const exported = shortcuts.map(item => {
            const entry = { name: item.name, url: item.url };
            if (item.icon) entry.icon = item.icon;
            return entry;
        });
        downloadTextFile(JSON.stringify(exported, null, 2), 'shortcuts.json', 'application/json;charset=utf-8');
    } else {
        const rows = [
            ['名前', 'URL', 'アイコン'],
            ...shortcuts.map(item => [item.name, item.url, item.icon || ''])
        ];
        downloadTextFile(buildCsvString(rows), 'shortcuts.csv', 'text/csv;charset=utf-8');
    }
}

/**
 * JSON または CSV ファイルから右ショートカット一覧を読み込み、既存リストへ結合します。
 * @param {Event} event - input[type="file"] の change イベント
 */
export async function importShortcuts(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
        if (file.size > MAX_IMPORT_SIZE) throw new Error('ファイルが大きすぎます。');
        const text = await file.text();
        const isCsv = file.name.toLowerCase().endsWith('.csv') || (!text.trim().startsWith('[') && !text.trim().startsWith('{'));
        let candidates = [];

        if (isCsv) {
            const rows = parseCsvString(text);
            rows.forEach((cols, idx) => {
                if (cols.length < 2) return;
                const nameCol = cols[0].trim();
                const urlCol = cols[1].trim();
                const iconCol = (cols[2] || '').trim();
                if (idx === 0 && /^(name|名前|タイトル)$/i.test(nameCol) && /^url$/i.test(urlCol)) return;
                candidates.push({ name: nameCol, url: urlCol, icon: iconCol });
            });
        } else {
            const data = JSON.parse(text);
            if (!Array.isArray(data)) throw new Error('JSON配列ではありません。');
            candidates = data;
        }

        const shortcuts = readShortcuts();
        const indexByUrl = new Map(shortcuts.map((item, idx) => [item.url, idx]));
        let added = 0;
        let updated = 0;
        let rejected = 0;

        for (const item of candidates) {
            if (shortcuts.length >= MAX_SHORTCUTS && !indexByUrl.has(item?.url)) {
                rejected++;
                continue;
            }
            const valid = normalizeShortcut(item);
            if (!valid) {
                rejected++;
                continue;
            }

            // 既に同じURLが存在する場合はカスタムアイコン設定のみ更新
            if (indexByUrl.has(valid.url)) {
                const existingIdx = indexByUrl.get(valid.url);
                if (valid.icon && shortcuts[existingIdx].icon !== valid.icon) {
                    shortcuts[existingIdx].icon = valid.icon;
                    updated++;
                }
                continue;
            }

            indexByUrl.set(valid.url, shortcuts.length);
            shortcuts.push(valid);
            added++;
        }

        if (writeStoredJSON('myShortcuts', shortcuts)) {
            renderShortcuts();
            const messages = [`${added} 件のショートカットを追加（結合）しました。`];
            if (updated) messages.push(`${updated} 件のアイコン設定を更新しました。`);
            if (rejected) messages.push(`不正なデータ等 ${rejected} 件を除外しました。`);
            alert(messages.join('\n'));
        }
    } catch (error) {
        console.warn('読込エラー:', error);
        alert('ファイルの読み込みに失敗しました。JSON/CSV形式・サイズを確認してください。');
    } finally {
        event.target.value = '';
    }
}

/**
 * 左ランチャー（フォルダー一覧）を JSON または CSV ファイルとしてダウンロード保存します。
 */
export function exportFolders() {
    const tree = readFolderTree();
    const asJson = confirm('左側フォルダーの保存形式を選択してください：\n[OK] → JSON形式 (folders.json)\n[キャンセル] → CSV形式 (folders.csv)');

    if (asJson) {
        downloadTextFile(JSON.stringify(tree, null, 2), 'folders.json', 'application/json;charset=utf-8');
    } else {
        const rows = [['フォルダー名', '名前', 'URL', 'アイコン']];
        for (const [folderName, items] of Object.entries(tree.folders)) {
            for (const item of items) {
                rows.push([folderName, item.name, item.url, item.icon || '']);
            }
        }
        downloadTextFile(buildCsvString(rows), 'folders.csv', 'text/csv;charset=utf-8');
    }
}

/**
 * JSON または CSV ファイルから左ランチャー用のフォルダー・URLを読み込み、追加します。
 * @param {Event} event - input[type="file"] の change イベント
 */
export async function importFolders(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
        if (file.size > MAX_IMPORT_SIZE) throw new Error('ファイルが大きすぎます。');
        const text = await file.text();
        const isCsv = file.name.toLowerCase().endsWith('.csv') || (!text.trim().startsWith('{') && !text.trim().startsWith('['));
        const folderNameFromFile = extractCleanName(file.name) || 'URLリスト';
        const entries = extractFolderEntriesFromText(text, isCsv, folderNameFromFile);

        const tree = readFolderTree();
        let total = Object.values(tree.folders).reduce((sum, list) => sum + list.length, 0);
        let added = 0;
        let rejected = 0;

        for (const entry of entries) {
            if (total >= MAX_SHORTCUTS) {
                rejected++;
                continue;
            }
            const valid = normalizeShortcut({ name: entry.name, url: entry.url, icon: entry.icon });
            if (!valid) {
                rejected++;
                continue;
            }

            const folderName = extractCleanName(entry.folderName) || folderNameFromFile;
            if (!Object.hasOwn(tree.folders, folderName)) tree.folders[folderName] = [];
            if (tree.folders[folderName].some(item => item.url === valid.url)) continue;

            tree.folders[folderName].push(valid);
            added++;
            total++;
        }

        if (writeStoredJSON('myFolderFavoritesTree', tree)) {
            renderFavorites();
            alert(`フォルダー「${folderNameFromFile}」に ${added} 件のURLを追加しました。` + (rejected ? `\n不正なデータ等 ${rejected} 件を除外しました。` : ''));
        }
    } catch (error) {
        console.warn('左側読込エラー:', error);
        alert('ファイルの読み込みに失敗しました。JSON/CSV形式・サイズを確認してください。');
    } finally {
        event.target.value = '';
    }
}
