'use strict';

// 画面全体の操作・ストレージ同期イベント
// index.html の順番で読み込むクラシックスクリプト。

document.addEventListener('click', attemptGestureRestore);
document.addEventListener('keydown', attemptGestureRestore);

window.addEventListener('storage', (event) => {
    if ([CUSTOM_SETTINGS_KEY, 'myShortcuts', 'myFolderFavoritesTree', 'myPinnedFolders', 'myTheme'].includes(event.key)) {
        applyCustomSettings();
        renderFavorites();
        renderShortcuts();
    }
});
