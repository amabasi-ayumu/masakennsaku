'use strict';

// フォルダー権限の復元
// index.html の順番で読み込むクラシックスクリプト。

// フォルダー権限復元ボタンの表示を制御する。
function showRestoreButton(visible) {
    document.getElementById('restore-folder-btn').hidden = !visible;
}

// 操作を要求せず、許可済みのフォルダーを復元する。
async function attemptSilentRestore() {
    const handle = await loadDirectoryHandle();
    if (!handle) return;
    try {
        if (await handle.queryPermission({ mode: 'read' }) === 'granted') {
            await processDirectoryHandle(handle);
            isFolderRestored = true;
        } else showRestoreButton(true);
    } catch (error) { console.warn('自動復元エラー:', error); showRestoreButton(true); }
}

// ユーザー操作を契機にフォルダー権限の復元を試みる。
async function attemptGestureRestore() {
    if (isFolderRestored || gestureRestoreAttempted) return;
    const handle = await loadDirectoryHandle();
    if (!handle) return;
    gestureRestoreAttempted = true;
    try {
        const options = { mode: 'read' };
        if ((await handle.queryPermission(options)) !== 'granted') {
            if (await handle.requestPermission(options) !== 'granted') return;
        }
        await processDirectoryHandle(handle);
        isFolderRestored = true;
        showRestoreButton(false);
    } catch (error) { console.warn('復元エラー:', error); }
}

// 復元ボタンからフォルダー復元を行う。
async function forceRestoreHtmlFolder() {
    gestureRestoreAttempted = false;
    await attemptGestureRestore();
}
