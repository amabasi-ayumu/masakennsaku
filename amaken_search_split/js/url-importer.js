/**
 * ============================================================================
 * js/url-importer.js : ショートカットファイル・JSON・CSVの一括インポート処理
 * ============================================================================
 * 【役割】
 * - Windowsの `.url` ファイルおよび macOS の `.webloc` ファイルからのURL抽出
 * - JSON / CSV テキストからのフォルダー＆URLエントリー抽出
 * - 「📁 URLを追加」ボタンによるディレクトリ一括読み込み処理
 */

import { MAX_SHORTCUTS, MAX_IMPORT_SIZE, MAX_URL_FILE_SIZE } from './config.js';
import { isPlainObject, extractCleanName, parseCsvString } from './utils.js';
import { normalizeShortcutUrl, shortcutDefaultName } from './validator.js';
import { normalizeShortcut, readFolderTree, writeStoredJSON } from './storage.js';

/**
 * `.url`（INI形式）または `.webloc`（XML plist形式）のテキストからURLを抽出します。
 * @param {string} text - ファイルのテキスト内容
 * @param {'.url' | '.webloc'} extension - ファイル拡張子
 * @returns {string | null} 正規化されたURL
 */
export function parseUrlFile(text, extension) {
    let candidate = '';
    if (extension === '.url') {
        candidate = text.match(/^URL\s*=\s*(.*?)\s*$/im)?.[1] || '';
    } else {
        candidate = text.match(/<string>\s*([^<]+?)\s*<\/string>/i)?.[1] || '';
        candidate = candidate
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'");
    }
    return normalizeShortcutUrl(candidate);
}

/**
 * JSON または CSV テキストを解析し、左ランチャー登録用のエントリー配列に変換します。
 * @param {string} text - ファイル内容
 * @param {boolean} isCsv - CSV形式として解析するか
 * @param {string} fileFolderName - デフォルトのフォルダー名
 * @returns {Array<{ folderName: string, name: string, url: string, icon: string }>}
 */
export function extractFolderEntriesFromText(text, isCsv, fileFolderName = 'URLリスト') {
    const entries = [];
    const cleanFileFolder = extractCleanName(fileFolderName) || 'URLリスト';

    if (isCsv) {
        const rows = parseCsvString(text);
        rows.forEach((cols, idx) => {
            if (cols.length >= 3) {
                const col0 = cols[0].trim();
                const col1 = cols[1].trim();
                const col2 = cols[2].trim();
                const col3 = (cols[3] || '').trim();

                // 1行目がヘッダー行（例: フォルダー名,名前,URL）の場合はスキップ
                if (idx === 0) {
                    if (/^(folder|フォルダー|フォルダー名|フォルダ)$/i.test(col0) && /^url$/i.test(col2)) return;
                    if (/^(name|名前|タイトル)$/i.test(col0) && /^url$/i.test(col1)) return;
                }

                // 列構成が [名前, URL, アイコン] か [フォルダー名, 名前, URL, アイコン] かを自動判別
                if (normalizeShortcutUrl(col1) && !normalizeShortcutUrl(col2)) {
                    entries.push({ folderName: cleanFileFolder, name: col0, url: col1, icon: col2 });
                } else {
                    entries.push({ folderName: cleanFileFolder, name: col1, url: col2, icon: col3 });
                }
            } else if (cols.length === 2) {
                const nameCol = cols[0].trim();
                const urlCol = cols[1].trim();
                if (idx === 0 && /^(name|名前|タイトル)$/i.test(nameCol) && /^url$/i.test(urlCol)) return;
                entries.push({ folderName: cleanFileFolder, name: nameCol, url: urlCol, icon: '' });
            }
        });
    } else {
        const data = JSON.parse(text);
        if (Array.isArray(data)) {
            // 配列形式のJSON（例: shortcuts.json）
            for (const item of data) {
                if (isPlainObject(item)) {
                    entries.push({
                        folderName: cleanFileFolder,
                        name: item.name,
                        url: item.url,
                        icon: item.icon || ''
                    });
                }
            }
        } else {
            // オブジェクト形式のJSON（例: { folders: { "仕事": [...] } }）
            const folderMap = isPlainObject(data) && isPlainObject(data.folders)
                ? data.folders
                : (isPlainObject(data) ? data : null);
            if (!folderMap) throw new Error('JSON形式が不正です。');

            for (const items of Object.values(folderMap)) {
                if (!Array.isArray(items)) continue;
                for (const item of items) {
                    if (isPlainObject(item)) {
                        entries.push({
                            folderName: cleanFileFolder,
                            name: item.name,
                            url: item.url,
                            icon: item.icon || ''
                        });
                    }
                }
            }
        }
    }
    return entries;
}

