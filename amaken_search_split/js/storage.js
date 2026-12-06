/**
 * ============================================================================
 * js/storage.js : LocalStorage の安全な読み書きとデータ構造の正規化
 * ============================================================================
 * 【役割】
 * - LocalStorage からの JSON 読み込み（破損時の自動バックアップ保護付き）と書き込み
 * - 右ショートカット一覧（myShortcuts）の検証・重複排除付き読み込み
 * - 左フォルダーツリー（myFolderFavoritesTree）の検証・読み込み
 * - ピン留め状態（myPinnedFolders）の読み込み
 * - カスタム設定（amakenCustomSettings）の検証・デフォルト値マージ読み込み
 */

import {
    CUSTOM_SETTINGS_KEY,
    MAX_SHORTCUTS,
    DEFAULT_GOOGLE_APPS,
    DEFAULT_CUSTOM_SETTINGS
} from './config.js';
import { isPlainObject, extractCleanName, sanitizeDisplayLabel } from './utils.js';
import {
    normalizeWebUrl,
    normalizeShortcutUrl,
    normalizeCustomIcon,
    shortcutDefaultName
} from './validator.js';

/**
 * LocalStorage から JSON データを安全に読み込みます。
 * パースに失敗した場合は破損データを `__invalid_backup` に退避し、fallback を返します。
 * @template T
 * @param {string} key - LocalStorage のキー
 * @param {T} fallback - 取得失敗時のデフォルト値
 * @returns {T} パースされたデータまたは fallback
 */
export function readStoredJSON(key, fallback) {
    let raw;
    try {
        raw = localStorage.getItem(key);
    } catch (error) {
        console.warn('保存データを取得できません:', key, error);
        return fallback;
    }
    if (raw === null) return fallback;

    try {
        return JSON.parse(raw);
    } catch (error) {
        console.warn('保存データの形式が不正です:', key, error);
        try {
            const backupKey = key + '__invalid_backup';
            if (localStorage.getItem(backupKey) === null) {
                localStorage.setItem(backupKey, raw);
            }
        } catch {
            // 保存容量不足でも画面動作は継続
        }
        return fallback;
    }
}

/**
 * LocalStorage にデータを JSON 形式で書き込みます。
 * @param {string} key - LocalStorage のキー
 * @param {unknown} value - 保存するデータ
 * @returns {boolean} 保存成功時は true
 */
export function writeStoredJSON(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        console.error('保存処理に失敗:', key, error);
        alert('保存できませんでした。ブラウザーの保存容量・設定を確認してください。');
        return false;
    }
}

/**
 * 1件のショートカットオブジェクトを検証し、正規化された形式に整えます。
 * @param {unknown} item - 未検証のアイテム
 * @returns {{ name: string, url: string, icon?: string } | null}
 */
export function normalizeShortcut(item) {
    if (!isPlainObject(item)) return null;
    const url = normalizeShortcutUrl(item.url);
    if (!url) return null;

    const name = extractCleanName(item.name) || shortcutDefaultName(url);
    const icon = normalizeCustomIcon(item.icon);
    return icon ? { name, url, icon } : { name, url };
}

/**
 * 保存済みの右ショートカット一覧を読み込み、不正データやURL重複を除外して返します。
 * @returns {Array<{ name: string, url: string, icon?: string }>}
 */
export function readShortcuts() {
    const stored = readStoredJSON('myShortcuts', []);
    if (!Array.isArray(stored)) return [];

    const shortcuts = [];
    const seen = new Set();
    for (const item of stored) {
        const valid = normalizeShortcut(item);
        if (!valid || seen.has(valid.url)) continue;
        shortcuts.push(valid);
        seen.add(valid.url);
        if (shortcuts.length >= MAX_SHORTCUTS) break;
    }
    return shortcuts;
}

/**
 * 保存済みの左ランチャー用フォルダーツリーを読み込み、検証して返します。
 * @returns {{ folders: Record<string, Array<{ name: string, url: string, icon?: string }>> }}
 */
