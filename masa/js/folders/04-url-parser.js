'use strict';

// URL・JSON・CSVのフォルダー入力解析
// index.html の順番で読み込むクラシックスクリプト。

// URLショートカットファイルからURLを取り出す。
function parseUrlFile(text, extension) {
    let candidate = '';
    if (extension === '.url') {
        candidate = text.match(/^URL\s*=\s*(.*?)\s*$/im)?.[1] || '';
    } else {
        candidate = text.match(/<string>\s*([^<]+?)\s*<\/string>/i)?.[1] || '';
        candidate = candidate.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    }
    return normalizeShortcutUrl(candidate);
}

// JSON/CSVの文字列からフォルダー別の登録項目を抽出する。
function extractFolderEntriesFromText(text, isCsv, fileFolderName = 'URLリスト') {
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

                if (idx === 0) {
                    if (/^(folder|フォルダー|フォルダー名|フォルダ)$/i.test(col0) && /^url$/i.test(col2)) return;
                    if (/^(name|名前|タイトル)$/i.test(col0) && /^url$/i.test(col1)) return;
                }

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
            const folderMap = isPlainObject(data) && isPlainObject(data.folders) ? data.folders : (isPlainObject(data) ? data : null);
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
