'use strict';

// HTMLフォルダー・ファイル選択
// index.html の順番で読み込むクラシックスクリプト。

// フォルダーのHTMLファイルを調べ、左側に反映する。
async function processDirectoryHandle(directory) {
    const handles = Object.create(null);
    for await (const entry of directory.values()) {
        if (entry.kind !== 'file' || !/\.html?$/i.test(entry.name)) continue;
        handles[entry.name] = entry;
    }
    htmlFolderHandleName = directory.name;
    htmlFileHandles = handles;
    renderFavorites();
    if (Object.keys(handles).length === 0) alert('HTMLファイルが見つかりませんでした。');
}

// ファイル選択によるHTML登録を処理する。
function importHtmlFiles(event) {
    const files = Array.from(event.target.files || []).filter(file => /\.html?$/i.test(file.name));
    event.target.value = '';
    if (!files.length) return;
    htmlFileHandles = Object.create(null);
    for (const file of files) {
        htmlFileHandles[file.name] = { getFile: async () => file };
    }
    htmlFolderHandleName = '選択したHTML';
    isFolderRestored = false;
    showRestoreButton(false);
    renderFavorites();
}

// 対応ブラウザーのフォルダー選択機能を呼び出す。
async function selectHtmlFolder() {
    if (typeof window.showDirectoryPicker !== 'function') {
        document.getElementById('html-files-fallback-input').click();
        return;
    }
    try {
        const directory = await window.showDirectoryPicker({ id: 'masaHtmlFolderPicker' });
        await saveDirectoryHandle(directory);
        await processDirectoryHandle(directory);
        isFolderRestored = true;
        showRestoreButton(false);
    } catch (error) {
        if (error.name !== 'AbortError') console.warn('フォルダー選択に失敗:', error);
    }
}
