'use strict';

// IndexedDBフォルダーハンドル管理
// index.html の順番で読み込むクラシックスクリプト。

// IndexedDBを開き、必要ならオブジェクトストアを作る。
function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// 選択フォルダーのハンドルをIndexedDBに保存する。
async function saveDirectoryHandle(handle) {
    try {
        const db = await openDB();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).put(handle, 'htmlFolder');
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch (error) { console.error('フォルダー保存エラー:', error); }
}

// 保存されたフォルダーハンドルを取得する。
async function loadDirectoryHandle() {
    try {
        const db = await openDB();
        const result = await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const request = tx.objectStore(STORE_NAME).get('htmlFolder');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        db.close();
        return result;
    } catch (error) { console.warn('フォルダー復元エラー:', error); return null; }
}

// 保存されたハンドルを削除する。
async function removeDirectoryHandle() {
    try {
        const db = await openDB();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).delete('htmlFolder');
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch (error) { console.warn('フォルダー削除エラー:', error); }
}
