'use strict';

// 左側の保存データとピン状態検証
// index.html の順番で読み込むクラシックスクリプト。

// 左フォルダーの保存データを読み、構造を検証する。
function readFolderTree() {
    const stored = readStoredJSON('myFolderFavoritesTree', { folders: {} });
    const folders = Object.create(null);
    if (!isPlainObject(stored) || !isPlainObject(stored.folders)) return { folders };
    let total = 0;
    for (const [rawName, rawItems] of Object.entries(stored.folders)) {
        if (!Array.isArray(rawItems)) continue;
        const folderName = extractCleanName(rawName) || 'URLリスト';
        if (!Object.hasOwn(folders, folderName)) folders[folderName] = [];
        const seen = new Set(folders[folderName].map(item => item.url));
        for (const item of rawItems) {
            const valid = normalizeShortcut(item);
            if (!valid || seen.has(valid.url)) continue;
            folders[folderName].push(valid);
            seen.add(valid.url);
            if (++total >= MAX_SHORTCUTS) return { folders };
        }
    }
    return { folders };
}

// ピン留め状態を読み込む。
function readPinnedFolders() {
    const stored = readStoredJSON('myPinnedFolders', {});
    const pinned = Object.create(null);
    if (!isPlainObject(stored)) return pinned;
    for (const [key, value] of Object.entries(stored)) {
        if (value === true) pinned[key] = true;
    }
    return pinned;
}
