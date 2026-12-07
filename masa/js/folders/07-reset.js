'use strict';

// 左ランチャーリセット
// index.html の順番で読み込むクラシックスクリプト。

// 確認後に左側の登録情報と関連状態をリセットする。
function clearFavorites() {
    if (!confirm('左側に読み込んだリストをすべて消去してリセットしますか？\n（※HTMLフォルダの保存情報もクリアされます）')) return;
    localStorage.removeItem('myFolderFavoritesTree');
    htmlFileHandles = Object.create(null);
    htmlFolderHandleName = '';
    isFolderRestored = false;
    gestureRestoreAttempted = true;
    void removeDirectoryHandle();
    showRestoreButton(false);
    renderFavorites();
}