export function readFolderTree() {
    const stored = readStoredJSON('myFolderFavoritesTree', { folders: {} });
    const folders = Object.create(null); // プロトタイプ汚染防止のため null プロトタイプを使用

    if (!isPlainObject(stored) || !isPlainObject(stored.folders)) return { folders };

    let total = 0;
    for (const [rawName, rawItems] of Object.entries(stored.folders)) {
        if (!Array.isArray(rawItems)) continue;
        const folderName = extractCleanName(rawName) || 'URLリスト';
        if (!Object.hasOwn(folders, folderName)) folders[folderName] = [];

        const seen = new Set(folders[folderName].map(item => item.url));
        for (const item of rawItems) {
            const valid = normalizeShortcut(item);
            if (!valid || seen.has(valid.url)) continue;
            folders[folderName].push(valid);
            seen.add(valid.url);
            if (++total >= MAX_SHORTCUTS) return { folders };
        }
    }
    return { folders };
}

/**
 * 左ランチャーのフォルダーピン留め状態マップを読み込みます。
 * @returns {Record<string, true>}
 */
export function readPinnedFolders() {
    const stored = readStoredJSON('myPinnedFolders', {});
    const pinned = Object.create(null);
    if (!isPlainObject(stored)) return pinned;

    for (const [key, value] of Object.entries(stored)) {
        if (value === true) pinned[key] = true;
    }
    return pinned;
}

/**
 * カスタマイズ設定（タイトル・ロゴ・検索欄文言・Googleアプリ一覧）を読み込みます。
 * 未設定の項目は DEFAULT_CUSTOM_SETTINGS の値で補完されます。
 * @returns {typeof DEFAULT_CUSTOM_SETTINGS}
 */
export function readCustomSettings() {
    const stored = readStoredJSON(CUSTOM_SETTINGS_KEY, null);
    const base = {
        siteTitle: DEFAULT_CUSTOM_SETTINGS.siteTitle,
        logoText: DEFAULT_CUSTOM_SETTINGS.logoText,
        logoColor: DEFAULT_CUSTOM_SETTINGS.logoColor,
        searchPlaceholder: DEFAULT_CUSTOM_SETTINGS.searchPlaceholder,
        searchButtonText: DEFAULT_CUSTOM_SETTINGS.searchButtonText,
        googleApps: DEFAULT_GOOGLE_APPS.map(app => ({ ...app }))
    };
    if (!isPlainObject(stored)) return base;

    base.siteTitle = sanitizeDisplayLabel(stored.siteTitle, DEFAULT_CUSTOM_SETTINGS.siteTitle, 80);
    base.logoText = sanitizeDisplayLabel(stored.logoText, DEFAULT_CUSTOM_SETTINGS.logoText, 40);
    if (['red', 'blue', 'yellow', 'green'].includes(stored.logoColor)) {
        base.logoColor = stored.logoColor;
    }
    base.searchPlaceholder = sanitizeDisplayLabel(stored.searchPlaceholder, DEFAULT_CUSTOM_SETTINGS.searchPlaceholder, 60);
    base.searchButtonText = sanitizeDisplayLabel(stored.searchButtonText, DEFAULT_CUSTOM_SETTINGS.searchButtonText, 40);

    // Googleアプリ一覧の検証（最大18件）
    if (Array.isArray(stored.googleApps) && stored.googleApps.length > 0) {
        const validApps = [];
        for (const item of stored.googleApps) {
            if (!isPlainObject(item)) continue;
            const url = normalizeWebUrl(item.url, true);
            if (!url) continue;
            const name = sanitizeDisplayLabel(item.name, new URL(url).hostname, 24);
            const icon = normalizeCustomIcon(item.icon);
            validApps.push({ name, url, icon });
            if (validApps.length >= 18) break;
        }
        if (validApps.length > 0) base.googleApps = validApps;
    }
    return base;
}
