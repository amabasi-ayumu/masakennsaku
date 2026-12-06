/**
 * ============================================================================
 * js/indexeddb.js : IndexedDB によるローカルフォルダーハンドルの永続化
 * ============================================================================
 * 【役割】
 * File System Access API (`showDirectoryPicker`) で取得した `FileSystemDirectoryHandle` は
 * 文字列ではないため LocalStorage に保存できません。
 * このモジュールでは IndexedDB を用いてハンドルオブジェクトをブラウザに保存・復元・削除します。
 */

import { DB_NAME, STORE_NAME } from './config.js';

/**
 * IndexedDB データベースを開きます（初回アクセス時はオブジェクトストアを作成）。
 * @returns {Promise<IDBDatabase>}
 */
function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME);
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * 選択されたディレクトリハンドルを IndexedDB に保存します。
 * @param {FileSystemDirectoryHandle} handle
 * @returns {Promise<void>}
 */
export async function saveDirectoryHandle(handle) {
    try {
        const db = await openDB();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).put(handle, 'htmlFolder');
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch (error) {
        console.error('フォルダー保存エラー:', error);
    }
}

/**
 * IndexedDB に保存されているディレクトリハンドルを取得します。
 * @returns {Promise<FileSystemDirectoryHandle | null>}
 */
export async function loadDirectoryHandle() {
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
    } catch (error) {
        console.warn('フォルダー復元エラー:', error);
        return null;
    }
}

/**
 * IndexedDB からディレクトリハンドルを削除します（リセット時に使用）。
 * @returns {Promise<void>}
 */
export async function removeDirectoryHandle() {
    try {
        const db = await openDB();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).delete('htmlFolder');
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch (error) {
        console.warn('フォルダー削除エラー:', error);
    }
}
