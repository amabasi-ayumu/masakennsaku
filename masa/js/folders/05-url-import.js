'use strict';

// フォルダー一括取り込み
// index.html の順番で読み込むクラシックスクリプト。

// 選択フォルダー内の対応ファイルを一括で読み込む。
async function importUrlFolder(event) {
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

        if (total >= MAX_SHORTCUTS) { ignored++; continue; }

        const pathParts = (file.webkitRelativePath || file.name).split('/');
        const parentFolderName = pathParts.length >= 2
            ? extractCleanName(pathParts[pathParts.length - 2]) || 'URLリスト'
            : 'URLリスト';

        if (isUrlOrWebloc) {
            const extension = lowerName.endsWith('.webloc') ? '.webloc' : '.url';
            if (file.size > MAX_URL_FILE_SIZE) { ignored++; continue; }
            try {
                const url = parseUrlFile(await file.text(), extension);
                if (!url) { ignored++; continue; }
                if (!Object.hasOwn(tree.folders, parentFolderName)) tree.folders[parentFolderName] = [];
                if (tree.folders[parentFolderName].some(item => item.url === url)) continue;
                tree.folders[parentFolderName].push({ name: extractCleanName(file.name) || shortcutDefaultName(url), url });
                added++;
                total++;
            } catch (error) { console.warn('URLファイルの解析に失敗:', file.name, error); ignored++; }
        } else if (isJsonOrCsv) {
            if (file.size > MAX_IMPORT_SIZE) { ignored++; continue; }
            try {
                const text = await file.text();
                const isCsv = lowerName.endsWith('.csv');
                const fileFolderName = extractCleanName(file.name) || parentFolderName;
                const entries = extractFolderEntriesFromText(text, isCsv, fileFolderName);

                for (const entry of entries) {
                    if (total >= MAX_SHORTCUTS) { ignored++; continue; }
                    const valid = normalizeShortcut({ name: entry.name, url: entry.url, icon: entry.icon });
                    if (!valid) { ignored++; continue; }
                    const targetFolder = extractCleanName(entry.folderName) || fileFolderName;
                    if (!Object.hasOwn(tree.folders, targetFolder)) tree.folders[targetFolder] = [];
                    if (tree.folders[targetFolder].some(item => item.url === valid.url)) continue;
                    tree.folders[targetFolder].push(valid);
                    added++;
                    total++;
                }
            } catch (error) { console.warn('JSON/CSVファイルの解析に失敗:', file.name, error); ignored++; }
        }
    }

    if (added && writeStoredJSON('myFolderFavoritesTree', tree)) {
        renderFavorites();
        alert(`${added} 件のショートカットを追加しました。` + (ignored ? `\n無効なデータ等 ${ignored} 件を除外しました。` : ''));
    } else if (!added) {
        alert('追加可能なショートカットはありませんでした。' + (ignored ? `\n無効なデータ等 ${ignored} 件を除外しました。` : ''));
    }
    event.target.value = '';
}
