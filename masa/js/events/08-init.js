'use strict';

// メイン画面の初期化（最後に読み込む）
// index.html の順番で読み込むクラシックスクリプト。

document.addEventListener('DOMContentLoaded', async () => {
    // HTMLのDOM構築が完了してから、操作イベントを機能ごとに登録する。
    bindSearchEvents();
    bindAppEvents();
    bindFolderEvents();
    bindShortcutEvents();
    bindThemeEvents();
    bindMobileEvents();

    // 初期表示とフォルダー権限の復元。
    if (!window.matchMedia('(max-width: 900px)').matches) {
        document.querySelector('#search-form .search-input').focus({ preventScroll: true });
    }
    applyCustomSettings();
    renderFavorites();
    renderShortcuts();
    await attemptSilentRestore();
});