/**
 * フォルダー選択インプット（webkitdirectory）から `.url` / `.webloc` / `.json` / `.csv` を一括取り込みします。
 * @param {Event} event - input要素の change イベント
 * @param {() => void} onRender - 追加完了後に呼び出す左ランチャー再描画関数
 */
export async function importUrlFolder(event, onRender) {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const tree = readFolderTree();
    let added = 0;
    let ignored = 0;
    let total = Object.values(tree.folders).reduce((sum, list) => sum + list.length, 0);

    for (const file of files) {
        const lowerName = file.name.toLowerCase();
        const isUrlOrWebloc = lowerName.endsWith('.webloc') || lowerName.endsWith('.url');
        const isJsonOrCsv = lowerName.endsWith('.json') || lowerName.endsWith('.csv');
        if (!isUrlOrWebloc && !isJsonOrCsv) continue;

        if (total >= MAX_SHORTCUTS) {
            ignored++;
            continue;
        }

        // 相対パスから親ディレクトリの名前を取得してフォルダー名にする
        const pathParts = (file.webkitRelativePath || file.name).split('/');
        const parentFolderName = pathParts.length >= 2
            ? extractCleanName(pathParts[pathParts.length - 2]) || 'URLリスト'
            : 'URLリスト';

        if (isUrlOrWebloc) {
            const extension = lowerName.endsWith('.webloc') ? '.webloc' : '.url';
            if (file.size > MAX_URL_FILE_SIZE) {
                ignored++;
                continue;
            }
            try {
                const url = parseUrlFile(await file.text(), extension);
                if (!url) {
                    ignored++;
                    continue;
                }
                if (!Object.hasOwn(tree.folders, parentFolderName)) tree.folders[parentFolderName] = [];
                if (tree.folders[parentFolderName].some(item => item.url === url)) continue;

                tree.folders[parentFolderName].push({
                    name: extractCleanName(file.name) || shortcutDefaultName(url),
                    url
                });
                added++;
                total++;
            } catch (error) {
                console.warn('URLファイルの解析に失敗:', file.name, error);
                ignored++;
            }
        } else if (isJsonOrCsv) {
            if (file.size > MAX_IMPORT_SIZE) {
                ignored++;
                continue;
            }
            try {
                const text = await file.text();
                const isCsv = lowerName.endsWith('.csv');
                const fileFolderName = extractCleanName(file.name) || parentFolderName;
                const entries = extractFolderEntriesFromText(text, isCsv, fileFolderName);

                for (const entry of entries) {
                    if (total >= MAX_SHORTCUTS) {
                        ignored++;
                        continue;
                    }
                    const valid = normalizeShortcut({ name: entry.name, url: entry.url, icon: entry.icon });
                    if (!valid) {
                        ignored++;
                        continue;
                    }
                    const targetFolder = extractCleanName(entry.folderName) || fileFolderName;
                    if (!Object.hasOwn(tree.folders, targetFolder)) tree.folders[targetFolder] = [];
                    if (tree.folders[targetFolder].some(item => item.url === valid.url)) continue;

                    tree.folders[targetFolder].push(valid);
                    added++;
                    total++;
                }
            } catch (error) {
                console.warn('JSON/CSVファイルの解析に失敗:', file.name, error);
                ignored++;
            }
        }
    }

    if (added && writeStoredJSON('myFolderFavoritesTree', tree)) {
        onRender();
        alert(`${added} 件のショートカットを追加しました。` + (ignored ? `\n無効なデータ等 ${ignored} 件を除外しました。` : ''));
    } else if (!added) {
        alert('追加可能なショートカットはありませんでした。' + (ignored ? `\n無効なデータ等 ${ignored} 件を除外しました。` : ''));
    }
    event.target.value = '';
}
