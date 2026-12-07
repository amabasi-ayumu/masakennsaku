'use strict';

// 左フォルダーの操作イベント
// index.html の順番で読み込むクラシックスクリプト。

function bindFolderEvents() {
    document.getElementById('select-html-folder-btn').addEventListener('click', selectHtmlFolder);
    document.getElementById('select-html-files-btn').addEventListener('click', () => document.getElementById('html-files-fallback-input').click());
    document.getElementById('html-files-fallback-input').addEventListener('change', importHtmlFiles);
    document.getElementById('restore-folder-btn').addEventListener('click', forceRestoreHtmlFolder);
    document.getElementById('url-folder-input').addEventListener('change', importUrlFolder);
    document.getElementById('add-url-btn').addEventListener('click', () => document.getElementById('url-folder-input').click());

    // 左ランチャーの保存・読込
    document.getElementById('save-folders-btn').addEventListener('click', exportFolders);
    document.getElementById('load-folders-btn').addEventListener('click', () => document.getElementById('import-folders-input').click());
    document.getElementById('import-folders-input').addEventListener('change', importFolders);

    document.getElementById('clear-favorites-btn').addEventListener('click', clearFavorites);
}
