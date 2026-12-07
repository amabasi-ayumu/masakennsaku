'use strict';

// 左フォルダーのバックアップ
// index.html の順番で読み込むクラシックスクリプト。

// 左側の登録情報をJSONまたはCSVとして出力する。
function exportFolders() {
    const tree = readFolderTree();
    const asJson = confirm('左側フォルダーの保存形式を選択してください：\n[OK] → JSON形式 (folders.json)\n[キャンセル] → CSV形式 (folders.csv)');
    if (asJson) {
        const data = JSON.stringify(tree, null, 2);
        downloadTextFile(data, 'folders.json', 'application/json;charset=utf-8');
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

// 左側のJSON/CSVを検証して取り込む。
async function importFolders(event) {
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
            if (total >= MAX_SHORTCUTS) { rejected++; continue; }
            const valid = normalizeShortcut({ name: entry.name, url: entry.url, icon: entry.icon });
            if (!valid) { rejected++; continue; }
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
    } finally { event.target.value = ''; }
}
