'use strict';

// localStorage JSON入出力
// index.html の順番で読み込むクラシックスクリプト。

// localStorageからJSONを読み、破損時は既定値に戻す。
function readStoredJSON(key, fallback) {
    let raw;
    try { raw = localStorage.getItem(key); } catch (error) {
        console.warn('保存データを取得できません:', key, error);
        return fallback;
    }
    if (raw === null) return fallback;
    try { return JSON.parse(raw); } catch (error) {
        console.warn('保存データの形式が不正です:', key, error);
        try {
            const backupKey = key + '__invalid_backup';
            if (localStorage.getItem(backupKey) === null) localStorage.setItem(backupKey, raw);
        } catch { /* 保存容量不足でも画面動作は継続 */ }
        return fallback;
    }
}

// JSONをlocalStorageへ保存し、失敗時には通知する。
function writeStoredJSON(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        console.error('保存処理に失敗:', key, error);
        alert('保存できませんでした。ブラウザーの保存容量・設定を確認してください。');
        return false;
    }
}
