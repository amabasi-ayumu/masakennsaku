     'use strict';

     // ============================================================================
     //  amasuku.js : 機能別コード案内
     // 01 URL・Steam・アイコン検証  02 名前／JSON・CSV処理  03 保存データの検証
     // 04 Web起動                05 IndexedDB          06 HTMLフォルダー操作
     // 07 HTMLプレビュー         08 フォルダー一括入力    09 左ランチャー描画・編集
     // 10 右ショートカット       11 JSON・CSV入出力     12 イベント・初期化
     // 13 総合カスタマイズ（別窓）
     // ============================================================================

     // IndexedDBおよびlocalStorageの保存キー・入力上限の定数定義
     const DB_NAME = 'MasaSearchDB';
     const STORE_NAME = 'dirHandles';
     const CUSTOM_SETTINGS_KEY = 'amakenCustomSettings';
     const MAX_NAME_LENGTH = 160;
     const MAX_URL_LENGTH = 4096;
     const MAX_ICON_LENGTH = 4096;
     const MAX_SHORTCUTS = 2000;
     const MAX_IMPORT_SIZE = 2 * 1024 * 1024;
     const MAX_URL_FILE_SIZE = 64 * 1024;

     // 9つのドットボタン（Googleアプリ一覧）の初期9項目データ
     const DEFAULT_GOOGLE_APPS = [
         { name: '検索', url: 'https://www.google.co.jp/', icon: 'https://www.google.com/s2/favicons?domain=google.com&sz=64' },
         { name: 'マップ', url: 'https://maps.google.co.jp/', icon: 'https://www.google.com/s2/favicons?domain=maps.google.com&sz=64' },
         { name: 'YouTube', url: 'https://www.youtube.com/', icon: 'https://www.google.com/s2/favicons?domain=youtube.com&sz=64' },
         { name: 'Gmail', url: 'https://mail.google.com/', icon: 'https://www.google.com/s2/favicons?domain=mail.google.com&sz=64' },
         { name: 'ドライブ', url: 'https://drive.google.com/', icon: 'https://www.google.com/s2/favicons?domain=drive.google.com&sz=64' },
         { name: 'カレンダー', url: 'https://calendar.google.com/', icon: 'https://www.google.com/s2/favicons?domain=calendar.google.com&sz=64' },
         { name: '翻訳', url: 'https://translate.google.com/', icon: 'https://www.google.com/s2/favicons?domain=translate.google.com&sz=64' },
         { name: 'フォト', url: 'https://photos.google.com/', icon: 'https://www.google.com/s2/favicons?domain=photos.google.com&sz=64' },
         { name: 'ニュース', url: 'https://news.google.com/', icon: 'https://www.google.com/s2/favicons?domain=news.google.com&sz=64' }
     ];

     // ページ表示設定のデフォルト値
     const DEFAULT_CUSTOM_SETTINGS = {
         siteTitle: 'まさ検索',
         logoText: 'まさ検索',
         logoColor: 'red',
         searchPlaceholder: 'まさ検索',
         searchButtonText: 'まさ検索',
         googleApps: DEFAULT_GOOGLE_APPS
     };

     // 実行時状態管理フラグ（HTMLフォルダー復元状態・ファイルハンドル一覧・別窓参照）
     let isFolderRestored = false;
     let gestureRestoreAttempted = false;
     let htmlFolderHandleName = '';
     let htmlFileHandles = Object.create(null);
     let customizerWindowRef = null;

     // 現在有効にすべきカラーテーマ（dark / light）を判定（手動保存がなければOS設定を参照）
     function getEffectiveTheme() {
         const savedTheme = localStorage.getItem('myTheme');
         if (savedTheme === 'dark' || savedTheme === 'light') return savedTheme;
         return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
     }

     const initialTheme = getEffectiveTheme();
     document.documentElement.setAttribute('data-theme', initialTheme);

     // ============================================================================
     // 01. URLの検証とSteam対応・カスタムアイコン検証
     // ============================================================================
     // 通常のWeb URL（http: / https:）を検証・正規化する（危険なスキームや認証付きURLを除外）
     function normalizeWebUrl(input, allowMissingScheme = false) {
         if (typeof input !== 'string') return null;
         let raw = input.trim();
         if (!raw || raw.length > MAX_URL_LENGTH || /[\u0000-\u001f\u007f\\\s]/.test(raw)) return null;
         if (allowMissingScheme && !/^[a-z][a-z\d+.-]*:/i.test(raw)) {
             if (raw.includes('://')) return null;
             raw = 'https://' + raw;
         }
         try {
             const parsed = new URL(raw);
             if (!['http:', 'https:'].includes(parsed.protocol)) return null;
             if (!parsed.hostname || parsed.username || parsed.password) return null;
             return parsed.href;
         } catch {
             return null;
         }
     }

     // ショートカット用URLを検証・正規化する（http/https に加えて steam:// 起動URLに対応）
     function normalizeShortcutUrl(input, allowMissingScheme = false) {
         if (typeof input !== 'string') return null;
         const raw = input.trim();
         if (raw === 'steam://open/main') return raw;
         const match = /^steam:\/\/(?:rungameid|run)\/([1-9][0-9]{0,9})$/i.exec(raw);
         if (match) return 'steam://rungameid/' + match[1];
         return normalizeWebUrl(raw, allowMissingScheme);
     }

     // カスタムアイコン入力値（Base64画像 / 画像URL / 絵文字・最大4書記素）を検証・無害化する
     function normalizeCustomIcon(input) {
         if (typeof input !== 'string') return '';
         const raw = input.trim();
         if (!raw || raw.length > MAX_ICON_LENGTH) return '';

         if (/^data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[a-z0-9+/=]+$/i.test(raw)) {
             return raw;
         }

         if (/^https?:\/\//i.test(raw) || (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(raw) && !/\s/.test(raw))) {
             const imgUrl = normalizeWebUrl(raw, true);
             return imgUrl || '';
         }

         const sanitized = raw.replace(/["'<>\u0000-\u001f\u007f]/g, '').trim();
         if (!sanitized) return '';
         if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
             const segments = Array.from(new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(sanitized));
             return segments.slice(0, 4).map(s => s.segment).join('');
         }
         return Array.from(sanitized).slice(0, 4).join('');
     }

     function isCustomIconUrl(icon) {
         return typeof icon === 'string' && (/^https?:\/\//i.test(icon) || icon.startsWith('data:image/'));
     }

     function shortcutDefaultName(url) {
         if (url === 'steam://open/main') return 'Steam';
         if (url.startsWith('steam://rungameid/')) return 'Steamゲーム ' + url.split('/').pop();
         return new URL(url).hostname;
     }

     function isSteamShortcut(url) {
         return typeof url === 'string' && url.startsWith('steam://');
     }

     // リンク要素（<a>）にURLと安全なターゲット属性を設定（Webは別タブ、Steamは同一遷移）
     function prepareShortcutLink(anchor, url) {
         anchor.href = url;
         if (!isSteamShortcut(url)) {
             anchor.target = '_blank';
             anchor.rel = 'noopener noreferrer';
         } else {
             anchor.title = 'Steamアプリで開く（確認が表示される場合があります）';
         }
     }

     // ============================================================================
     // 02. 名称整形・共通データ処理（JSON・CSVユーティリティ含む）
     // ============================================================================
     // ファイル名やタイトル文字列から不要なHTMLタグ・属性・パス・拡張子を除去して整形する
     function extractCleanName(rawName) {
         if (rawName === null || rawName === undefined) return '';
         let str = String(rawName);
         try { str = decodeURIComponent(str); } catch { /* 不正な%エンコードは原文を使う */ }
         str = str.replace(/<[^>]*>/g, '');
         str = str.replace(/(?:alt|title|src|href|class|id|style)\s*=\s*["'][^"']*["']/gi, '');
         str = str.replace(/(?:alt|title|src|href|class|id|style)\s*=\s*\S+/gi, '');
         if (str.includes('/') || str.includes('\\')) {
             const parts = str.split(/[/\\]/);
             str = parts[parts.length - 1];
         }
         str = str.split('?')[0].split('#')[0].split('=')[0];
         return str.replace(/["'<>\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').replace(/\.(html|htm|url|webloc|json|csv|php|asp|jsp)$/i, '').trim().slice(0, MAX_NAME_LENGTH);
     }

     function isPlainObject(value) {
         return value !== null && typeof value === 'object' && !Array.isArray(value);
     }

     // localStorageからJSONデータを安全に読み込む（破損データ時はバックアップキーへ退避）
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

     // localStorageへJSONデータを安全に書き込む（容量超過時はアラート通知）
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

     function escapeCsvCell(value) {
         const str = value === null || value === undefined ? '' : String(value);
         if (/[",\r\n]/.test(str)) {
             return '"' + str.replace(/"/g, '""') + '"';
         }
         return str;
     }

     // 2次元配列からExcelでも文字化けしないUTF-8 BOM付きCSV文字列を生成する
     function buildCsvString(rows) {
         return '\uFEFF' + rows.map(row => row.map(escapeCsvCell).join(',')).join('\r\n');
     }

     // CSVテキストをパースして2次元配列に変換する（ダブルクォート囲み・セル内改行対応）
     function parseCsvString(text) {
         const clean = text.replace(/^\uFEFF/, '');
         const rows = [];
         let row = [];
         let cell = '';
         let inQuotes = false;

         for (let i = 0; i < clean.length; i++) {
             const ch = clean[i];
             const next = clean[i + 1];
             if (inQuotes) {
                 if (ch === '"' && next === '"') {
                     cell += '"';
                     i++;
                 } else if (ch === '"') {
                     inQuotes = false;
                 } else {
                     cell += ch;
                 }
             } else {
                 if (ch === '"') {
                     inQuotes = true;
                 } else if (ch === ',') {
                     row.push(cell);
                     cell = '';
                 } else if (ch === '\r' && next === '\n') {
                     row.push(cell);
                     rows.push(row);
                     row = [];
                     cell = '';
                     i++;
                 } else if (ch === '\n' || ch === '\r') {
                     row.push(cell);
                     rows.push(row);
                     row = [];
                     cell = '';
                 } else {
                     cell += ch;
                 }
             }
         }
         if (cell.length > 0 || row.length > 0) {
             row.push(cell);
             rows.push(row);
         }
         return rows.filter(r => r.some(c => c.trim() !== ''));
     }

     // 文字列データをBlob化して指定ファイル名でブラウザからダウンロードさせる
     function downloadTextFile(content, filename, mimeType) {
         const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
         const a = document.createElement('a');
         a.href = url;
         a.download = filename;
         document.body.appendChild(a);
         a.click();
         a.remove();
         setTimeout(() => URL.revokeObjectURL(url), 1000);
     }

     // ============================================================================
     // 03. 保存済みショートカット・フォルダー・カスタム設定の検証
     // ============================================================================
     function normalizeShortcut(item) {
         if (!isPlainObject(item)) return null;
         const url = normalizeShortcutUrl(item.url);
         if (!url) return null;
         const name = extractCleanName(item.name) || shortcutDefaultName(url);
         const icon = normalizeCustomIcon(item.icon);
         return icon ? { name, url, icon } : { name, url };
     }

     // localStorageから右ショートカット一覧を読み込み、重複URLや不正データを除外して返す
     function readShortcuts() {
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

     // localStorageから左ランチャーのフォルダーツリーを読み込み、検証済みオブジェクトを返す
     function readFolderTree() {
         const stored = readStoredJSON('myFolderFavoritesTree', { folders: {} });
         const folders = Object.create(null);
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

     function readPinnedFolders() {
         const stored = readStoredJSON('myPinnedFolders', {});
         const pinned = Object.create(null);
         if (!isPlainObject(stored)) return pinned;
         for (const [key, value] of Object.entries(stored)) {
             if (value === true) pinned[key] = true;
         }
         return pinned;
     }

     function sanitizeDisplayLabel(value, fallback, maxLen = 60) {
         if (typeof value !== 'string') return fallback;
         const cleaned = value.replace(/["'<>\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
         return cleaned || fallback;
     }

     function readCustomSettings() {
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

     // 読み込んだカスタム設定をDOM要素（タイトル・ロゴ・検索窓・Googleアプリメニュー・テーマ）へ反映する
     function applyCustomSettings() {
         const settings = readCustomSettings();
         document.title = settings.siteTitle;

         const logoSpan = document.getElementById('main-logo-text');
         if (logoSpan) {
             logoSpan.textContent = settings.logoText;
             logoSpan.className = settings.logoColor;
         }

         const mainSearchInput = document.getElementById('main-search-input');
         if (mainSearchInput) mainSearchInput.placeholder = settings.searchPlaceholder;

         const headerSearchInput = document.querySelector('#header-search-form .search-input');
         if (headerSearchInput) headerSearchInput.placeholder = settings.searchPlaceholder;

         const mainSearchBtn = document.getElementById('main-search-btn');
         if (mainSearchBtn) mainSearchBtn.textContent = settings.searchButtonText;

         const appGrid = document.getElementById('app-launcher-grid');
         if (appGrid) {
             appGrid.replaceChildren();
             for (const app of settings.googleApps) {
                 const a = document.createElement('a');
                 a.className = 'app-item';
                 a.href = app.url;
                 a.target = '_blank';
                 a.rel = 'noopener noreferrer';

                 const cleanIcon = normalizeCustomIcon(app.icon);
                 if (cleanIcon && !isCustomIconUrl(cleanIcon)) {
                     const glyph = document.createElement('div');
                     glyph.className = 'app-custom-glyph';
                     glyph.textContent = cleanIcon;
                     glyph.setAttribute('aria-hidden', 'true');
                     a.appendChild(glyph);
                 } else {
                     const img = document.createElement('img');
                     img.alt = app.name;
                     const hostname = new URL(app.url).hostname;
                     img.src = cleanIcon || `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
                     img.addEventListener('error', () => {
                         img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
                     }, { once: true });
                     a.appendChild(img);
                 }

                 const span = document.createElement('span');
                 span.className = 'app-label';
                 span.textContent = app.name;
                 a.appendChild(span);
                 appGrid.appendChild(a);
             }
         }

         const currentTheme = getEffectiveTheme();
         document.documentElement.setAttribute('data-theme', currentTheme);
         const themeBtn = document.getElementById('theme-toggle');
         if (themeBtn) updateThemeButtonLabel(currentTheme, themeBtn);
     }

     // ============================================================================
     // 04. Webページを開く
     // ============================================================================
     function openInBackground(url) {
         const safeUrl = normalizeWebUrl(url);
         if (!safeUrl) return;
         window.open(safeUrl, '_blank', 'noopener,noreferrer');
     }

     // ============================================================================
     // 05. IndexedDB：HTMLフォルダーの参照管理
     // ============================================================================
     // IndexedDBデータベースを開く（初回はオブジェクトストアを作成）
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

     // ============================================================================
     // 06. HTMLフォルダーの選択・権限復元
     // ============================================================================
     function showRestoreButton(visible) {
         document.getElementById('restore-folder-btn').hidden = !visible;
     }

     // ページ読み込み時に、すでに読み取り権限が許可されていれば自動復元を試みる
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

     // クリックやキー入力を契機に、フォルダー読み取り権限のダイアログを出して復元する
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

     async function forceRestoreHtmlFolder() {
         gestureRestoreAttempted = false;
         await attemptGestureRestore();
     }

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

     // 「📁 HTMLフォルダー」ボタン押下時の処理（非対応環境ではファイル選択へフォールバック）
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

     // ============================================================================
     // 07. ローカルHTMLの隔離プレビュー
     // ============================================================================
     // ローカルHTMLファイルを新しいタブ内の sandbox 付き iframe で安全に隔離プレビュー表示する
     async function openHTML(entry) {
         const tab = window.open('about:blank', '_blank');
         if (!tab) { alert('新しいタブを開けませんでした。'); return; }
         tab.opener = null;
         try {
             const file = await entry.getFile();
             const blobUrl = URL.createObjectURL(file);
             const doc = tab.document;
             doc.title = 'HTMLプレビュー（隔離表示）';
             doc.body.style.margin = '0';
             const frame = doc.createElement('iframe');
             frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups');
             frame.setAttribute('referrerpolicy', 'no-referrer');
             frame.setAttribute('title', '隔離されたHTMLプレビュー');
             frame.style.cssText = 'display:block;width:100vw;height:100vh;border:0;';
             frame.src = blobUrl;
             doc.body.appendChild(frame);
             frame.addEventListener('load', () => {
                 setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
             }, { once: true });
             frame.addEventListener('error', () => URL.revokeObjectURL(blobUrl), { once: true });
         } catch (error) {
             console.error('HTMLを開けませんでした:', error);
             tab.close();
             alert('ファイルを開けませんでした。');
         }
     }

     // ============================================================================
     // 08. フォルダーからの一括インポート（.url / .webloc / .json / .csv）
     // ============================================================================
     function parseUrlFile(text, extension) {
         let candidate = '';
         if (extension === '.url') {
             candidate = text.match(/^URL\s*=\s*(.*?)\s*$/im)?.[1] || '';
         } else {
             candidate = text.match(/<string>\s*([^<]+?)\s*<\/string>/i)?.[1] || '';
             candidate = candidate.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
         }
         return normalizeShortcutUrl(candidate);
     }

     function extractFolderEntriesFromText(text, isCsv, fileFolderName = 'URLリスト') {
         const entries = [];
         const cleanFileFolder = extractCleanName(fileFolderName) || 'URLリスト';

         if (isCsv) {
             const rows = parseCsvString(text);
             rows.forEach((cols, idx) => {
                 if (cols.length >= 3) {
                     const col0 = cols[0].trim();
                     const col1 = cols[1].trim();
                     const col2 = cols[2].trim();
                     const col3 = (cols[3] || '').trim();

                     if (idx === 0) {
                         if (/^(folder|フォルダー|フォルダー名|フォルダ)$/i.test(col0) && /^url$/i.test(col2)) return;
                         if (/^(name|名前|タイトル)$/i.test(col0) && /^url$/i.test(col1)) return;
                     }

                     if (normalizeShortcutUrl(col1) && !normalizeShortcutUrl(col2)) {
                         entries.push({ folderName: cleanFileFolder, name: col0, url: col1, icon: col2 });
                     } else {
                         entries.push({ folderName: cleanFileFolder, name: col1, url: col2, icon: col3 });
                     }
                 } else if (cols.length === 2) {
                     const nameCol = cols[0].trim();
                     const urlCol = cols[1].trim();
                     if (idx === 0 && /^(name|名前|タイトル)$/i.test(nameCol) && /^url$/i.test(urlCol)) return;
                     entries.push({ folderName: cleanFileFolder, name: nameCol, url: urlCol, icon: '' });
                 }
             });
         } else {
             const data = JSON.parse(text);
             if (Array.isArray(data)) {
                 for (const item of data) {
                     if (isPlainObject(item)) {
                         entries.push({
                             folderName: cleanFileFolder,
                             name: item.name,
                             url: item.url,
                             icon: item.icon || ''
                         });
                     }
                 }
             } else {
                 const folderMap = isPlainObject(data) && isPlainObject(data.folders) ? data.folders : (isPlainObject(data) ? data : null);
                 if (!folderMap) throw new Error('JSON形式が不正です。');
                 for (const items of Object.values(folderMap)) {
                     if (!Array.isArray(items)) continue;
                     for (const item of items) {
                         if (isPlainObject(item)) {
                             entries.push({
                                 folderName: cleanFileFolder,
                                 name: item.name,
                                 url: item.url,
                                 icon: item.icon || ''
                             });
                         }
                     }
                 }
             }
         }
         return entries;
     }

     // 「📁 URLを追加」から選択されたディレクトリ内の .url / .webloc / .json / .csv を一括取込
     async function importUrlFolder(event) {
         const files = event.target.files;
         if (!files || files.length === 0) return;
         const tree = readFolderTree();
         let added = 0;
         let ignored = 0;
         let total = Object.values(tree.folders).reduce((sum, list) => sum + list.length, 0);

         for (const file of files) {
             const lowerName = file.name.toLowerCase();
             const isUrlOrWebloc = lowerName.endsWith('.webloc') || lowerName.endsWith('.url');
             const isJsonOrCsv = lowerName.endsWith('.json') || lowerName.endsWith('.csv');
             if (!isUrlOrWebloc && !isJsonOrCsv) continue;

             if (total >= MAX_SHORTCUTS) { ignored++; continue; }

             const pathParts = (file.webkitRelativePath || file.name).split('/');
             const parentFolderName = pathParts.length >= 2
                 ? extractCleanName(pathParts[pathParts.length - 2]) || 'URLリスト'
                 : 'URLリスト';

             if (isUrlOrWebloc) {
                 const extension = lowerName.endsWith('.webloc') ? '.webloc' : '.url';
                 if (file.size > MAX_URL_FILE_SIZE) { ignored++; continue; }
                 try {
                     const url = parseUrlFile(await file.text(), extension);
                     if (!url) { ignored++; continue; }
                     if (!Object.hasOwn(tree.folders, parentFolderName)) tree.folders[parentFolderName] = [];
                     if (tree.folders[parentFolderName].some(item => item.url === url)) continue;
                     tree.folders[parentFolderName].push({ name: extractCleanName(file.name) || shortcutDefaultName(url), url });
                     added++;
                     total++;
                 } catch (error) { console.warn('URLファイルの解析に失敗:', file.name, error); ignored++; }
             } else if (isJsonOrCsv) {
                 if (file.size > MAX_IMPORT_SIZE) { ignored++; continue; }
                 try {
                     const text = await file.text();
                     const isCsv = lowerName.endsWith('.csv');
                     const fileFolderName = extractCleanName(file.name) || parentFolderName;
                     const entries = extractFolderEntriesFromText(text, isCsv, fileFolderName);

                     for (const entry of entries) {
                         if (total >= MAX_SHORTCUTS) { ignored++; continue; }
                         const valid = normalizeShortcut({ name: entry.name, url: entry.url, icon: entry.icon });
                         if (!valid) { ignored++; continue; }
                         const targetFolder = extractCleanName(entry.folderName) || fileFolderName;
                         if (!Object.hasOwn(tree.folders, targetFolder)) tree.folders[targetFolder] = [];
                         if (tree.folders[targetFolder].some(item => item.url === valid.url)) continue;
                         tree.folders[targetFolder].push(valid);
                         added++;
                         total++;
                     }
                 } catch (error) { console.warn('JSON/CSVファイルの解析に失敗:', file.name, error); ignored++; }
             }
         }

         if (added && writeStoredJSON('myFolderFavoritesTree', tree)) {
             renderFavorites();
             alert(`${added} 件のショートカットを追加しました。` + (ignored ? `\n無効なデータ等 ${ignored} 件を除外しました。` : ''));
         } else if (!added) {
             alert('追加可能なショートカットはありませんでした。' + (ignored ? `\n無効なデータ等 ${ignored} 件を除外しました。` : ''));
         }
         event.target.value = '';
     }

     // ============================================================================
     // 09. 左ランチャーの画面生成・入れ替え・アイコンカスタマイズ
     // ============================================================================
     function createFolderHeader(titleText, column) {
         const header = document.createElement('div');
         header.className = 'folder-title';
         const inner = document.createElement('div');
         inner.className = 'folder-title-inner';
         const label = document.createElement('span');
         label.append(document.createTextNode('📁 '));
         const title = document.createElement('span');
         title.className = 'title-text';
         title.textContent = titleText;
         label.appendChild(title);
         const pinButton = document.createElement('button');
         pinButton.type = 'button';
         pinButton.className = 'pin-btn';
         pinButton.title = 'フォルダーを固定 / 解除';
         const pinned = readPinnedFolders();
         if (Object.hasOwn(pinned, titleText)) {
             pinButton.textContent = '📌';
             column.classList.add('pinned');
         } else pinButton.textContent = '📍';
         pinButton.addEventListener('click', event => {
             event.stopPropagation();
             const next = readPinnedFolders();
             if (column.classList.contains('pinned')) {
                 column.classList.remove('pinned');
                 delete next[titleText];
                 pinButton.textContent = '📍';
             } else {
                 column.classList.add('pinned');
                 next[titleText] = true;
                 pinButton.textContent = '📌';
             }
             writeStoredJSON('myPinnedFolders', next);
         });
         const expandButton = document.createElement('button');
         expandButton.type = 'button';
         expandButton.className = 'folder-expand-btn';
         expandButton.textContent = '開く';
         expandButton.setAttribute('aria-expanded', 'false');
         expandButton.setAttribute('aria-label', titleText + 'を開く');
         expandButton.addEventListener('click', () => {
             const open = column.classList.toggle('mobile-expanded');
             expandButton.setAttribute('aria-expanded', String(open));
             expandButton.setAttribute('aria-label', titleText + (open ? 'を閉じる' : 'を開く'));
             expandButton.textContent = open ? '閉じる' : '開く';
         });
         inner.append(label, pinButton, expandButton);
         header.appendChild(inner);
         return header;
     }

     function makeDefaultFavicon(url, size, holder) {
         if (isSteamShortcut(url)) {
             holder.textContent = '🎮';
             holder.setAttribute('aria-hidden', 'true');
             return holder;
         }
         const img = document.createElement('img');
         img.alt = '';
         const hostname = new URL(url).hostname;
         img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=${size}`;
         img.addEventListener('error', () => { img.hidden = true; }, { once: true });
         holder.appendChild(img);
         return holder;
     }

     function makeIcon(url, size, customIcon = '') {
         const holder = document.createElement('div');
         holder.className = size === 32 ? 'icon-wrapper' : 'shortcut-icon';
         const cleanIcon = normalizeCustomIcon(customIcon);

         if (cleanIcon) {
             if (isCustomIconUrl(cleanIcon)) {
                 const img = document.createElement('img');
                 img.alt = '';
                 img.src = cleanIcon;
                 img.addEventListener('error', () => {
                     img.remove();
                     makeDefaultFavicon(url, size, holder);
                 }, { once: true });
                 holder.appendChild(img);
             } else {
                 const glyph = document.createElement('span');
                 glyph.className = 'shortcut-custom-glyph';
                 glyph.textContent = cleanIcon;
                 glyph.setAttribute('aria-hidden', 'true');
                 holder.appendChild(glyph);
             }
             return holder;
         }

         return makeDefaultFavicon(url, size, holder);
     }

     // 左ランチャーの現在展開中（モバイル用）フォルダー名を記録して再描画後も維持する
     function getExpandedMobileFolders() {
         const expanded = new Set();
         document.querySelectorAll('#launcher-content .folder-col.mobile-expanded .title-text').forEach(el => {
             if (el.textContent) expanded.add(el.textContent);
         });
         return expanded;
     }

     // 左ランチャー内のアイテムアイコンを変更する
     function editFolderFavoriteIcon(event, folderName, index) {
         event.preventDefault();
         event.stopPropagation();
         const tree = readFolderTree();
         const items = tree.folders[folderName];
         const target = items && items[index];
         if (!target) return;

         const current = target.icon || '';
         const input = prompt(
             `「${target.name}」のアイコンを設定:\n` +
             `・絵文字や文字（例: 📺, 🛒, ★）\n` +
             `・画像のURL（例: https://example.com/icon.png）\n` +
             `※空欄にしてOKを押すと標準アイコンに戻ります。`,
             current
         );
         if (input === null) return;

         const trimmed = input.trim();
         if (!trimmed) {
             delete target.icon;
         } else {
             const validIcon = normalizeCustomIcon(trimmed);
             if (!validIcon) {
                 alert('アイコンの入力内容が無効です。絵文字・短い文字、または有効な画像URLを入力してください。');
                 return;
             }
             target.icon = validIcon;
         }

         if (writeStoredJSON('myFolderFavoritesTree', tree)) renderFavorites();
     }

     // 左ランチャー内のアイテムの並び順を上下に入れ替える
     function moveFolderFavorite(event, folderName, index, direction) {
         event.preventDefault();
         event.stopPropagation();
         const tree = readFolderTree();
         const items = tree.folders[folderName];
         if (!items) return;
         const target = index + direction;
         if (target < 0 || target >= items.length) return;
         const item = items.splice(index, 1)[0];
         items.splice(target, 0, item);
         if (writeStoredJSON('myFolderFavoritesTree', tree)) renderFavorites();
     }

     // 左ランチャー内のアイテムを削除する
     function deleteFolderFavorite(event, folderName, index) {
         event.preventDefault();
         event.stopPropagation();
         if (!confirm('フォルダー内のこのリンクを削除しますか？')) return;
         const tree = readFolderTree();
         const items = tree.folders[folderName];
         if (!items) return;
         items.splice(index, 1);
         if (items.length === 0) {
             delete tree.folders[folderName];
             const pinned = readPinnedFolders();
             if (Object.hasOwn(pinned, folderName)) {
                 delete pinned[folderName];
                 writeStoredJSON('myPinnedFolders', pinned);
             }
         }
         if (writeStoredJSON('myFolderFavoritesTree', tree)) renderFavorites();
     }

     // 左ランチャー全体（HTMLファイル群＋保存済みURLフォルダー群）を再描画する
     function renderFavorites() {
         const expandedFolders = getExpandedMobileFolders();
         const content = document.getElementById('launcher-content');
         content.replaceChildren();
         let count = 0;
         if (Object.keys(htmlFileHandles).length > 0) {
             count++;
             const col = document.createElement('div');
             col.className = 'folder-col';
             const htmlTitle = extractCleanName(htmlFolderHandleName);
             col.appendChild(createFolderHeader(htmlTitle, col));
             if (expandedFolders.has(htmlTitle)) {
                 col.classList.add('mobile-expanded');
                 const expBtn = col.querySelector('.folder-expand-btn');
                 if (expBtn) {
                     expBtn.setAttribute('aria-expanded', 'true');
                     expBtn.textContent = '閉じる';
                 }
             }
             for (const [name, entry] of Object.entries(htmlFileHandles)) {
                 const a = document.createElement('a');
                 a.className = 'dock-btn html-file-link';
                 a.href = '#';
                 a.addEventListener('click', event => { event.preventDefault(); openHTML(entry); });
                 const wrapper = document.createElement('div');
                 wrapper.className = 'icon-wrapper';
                 const img = document.createElement('img');
                 img.alt = '';
                 img.src = 'data:image/svg+xml;charset=UTF-8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%239aa0a6"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" /></svg>';
                 wrapper.appendChild(img);
                 const span = document.createElement('span');
                 span.className = 'text';
                 span.textContent = extractCleanName(name);
                 a.append(wrapper, span);
                 col.appendChild(a);
             }
             content.appendChild(col);
         }
         const tree = readFolderTree();
         for (const [folderName, items] of Object.entries(tree.folders)) {
             if (!items.length) continue;
             count++;
             const col = document.createElement('div');
             col.className = 'folder-col';
             const cleanFolder = extractCleanName(folderName);
             col.appendChild(createFolderHeader(cleanFolder, col));
             if (expandedFolders.has(cleanFolder)) {
                 col.classList.add('mobile-expanded');
                 const expBtn = col.querySelector('.folder-expand-btn');
                 if (expBtn) {
                     expBtn.setAttribute('aria-expanded', 'true');
                     expBtn.textContent = '閉じる';
                 }
             }
             items.forEach((favorite, index) => {
                 const a = document.createElement('a');
                 a.className = 'dock-btn';
                 prepareShortcutLink(a, favorite.url);
                 const cleanItemName = extractCleanName(favorite.name);
                 const span = document.createElement('span');
                 span.className = 'text';
                 span.textContent = cleanItemName;
                 a.append(makeIcon(favorite.url, 32, favorite.icon), span);

                 const controls = document.createElement('div');
                 controls.className = 'shortcut-controls';
                 for (const [label, title, className, action] of [
                     ['✎', 'アイコン変更', 'ctrl-btn edit-icon-btn', event => editFolderFavoriteIcon(event, folderName, index)],
                     ['▲', '上へ移動', 'ctrl-btn' + (index === 0 ? ' disabled' : ''), event => moveFolderFavorite(event, folderName, index, -1)],
                     ['▼', '下へ移動', 'ctrl-btn' + (index === items.length - 1 ? ' disabled' : ''), event => moveFolderFavorite(event, folderName, index, 1)],
                     ['×', '削除', 'ctrl-btn del-btn', event => deleteFolderFavorite(event, folderName, index)]
                 ]) {
                     const button = document.createElement('button');
                     button.type = 'button';
                     button.className = className;
                     button.textContent = label;
                     button.title = title;
                     button.setAttribute('aria-label', cleanItemName + '：' + title);
                     button.disabled = className.includes('disabled');
                     button.addEventListener('click', action);
                     controls.appendChild(button);
                 }

                 const row = document.createElement('div');
                 row.className = 'dock-row';
                 row.append(a, controls);
                 col.appendChild(row);
             });
             content.appendChild(col);
         }
         if (!count) {
             const col = document.createElement('div');
             col.className = 'folder-col';
             const label = document.createElement('div');
             label.className = 'folder-title';
             label.textContent = '📁';
             col.appendChild(label);
             content.appendChild(col);
         }
     }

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

     // ============================================================================
     // 10. 右ショートカットの表示・編集・アイコンカスタマイズ
     // ============================================================================
     // 右サイドバーのショートカット一覧と操作ボタン（✎ / ▲ / ▼ / ×）を再描画する
     function renderShortcuts() {
         const container = document.getElementById('shortcut-list');
         container.replaceChildren();
         const shortcuts = readShortcuts();
         shortcuts.forEach((sc, index) => {
             const a = document.createElement('a');
             a.className = 'shortcut';
             prepareShortcutLink(a, sc.url);
             const span = document.createElement('span');
             span.className = 'text';
             span.textContent = sc.name;
             const controls = document.createElement('div');
             controls.className = 'shortcut-controls';
             for (const [label, title, className, action] of [
                 ['✎', 'アイコン変更', 'ctrl-btn edit-icon-btn', event => editShortcutIcon(event, index)],
                 ['▲', '上へ移動', 'ctrl-btn' + (index === 0 ? ' disabled' : ''), event => moveShortcut(event, index, -1)],
                 ['▼', '下へ移動', 'ctrl-btn' + (index === shortcuts.length - 1 ? ' disabled' : ''), event => moveShortcut(event, index, 1)],
                 ['×', '削除', 'ctrl-btn del-btn', event => deleteShortcut(event, index)]
             ]) {
                 const button = document.createElement('button');
                 button.type = 'button';
                 button.className = className;
                 button.textContent = label;
                 button.title = title;
                 button.setAttribute('aria-label', sc.name + '：' + title);
                 button.disabled = className.includes('disabled');
                 button.addEventListener('click', action);
                 controls.appendChild(button);
             }
             a.append(makeIcon(sc.url, 64, sc.icon), span);
             const row = document.createElement('div');
             row.className = 'shortcut-row';
             row.append(a, controls);
             container.appendChild(row);
         });
     }

     function editShortcutIcon(event, index) {
         event.preventDefault();
         event.stopPropagation();
         const shortcuts = readShortcuts();
         const target = shortcuts[index];
         if (!target) return;

         const current = target.icon || '';
         const input = prompt(
             `「${target.name}」のアイコンを設定:\n` +
             `・絵文字や文字（例: 📺, 🛒, ★）\n` +
             `・画像のURL（例: https://example.com/icon.png）\n` +
             `※空欄にしてOKを押すと標準アイコンに戻ります。`,
             current
         );
         if (input === null) return;

         const trimmed = input.trim();
         if (!trimmed) {
             delete target.icon;
         } else {
             const validIcon = normalizeCustomIcon(trimmed);
             if (!validIcon) {
                 alert('アイコンの入力内容が無効です。絵文字・短い文字、または有効な画像URLを入力してください。');
                 return;
             }
             target.icon = validIcon;
         }

         if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
     }

     function moveShortcut(event, index, direction) {
         event.preventDefault();
         event.stopPropagation();
         const shortcuts = readShortcuts();
         const target = index + direction;
         if (target < 0 || target >= shortcuts.length) return;
         const item = shortcuts.splice(index, 1)[0];
         shortcuts.splice(target, 0, item);
         if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
     }

     function deleteShortcut(event, index) {
         event.preventDefault();
         event.stopPropagation();
         if (!confirm('このショートカットを削除しますか？')) return;
         const shortcuts = readShortcuts();
         shortcuts.splice(index, 1);
         if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
     }

     function addShortcut() {
         const name = prompt('ショートカットの名前を入力:\n（例: Yahoo!ニュース）');
         if (!name) return;
         const rawUrl = prompt('URLを入力:\n（例: https://news.yahoo.co.jp）\nSteamゲーム: steam://rungameid/123456\nSteam本体: steam://open/main');
         if (!rawUrl) return;
         const url = normalizeShortcutUrl(rawUrl, true);
         if (!url) { alert('URLが無効です。http(s) URL、または指定形式のSteam起動URLのみ使用できます。'); return; }
         const shortcuts = readShortcuts();
         if (shortcuts.length >= MAX_SHORTCUTS) { alert('登録数の上限に達しました。'); return; }
         if (shortcuts.some(item => item.url === url)) { alert('同じURLは登録済みです。'); return; }

         const rawIcon = prompt('アイコンをカスタマイズする場合は入力（空欄で自動アイコン）:\n（例: 📰 や https://example.com/icon.png）', '');
         if (rawIcon === null) return;
         const customIcon = normalizeCustomIcon(rawIcon);
         const newEntry = { name: extractCleanName(name) || shortcutDefaultName(url), url };
         if (customIcon) newEntry.icon = customIcon;

         shortcuts.push(newEntry);
         if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
     }

     // ============================================================================
     // 11. バックアップ・復元（右ショートカット & 左ランチャー JSON / CSV）
     // ============================================================================
     // 11-1. 左右共通の保存形式選択（画面表示とファイル出力を分離）
     // 左右共通の保存形式選択モーダルダイアログ（JSON / CSV / キャンセル）を初期化する
     function setupSaveFormatDialog() {
         const dialog = document.getElementById('save-format-dialog');
         const title = document.getElementById('save-format-title');
         let target = null;

         // 保存対象を選択してから、共通のダイアログを表示する。
         function openSaveFormatDialog(scope) {
             target = scope;
             title.textContent = scope === 'folders'
                 ? '左フォルダーの保存形式'
                 : '右ショートカットの保存形式';
             if (!dialog.open) dialog.showModal();
         }

         // 選択した形式でのみ保存を実行する。
         function saveSelectedFormat(format) {
             const selected = target;
             target = null;
             dialog.close();
             if (selected === 'folders') exportFolders(format);
             if (selected === 'shortcuts') exportShortcuts(format);
         }

         document.getElementById('save-folders-btn').addEventListener('click', () => openSaveFormatDialog('folders'));
         document.getElementById('save-shortcuts-btn').addEventListener('click', () => openSaveFormatDialog('shortcuts'));
         document.getElementById('save-format-json').addEventListener('click', () => saveSelectedFormat('json'));
         document.getElementById('save-format-csv').addEventListener('click', () => saveSelectedFormat('csv'));

         // キャンセル・Escキーは保存処理を呼び出さない。
         document.getElementById('save-format-cancel').addEventListener('click', () => {
             target = null;
             dialog.close();
         });
         dialog.addEventListener('cancel', () => { target = null; });
     }

     // 11-2. 右ショートカットのファイル出力
     function exportShortcuts(format) {
         // 保存形式が指定されていない場合は、何も保存しない。
         if (format !== 'json' && format !== 'csv') return;
         const shortcuts = readShortcuts();
         if (format === 'json') {
             const exported = shortcuts.map(item => {
                 const entry = { name: item.name, url: item.url };
                 if (item.icon) entry.icon = item.icon;
                 return entry;
             });
             const data = JSON.stringify(exported, null, 2);
             downloadTextFile(data, 'shortcuts.json', 'application/json;charset=utf-8');
         } else {
             const rows = [['名前', 'URL', 'アイコン'], ...shortcuts.map(item => [item.name, item.url, item.icon || ''])];
             downloadTextFile(buildCsvString(rows), 'shortcuts.csv', 'text/csv;charset=utf-8');
         }
     }

     async function importShortcuts(event) {
         const file = event.target.files?.[0];
         if (!file) return;
         try {
             if (file.size > MAX_IMPORT_SIZE) throw new Error('ファイルが大きすぎます。');
             const text = await file.text();
             const isCsv = file.name.toLowerCase().endsWith('.csv') || (!text.trim().startsWith('[') && !text.trim().startsWith('{'));
             let candidates = [];

             if (isCsv) {
                 const rows = parseCsvString(text);
                 rows.forEach((cols, idx) => {
                     if (cols.length < 2) return;
                     const nameCol = cols[0].trim();
                     const urlCol = cols[1].trim();
                     const iconCol = (cols[2] || '').trim();
                     if (idx === 0 && /^(name|名前|タイトル)$/i.test(nameCol) && /^url$/i.test(urlCol)) return;
                     candidates.push({ name: nameCol, url: urlCol, icon: iconCol });
                 });
             } else {
                 const data = JSON.parse(text);
                 if (!Array.isArray(data)) throw new Error('JSON配列ではありません。');
                 candidates = data;
             }

             const shortcuts = readShortcuts();
             const indexByUrl = new Map(shortcuts.map((item, idx) => [item.url, idx]));
             let added = 0;
             let updated = 0;
             let rejected = 0;
             for (const item of candidates) {
                 if (shortcuts.length >= MAX_SHORTCUTS && !indexByUrl.has(item?.url)) { rejected++; continue; }
                 const valid = normalizeShortcut(item);
                 if (!valid) { rejected++; continue; }
                 if (indexByUrl.has(valid.url)) {
                     const existingIdx = indexByUrl.get(valid.url);
                     if (valid.icon && shortcuts[existingIdx].icon !== valid.icon) {
                         shortcuts[existingIdx].icon = valid.icon;
                         updated++;
                     }
                     continue;
                 }
                 indexByUrl.set(valid.url, shortcuts.length);
                 shortcuts.push(valid);
                 added++;
             }
             if (writeStoredJSON('myShortcuts', shortcuts)) {
                 renderShortcuts();
                 const messages = [`${added} 件のショートカットを追加（結合）しました。`];
                 if (updated) messages.push(`${updated} 件のアイコン設定を更新しました。`);
                 if (rejected) messages.push(`不正なデータ等 ${rejected} 件を除外しました。`);
                 alert(messages.join('\n'));
             }
         } catch (error) {
             console.warn('読込エラー:', error);
             alert('ファイルの読み込みに失敗しました。JSON/CSV形式・サイズを確認してください。');
         } finally { event.target.value = ''; }
     }

     // 11-3. 左フォルダーのファイル出力
     function exportFolders(format) {
         // 保存形式が指定されていない場合は、何も保存しない。
         if (format !== 'json' && format !== 'csv') return;
         const tree = readFolderTree();
         if (format === 'json') {
             const data = JSON.stringify(tree, null, 2);
             downloadTextFile(data, 'folders.json', 'application/json;charset=utf-8');
         } else {
             const rows = [['フォルダー名', '名前', 'URL', 'アイコン']];
             for (const [folderName, items] of Object.entries(tree.folders)) {
                 for (const item of items) {
                     rows.push([folderName, item.name, item.url, item.icon || '']);
                 }
             }
             downloadTextFile(buildCsvString(rows), 'folders.csv', 'text/csv;charset=utf-8');
         }
     }

     async function importFolders(event) {
         const file = event.target.files?.[0];
         if (!file) return;
         try {
             if (file.size > MAX_IMPORT_SIZE) throw new Error('ファイルが大きすぎます。');
             const text = await file.text();
             const isCsv = file.name.toLowerCase().endsWith('.csv') || (!text.trim().startsWith('{') && !text.trim().startsWith('['));
             const folderNameFromFile = extractCleanName(file.name) || 'URLリスト';
             const entries = extractFolderEntriesFromText(text, isCsv, folderNameFromFile);

             const tree = readFolderTree();
             let total = Object.values(tree.folders).reduce((sum, list) => sum + list.length, 0);
             let added = 0;
             let rejected = 0;

             for (const entry of entries) {
                 if (total >= MAX_SHORTCUTS) { rejected++; continue; }
                 const valid = normalizeShortcut({ name: entry.name, url: entry.url, icon: entry.icon });
                 if (!valid) { rejected++; continue; }
                 const folderName = extractCleanName(entry.folderName) || folderNameFromFile;
                 if (!Object.hasOwn(tree.folders, folderName)) tree.folders[folderName] = [];
                 if (tree.folders[folderName].some(item => item.url === valid.url)) continue;
                 tree.folders[folderName].push(valid);
                 added++;
                 total++;
             }

             if (writeStoredJSON('myFolderFavoritesTree', tree)) {
                 renderFavorites();
                 alert(`フォルダー「${folderNameFromFile}」に ${added} 件のURLを追加しました。` + (rejected ? `\n不正なデータ等 ${rejected} 件を除外しました。` : ''));
             }
         } catch (error) {
             console.warn('左側読込エラー:', error);
             alert('ファイルの読み込みに失敗しました。JSON/CSV形式・サイズを確認してください。');
         } finally { event.target.value = ''; }
     }

     function positionAppMenu() {
         const menu = document.getElementById('app-launcher-menu');
         const btn = document.getElementById('app-launcher-btn');
         if (!menu || !btn || !menu.classList.contains('is-open')) return;

         const rect = btn.getBoundingClientRect();
         const menuWidth = menu.offsetWidth || 280;
         const margin = 10;
         const btnCenterX = rect.left + (rect.width / 2);
         let left = btnCenterX - (menuWidth / 2);
         left = Math.max(margin, Math.min(left, window.innerWidth - menuWidth - margin));

         menu.style.left = left + 'px';
         menu.style.right = 'auto';
         menu.style.top = (rect.bottom + 10) + 'px';

         const arrowOffset = Math.max(18, Math.min(btnCenterX - left, menuWidth - 18));
         menu.style.setProperty('--arrow-left', arrowOffset + 'px');
     }

     function setAppMenuState(open) {
         const menu = document.getElementById('app-launcher-menu');
         const btn = document.getElementById('app-launcher-btn');
         if (!menu) return;

         menu.classList.toggle('is-open', open);
         if (btn) btn.setAttribute('aria-expanded', String(open));
         if (open) positionAppMenu();
     }

     function toggleAppMenu(event) {
         event.stopPropagation();
         const menu = document.getElementById('app-launcher-menu');
         if (!menu) return;
         setAppMenuState(!menu.classList.contains('is-open'));
     }

     document.addEventListener('click', (event) => {
         const menu = document.getElementById('app-launcher-menu');
         const btn = document.getElementById('app-launcher-btn');
         if (menu && menu.classList.contains('is-open') && !menu.contains(event.target) && (!btn || !btn.contains(event.target))) {
             setAppMenuState(false);
         }
     });

     window.addEventListener('resize', positionAppMenu);

     function updateThemeButtonLabel(theme, button) {
         const isMobile = window.matchMedia('(max-width: 900px)').matches;
         if (isMobile) {
             button.textContent = theme === 'dark' ? '☀️ 明るいテーマ' : '🌙 暗いテーマ';
         } else {
             button.textContent = theme === 'dark' ? '☀️' : '🌙';
         }
     }

     // ============================================================================
     // 13. 総合カスタマイズページ（別ウィンドウで開いて一括編集＆リアルタイム反映）
     // ============================================================================
     // 「⚙ 総合カスタマイズ」ボタン押下時に別ウィンドウを開き、<template>からUIを構築する
     function openCustomizerWindow() {
         if (customizerWindowRef && !customizerWindowRef.closed) {
             customizerWindowRef.focus();
             return;
         }

         const popup = window.open('about:blank', 'AmakenCustomizerWindow', 'width=980,height=780,resizable=yes,scrollbars=yes');
         if (!popup) {
             alert('別ウィンドウを開けませんでした。ブラウザーのポップアップブロック設定を許可してください。');
             return;
         }
         customizerWindowRef = popup;

         // 13-1. 親画面のテンプレートから別ウィンドウのHTMLを組み立てる。
         // HTMLをJavaScriptの文字列として書き出さない。
         const doc = popup.document;
         const template = document.getElementById('customizer-template');
         const styleTemplate = document.getElementById('customizer-style-template');

         // 13-2. 別ウィンドウの基本設定と専用CSSを構築する。
         doc.documentElement.lang = 'ja';
         const charset = doc.createElement('meta');
         charset.setAttribute('charset', 'UTF-8');
         const viewport = doc.createElement('meta');
         viewport.name = 'viewport';
         viewport.content = 'width=device-width, initial-scale=1.0';
         const title = doc.createElement('title');
         title.textContent = '総合カスタマイズ - まさ検索';
         doc.head.replaceChildren(charset, viewport, title, doc.importNode(styleTemplate.content, true));

         // 13-3. HTMLをDOMとして複製する。元画面には表示されない。
         doc.body.replaceChildren(doc.importNode(template.content, true));

         initCustomizerPopup(popup);
     }

     // 別ウィンドウ内の全フォーム・タブ・エディタリスト・保存ボタンのイベントを初期化する
     function initCustomizerPopup(popup) {
         const doc = popup.document;
         const notifyParent = () => {
             applyCustomSettings();
             renderFavorites();
             renderShortcuts();
             const badge = doc.getElementById('sync-status');
             if (badge) {
                 badge.textContent = '✔ 保存・反映済み (' + new Date().toLocaleTimeString('ja-JP') + ')';
             }
         };

         const syncPopupTheme = () => {
             doc.documentElement.setAttribute('data-theme', getEffectiveTheme());
         };
         syncPopupTheme();

         // タブ切り替え
         doc.querySelectorAll('.tab-btn').forEach(btn => {
             btn.addEventListener('click', () => {
                 doc.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                 doc.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
                 btn.classList.add('active');
                 const target = doc.getElementById('panel-' + btn.dataset.tab);
                 if (target) target.classList.add('active');
             });
         });

         // 1. 基本・テーマの初期値反映
         const settings = readCustomSettings();
         const siteTitleInput = doc.getElementById('cfg-site-title');
         const logoTextInput = doc.getElementById('cfg-logo-text');
         const logoColorSelect = doc.getElementById('cfg-logo-color');
         const placeholderInput = doc.getElementById('cfg-placeholder');
         const btnTextInput = doc.getElementById('cfg-btn-text');
         const themeSelect = doc.getElementById('cfg-theme');

         siteTitleInput.value = settings.siteTitle;
         logoTextInput.value = settings.logoText;
         logoColorSelect.value = settings.logoColor;
         placeholderInput.value = settings.searchPlaceholder;
         btnTextInput.value = settings.searchButtonText;
         const storedThemePref = localStorage.getItem('myTheme');
         themeSelect.value = (storedThemePref === 'dark' || storedThemePref === 'light') ? storedThemePref : 'auto';

         const saveGeneral = () => {
             const current = readCustomSettings();
             current.siteTitle = sanitizeDisplayLabel(siteTitleInput.value, DEFAULT_CUSTOM_SETTINGS.siteTitle, 80);
             current.logoText = sanitizeDisplayLabel(logoTextInput.value, DEFAULT_CUSTOM_SETTINGS.logoText, 40);
             current.logoColor = ['red', 'blue', 'yellow', 'green'].includes(logoColorSelect.value) ? logoColorSelect.value : 'red';
             current.searchPlaceholder = sanitizeDisplayLabel(placeholderInput.value, DEFAULT_CUSTOM_SETTINGS.searchPlaceholder, 60);
             current.searchButtonText = sanitizeDisplayLabel(btnTextInput.value, DEFAULT_CUSTOM_SETTINGS.searchButtonText, 40);

             if (themeSelect.value === 'auto') {
                 localStorage.removeItem('myTheme');
             } else {
                 localStorage.setItem('myTheme', themeSelect.value);
             }
             syncPopupTheme();
             writeStoredJSON(CUSTOM_SETTINGS_KEY, current);
             notifyParent();
         };

         [siteTitleInput, logoTextInput, placeholderInput, btnTextInput].forEach(el => el.addEventListener('input', saveGeneral));
         [logoColorSelect, themeSelect].forEach(el => el.addEventListener('change', saveGeneral));

         // アイコンプレビュー更新用ヘルパー
         function updatePreviewBox(box, url, iconVal) {
             box.replaceChildren();
             const cleanIcon = normalizeCustomIcon(iconVal);
             if (cleanIcon && !isCustomIconUrl(cleanIcon)) {
                 box.textContent = cleanIcon;
                 return;
             }
             const img = doc.createElement('img');
             img.alt = '';
             if (cleanIcon && isCustomIconUrl(cleanIcon)) {
                 img.src = cleanIcon;
             } else {
                 const validUrl = normalizeShortcutUrl(url, true);
                 if (validUrl && isSteamShortcut(validUrl)) {
                     box.textContent = '🎮';
                     return;
                 }
                 if (validUrl) {
                     img.src = 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(new URL(validUrl).hostname) + '&sz=64';
                 } else {
                     box.textContent = '🌐';
                     return;
                 }
             }
             img.addEventListener('error', () => { box.textContent = '🌐'; }, { once: true });
             box.appendChild(img);
         }

         // 2. 右ショートカットエディタ
         let editShortcuts = readShortcuts();
         const scListEl = doc.getElementById('sc-editor-list');

         function saveShortcutsFromEditor() {
             const cleaned = [];
             const seen = new Set();
             for (const item of editShortcuts) {
                 const url = normalizeShortcutUrl(item.url, true);
                 if (!url || seen.has(url)) continue;
                 seen.add(url);
                 const name = extractCleanName(item.name) || shortcutDefaultName(url);
                 const icon = normalizeCustomIcon(item.icon || '');
                 cleaned.push(icon ? { name, url, icon } : { name, url });
             }
             writeStoredJSON('myShortcuts', cleaned);
             notifyParent();
         }

         function renderShortcutEditor() {
             scListEl.replaceChildren();
             editShortcuts.forEach((sc, idx) => {
                 const row = doc.createElement('div');
                 row.className = 'edit-row';

                 const preview = doc.createElement('div');
                 preview.className = 'icon-preview';
                 updatePreviewBox(preview, sc.url, sc.icon);

                 const nameInput = doc.createElement('input');
                 nameInput.type = 'text';
                 nameInput.placeholder = '名前';
                 nameInput.value = sc.name;
                 nameInput.addEventListener('input', () => {
                     editShortcuts[idx].name = nameInput.value;
                     saveShortcutsFromEditor();
                 });

                 const urlInput = doc.createElement('input');
                 urlInput.type = 'text';
                 urlInput.className = 'col-url';
                 urlInput.placeholder = 'https://... または steam://...';
                 urlInput.value = sc.url;
                 urlInput.addEventListener('change', () => {
                     editShortcuts[idx].url = urlInput.value;
                     updatePreviewBox(preview, urlInput.value, iconInput.value);
                     saveShortcutsFromEditor();
                 });

                 const iconInput = doc.createElement('input');
                 iconInput.type = 'text';
                 iconInput.className = 'col-icon';
                 iconInput.placeholder = '絵文字 or 画像URL';
                 iconInput.value = sc.icon || '';
                 iconInput.addEventListener('input', () => {
                     editShortcuts[idx].icon = iconInput.value;
                     updatePreviewBox(preview, urlInput.value, iconInput.value);
                     saveShortcutsFromEditor();
                 });

                 const actions = doc.createElement('div');
                 actions.className = 'row-actions';

                 const upBtn = doc.createElement('button');
                 upBtn.type = 'button';
                 upBtn.className = 'btn btn-sm';
                 upBtn.textContent = '▲';
                 upBtn.disabled = idx === 0;
                 upBtn.addEventListener('click', () => {
                     if (idx === 0) return;
                     const [moved] = editShortcuts.splice(idx, 1);
                     editShortcuts.splice(idx - 1, 0, moved);
                     saveShortcutsFromEditor();
                     renderShortcutEditor();
                 });

                 const downBtn = doc.createElement('button');
                 downBtn.type = 'button';
                 downBtn.className = 'btn btn-sm';
                 downBtn.textContent = '▼';
                 downBtn.disabled = idx === editShortcuts.length - 1;
                 downBtn.addEventListener('click', () => {
                     if (idx >= editShortcuts.length - 1) return;
                     const [moved] = editShortcuts.splice(idx, 1);
                     editShortcuts.splice(idx + 1, 0, moved);
                     saveShortcutsFromEditor();
                     renderShortcutEditor();
                 });

                 const delBtn = doc.createElement('button');
                 delBtn.type = 'button';
                 delBtn.className = 'btn btn-sm btn-danger';
                 delBtn.textContent = '削除';
                 delBtn.addEventListener('click', () => {
                     editShortcuts.splice(idx, 1);
                     saveShortcutsFromEditor();
                     renderShortcutEditor();
                 });

                 actions.append(upBtn, downBtn, delBtn);
                 row.append(preview, nameInput, urlInput, iconInput, actions);
                 scListEl.appendChild(row);
             });
         }

         doc.getElementById('add-sc-row-btn').addEventListener('click', () => {
             editShortcuts.push({ name: '新規ショートカット', url: 'https://www.google.co.jp/', icon: '' });
             saveShortcutsFromEditor();
             renderShortcutEditor();
         });
         renderShortcutEditor();

         // 3. 左フォルダーエディタ
         let editTree = readFolderTree();
         let editPinned = readPinnedFolders();
         const folderListEl = doc.getElementById('folder-editor-list');

         function saveFoldersFromEditor() {
             const nextFolders = Object.create(null);
             const nextPinned = Object.create(null);
             for (const [rawFName, items] of Object.entries(editTree.folders)) {
                 const fName = extractCleanName(rawFName) || 'URLリスト';
                 if (!Object.hasOwn(nextFolders, fName)) nextFolders[fName] = [];
                 if (editPinned[rawFName]) nextPinned[fName] = true;
                 const seen = new Set(nextFolders[fName].map(x => x.url));
                 for (const item of items) {
                     const url = normalizeShortcutUrl(item.url, true);
                     if (!url || seen.has(url)) continue;
                     seen.add(url);
                     const name = extractCleanName(item.name) || shortcutDefaultName(url);
                     const icon = normalizeCustomIcon(item.icon || '');
                     nextFolders[fName].push(icon ? { name, url, icon } : { name, url });
                 }
             }
             writeStoredJSON('myFolderFavoritesTree', { folders: nextFolders });
             writeStoredJSON('myPinnedFolders', nextPinned);
             notifyParent();
         }

         function renderFolderEditor() {
             folderListEl.replaceChildren();
             const folderNames = Object.keys(editTree.folders);
             if (folderNames.length === 0) {
                 const empty = doc.createElement('p');
                 empty.className = 'desc';
                 empty.textContent = '登録されているURLフォルダーはありません。「📁 新しいフォルダーを作成」から追加できます。';
                 folderListEl.appendChild(empty);
                 return;
             }

             folderNames.forEach(folderName => {
                 const box = doc.createElement('div');
                 box.className = 'folder-box';

                 const head = doc.createElement('div');
                 head.className = 'folder-head';

                 const fNameInput = doc.createElement('input');
                 fNameInput.type = 'text';
                 fNameInput.value = folderName;
                 fNameInput.addEventListener('change', () => {
                     const nextName = extractCleanName(fNameInput.value) || 'URLリスト';
                     if (nextName === folderName) return;
                     const existing = editTree.folders[nextName] || [];
                     editTree.folders[nextName] = existing.concat(editTree.folders[folderName]);
                     delete editTree.folders[folderName];
                     if (editPinned[folderName]) {
                         delete editPinned[folderName];
                         editPinned[nextName] = true;
                     }
                     saveFoldersFromEditor();
                     renderFolderEditor();
                 });

                 const pinToggleBtn = doc.createElement('button');
                 pinToggleBtn.type = 'button';
                 pinToggleBtn.className = 'btn btn-sm';
                 const updatePinBtn = () => {
                     pinToggleBtn.textContent = editPinned[folderName] ? '📌 固定中' : '📍 固定する';
                 };
                 updatePinBtn();
                 pinToggleBtn.addEventListener('click', () => {
                     if (editPinned[folderName]) {
                         delete editPinned[folderName];
                     } else {
                         editPinned[folderName] = true;
                     }
                     updatePinBtn();
                     saveFoldersFromEditor();
                 });

                 const addItemBtn = doc.createElement('button');
                 addItemBtn.type = 'button';
                 addItemBtn.className = 'btn btn-sm btn-primary';
                 addItemBtn.textContent = '＋ URL追加';
                 addItemBtn.addEventListener('click', () => {
                     editTree.folders[folderName].push({ name: '新規リンク', url: 'https://www.google.co.jp/', icon: '' });
                     saveFoldersFromEditor();
                     renderFolderEditor();
                 });

                 const delFolderBtn = doc.createElement('button');
                 delFolderBtn.type = 'button';
                 delFolderBtn.className = 'btn btn-sm btn-danger';
                 delFolderBtn.textContent = 'フォルダー削除';
                 delFolderBtn.addEventListener('click', () => {
                     if (!popup.confirm(`フォルダー「${folderName}」を削除しますか？`)) return;
                     delete editTree.folders[folderName];
                     delete editPinned[folderName];
                     saveFoldersFromEditor();
                     renderFolderEditor();
                 });

                 head.append(fNameInput, pinToggleBtn, addItemBtn, delFolderBtn);
                 box.appendChild(head);

                 const itemsList = doc.createElement('div');
                 itemsList.className = 'item-list';

                 const folderItems = editTree.folders[folderName];
                 folderItems.forEach((item, itemIdx) => {
                     const row = doc.createElement('div');
                     row.className = 'edit-row';

                     const preview = doc.createElement('div');
                     preview.className = 'icon-preview';
                     updatePreviewBox(preview, item.url, item.icon);

                     const nInput = doc.createElement('input');
                     nInput.type = 'text';
                     nInput.value = item.name;
                     nInput.placeholder = '名前';
                     nInput.addEventListener('input', () => {
                         editTree.folders[folderName][itemIdx].name = nInput.value;
                         saveFoldersFromEditor();
                     });

                     const uInput = doc.createElement('input');
                     uInput.type = 'text';
                     uInput.className = 'col-url';
                     uInput.value = item.url;
                     uInput.placeholder = 'https://...';
                     uInput.addEventListener('change', () => {
                         editTree.folders[folderName][itemIdx].url = uInput.value;
                         updatePreviewBox(preview, uInput.value, iInput.value);
                         saveFoldersFromEditor();
                     });

                     const iInput = doc.createElement('input');
                     iInput.type = 'text';
                     iInput.className = 'col-icon';
                     iInput.value = item.icon || '';
                     iInput.placeholder = '絵文字 or 画像URL';
                     iInput.addEventListener('input', () => {
                         editTree.folders[folderName][itemIdx].icon = iInput.value;
                         updatePreviewBox(preview, uInput.value, iInput.value);
                         saveFoldersFromEditor();
                     });

                     const rowAct = doc.createElement('div');
                     rowAct.className = 'row-actions';

                     const upItemBtn = doc.createElement('button');
                     upItemBtn.type = 'button';
                     upItemBtn.className = 'btn btn-sm';
                     upItemBtn.textContent = '▲';
                     upItemBtn.disabled = itemIdx === 0;
                     upItemBtn.addEventListener('click', () => {
                         if (itemIdx === 0) return;
                         const [moved] = editTree.folders[folderName].splice(itemIdx, 1);
                         editTree.folders[folderName].splice(itemIdx - 1, 0, moved);
                         saveFoldersFromEditor();
                         renderFolderEditor();
                     });

                     const downItemBtn = doc.createElement('button');
                     downItemBtn.type = 'button';
                     downItemBtn.className = 'btn btn-sm';
                     downItemBtn.textContent = '▼';
                     downItemBtn.disabled = itemIdx === folderItems.length - 1;
                     downItemBtn.addEventListener('click', () => {
                         if (itemIdx >= folderItems.length - 1) return;
                         const [moved] = editTree.folders[folderName].splice(itemIdx, 1);
                         editTree.folders[folderName].splice(itemIdx + 1, 0, moved);
                         saveFoldersFromEditor();
                         renderFolderEditor();
                     });

                     const delItemBtn = doc.createElement('button');
                     delItemBtn.type = 'button';
                     delItemBtn.className = 'btn btn-sm btn-danger';
                     delItemBtn.textContent = '削除';
                     delItemBtn.addEventListener('click', () => {
                         editTree.folders[folderName].splice(itemIdx, 1);
                         saveFoldersFromEditor();
                         renderFolderEditor();
                     });
                     rowAct.append(upItemBtn, downItemBtn, delItemBtn);

                     row.append(preview, nInput, uInput, iInput, rowAct);
                     itemsList.appendChild(row);
                 });

                 box.appendChild(itemsList);
                 folderListEl.appendChild(box);
             });
         }

         doc.getElementById('add-folder-group-btn').addEventListener('click', () => {
             let baseName = '新規フォルダー';
             let counter = 1;
             while (Object.hasOwn(editTree.folders, baseName)) {
                 counter++;
                 baseName = '新規フォルダー' + counter;
             }
             editTree.folders[baseName] = [{ name: 'Google', url: 'https://www.google.co.jp/', icon: '' }];
             saveFoldersFromEditor();
             renderFolderEditor();
         });
         renderFolderEditor();

         // 4. Googleアプリエディタ
         let editApps = readCustomSettings().googleApps;
         const appListEl = doc.getElementById('app-editor-list');

         function saveAppsFromEditor() {
             const current = readCustomSettings();
             const validApps = [];
             for (const app of editApps) {
                 const url = normalizeWebUrl(app.url, true);
                 if (!url) continue;
                 const name = sanitizeDisplayLabel(app.name, new URL(url).hostname, 24);
                 const icon = normalizeCustomIcon(app.icon || '');
                 validApps.push({ name, url, icon });
                 if (validApps.length >= 18) break;
             }
             if (validApps.length > 0) {
                 current.googleApps = validApps;
                 writeStoredJSON(CUSTOM_SETTINGS_KEY, current);
                 notifyParent();
             }
         }

         function renderAppEditor() {
             appListEl.replaceChildren();
             editApps.forEach((app, idx) => {
                 const row = doc.createElement('div');
                 row.className = 'edit-row';

                 const preview = doc.createElement('div');
                 preview.className = 'icon-preview';
                 updatePreviewBox(preview, app.url, app.icon);

                 const nInput = doc.createElement('input');
                 nInput.type = 'text';
                 nInput.value = app.name;
                 nInput.placeholder = 'アプリ名';
                 nInput.addEventListener('input', () => {
                     editApps[idx].name = nInput.value;
                     saveAppsFromEditor();
                 });

                 const uInput = doc.createElement('input');
                 uInput.type = 'text';
                 uInput.className = 'col-url';
                 uInput.value = app.url;
                 uInput.placeholder = 'https://...';
                 uInput.addEventListener('change', () => {
                     editApps[idx].url = uInput.value;
                     updatePreviewBox(preview, uInput.value, iInput.value);
                     saveAppsFromEditor();
                 });

                 const iInput = doc.createElement('input');
                 iInput.type = 'text';
                 iInput.className = 'col-icon';
                 iInput.value = app.icon || '';
                 iInput.placeholder = '絵文字 or 画像URL';
                 iInput.addEventListener('input', () => {
                     editApps[idx].icon = iInput.value;
                     updatePreviewBox(preview, uInput.value, iInput.value);
                     saveAppsFromEditor();
                 });

                 const rowAct = doc.createElement('div');
                 rowAct.className = 'row-actions';
                 const delBtn = doc.createElement('button');
                 delBtn.type = 'button';
                 delBtn.className = 'btn btn-sm btn-danger';
                 delBtn.textContent = '削除';
                 delBtn.disabled = editApps.length <= 1;
                 delBtn.addEventListener('click', () => {
                     if (editApps.length <= 1) return;
                     editApps.splice(idx, 1);
                     saveAppsFromEditor();
                     renderAppEditor();
                 });
                 rowAct.appendChild(delBtn);

                 row.append(preview, nInput, uInput, iInput, rowAct);
                 appListEl.appendChild(row);
             });
         }

         doc.getElementById('add-app-row-btn').addEventListener('click', () => {
             if (editApps.length >= 18) { popup.alert('Googleアプリは最大18件まで登録できます。'); return; }
             editApps.push({ name: '新規アプリ', url: 'https://www.google.co.jp/', icon: '' });
             saveAppsFromEditor();
             renderAppEditor();
         });

         doc.getElementById('reset-apps-btn').addEventListener('click', () => {
             if (!popup.confirm('Googleアプリ一覧を初期の9項目に戻しますか？')) return;
             editApps = DEFAULT_GOOGLE_APPS.map(a => ({ ...a }));
             saveAppsFromEditor();
             renderAppEditor();
         });
         renderAppEditor();

         // 5. 全体保存・復元
         doc.getElementById('export-all-json-btn').addEventListener('click', () => {
             const bundle = {
                 version: 1,
                 exportedAt: new Date().toISOString(),
                 theme: localStorage.getItem('myTheme') || 'auto',
                 customSettings: readCustomSettings(),
                 shortcuts: readShortcuts(),
                 folderTree: readFolderTree(),
                 pinnedFolders: readPinnedFolders()
             };
             downloadTextFile(JSON.stringify(bundle, null, 2), 'amaken-all-settings.json', 'application/json;charset=utf-8');
         });

         const importAllInput = doc.getElementById('import-all-json-input');
         doc.getElementById('import-all-json-btn').addEventListener('click', () => importAllInput.click());
         importAllInput.addEventListener('change', async (ev) => {
             const file = ev.target.files?.[0];
             if (!file) return;
             try {
                 if (file.size > MAX_IMPORT_SIZE) throw new Error('ファイルサイズが大きすぎます。');
                 const parsed = JSON.parse(await file.text());
                 if (!isPlainObject(parsed)) throw new Error('JSON形式が不正です。');

                 if (parsed.theme === 'dark' || parsed.theme === 'light') {
                     localStorage.setItem('myTheme', parsed.theme);
                 } else if (parsed.theme === 'auto') {
                     localStorage.removeItem('myTheme');
                 }
                 if (isPlainObject(parsed.customSettings)) {
                     writeStoredJSON(CUSTOM_SETTINGS_KEY, parsed.customSettings);
                 }
                 if (Array.isArray(parsed.shortcuts)) {
                     writeStoredJSON('myShortcuts', parsed.shortcuts);
                 }
                 if (isPlainObject(parsed.folderTree)) {
                     writeStoredJSON('myFolderFavoritesTree', parsed.folderTree);
                 }
                 if (isPlainObject(parsed.pinnedFolders)) {
                     writeStoredJSON('myPinnedFolders', parsed.pinnedFolders);
                 }

                 // エディタ表示を再読込
                 const refreshed = readCustomSettings();
                 siteTitleInput.value = refreshed.siteTitle;
                 logoTextInput.value = refreshed.logoText;
                 logoColorSelect.value = refreshed.logoColor;
                 placeholderInput.value = refreshed.searchPlaceholder;
                 btnTextInput.value = refreshed.searchButtonText;
                 const tPref = localStorage.getItem('myTheme');
                 themeSelect.value = (tPref === 'dark' || tPref === 'light') ? tPref : 'auto';
                 syncPopupTheme();

                 editShortcuts = readShortcuts();
                 editTree = readFolderTree();
                 editPinned = readPinnedFolders();
                 editApps = refreshed.googleApps;
                 renderShortcutEditor();
                 renderFolderEditor();
                 renderAppEditor();
                 notifyParent();
                 popup.alert('全設定を復元しました。');
             } catch (err) {
                 popup.alert('読み込みに失敗しました: ' + err.message);
             } finally {
                 ev.target.value = '';
             }
         });

         doc.getElementById('reset-design-btn').addEventListener('click', () => {
             if (!popup.confirm('基本表示・ロゴ・Googleアプリ一覧を初期状態に戻しますか？（ショートカットとフォルダーは残ります）')) return;
             localStorage.removeItem(CUSTOM_SETTINGS_KEY);
             const resetCfg = readCustomSettings();
             siteTitleInput.value = resetCfg.siteTitle;
             logoTextInput.value = resetCfg.logoText;
             logoColorSelect.value = resetCfg.logoColor;
             placeholderInput.value = resetCfg.searchPlaceholder;
             btnTextInput.value = resetCfg.searchButtonText;
             editApps = resetCfg.googleApps;
             renderAppEditor();
             notifyParent();
         });

         doc.getElementById('save-all-btn').addEventListener('click', () => {
             saveGeneral();
             saveShortcutsFromEditor();
             saveFoldersFromEditor();
             saveAppsFromEditor();
         });

         doc.getElementById('close-win-btn').addEventListener('click', () => popup.close());
     }

     // ============================================================================
     // 12. イベント登録・画面の初期化
     // ============================================================================
     document.addEventListener('click', attemptGestureRestore);
     document.addEventListener('keydown', attemptGestureRestore);

     window.addEventListener('storage', (event) => {
         if ([CUSTOM_SETTINGS_KEY, 'myShortcuts', 'myFolderFavoritesTree', 'myPinnedFolders', 'myTheme'].includes(event.key)) {
             applyCustomSettings();
             renderFavorites();
             renderShortcuts();
         }
     });

     document.addEventListener('DOMContentLoaded', async () => {
         document.getElementById('search-form').addEventListener('submit', event => {
             event.preventDefault();
             const query = event.currentTarget.elements.namedItem('q').value;
             if (query) openInBackground('https://www.google.com/search?q=' + encodeURIComponent(query));
         });

         document.getElementById('header-search-form').addEventListener('submit', event => {
             event.preventDefault();
             const query = event.currentTarget.elements.namedItem('q').value;
             if (query) openInBackground('https://www.google.com/search?q=' + encodeURIComponent(query));
         });

         document.getElementById('translate-form').addEventListener('submit', event => {
             event.preventDefault();
             const phrase = event.currentTarget.elements.namedItem('text').value;
             if (phrase) openInBackground('https://translate.google.co.jp/?sl=auto&tl=ja&text=' + encodeURIComponent(phrase) + '&op=translate');
         });

         document.getElementById('app-launcher-btn').addEventListener('click', toggleAppMenu);
         document.getElementById('open-customizer-btn').addEventListener('click', openCustomizerWindow);

         document.getElementById('select-html-folder-btn').addEventListener('click', selectHtmlFolder);
         document.getElementById('select-html-files-btn').addEventListener('click', () => document.getElementById('html-files-fallback-input').click());
         document.getElementById('html-files-fallback-input').addEventListener('change', importHtmlFiles);
         document.getElementById('restore-folder-btn').addEventListener('click', forceRestoreHtmlFolder);
         document.getElementById('url-folder-input').addEventListener('change', importUrlFolder);
         document.getElementById('add-url-btn').addEventListener('click', () => document.getElementById('url-folder-input').click());

         // 左ランチャーの保存・読込
         setupSaveFormatDialog();
         document.getElementById('load-folders-btn').addEventListener('click', () => document.getElementById('import-folders-input').click());
         document.getElementById('import-folders-input').addEventListener('change', importFolders);

         document.getElementById('clear-favorites-btn').addEventListener('click', clearFavorites);

         // 右ショートカットの保存・読込
         document.getElementById('load-shortcuts-btn').addEventListener('click', () => document.getElementById('import-shortcuts-input').click());
         document.getElementById('import-shortcuts-input').addEventListener('change', importShortcuts);
         document.getElementById('add-shortcut-btn').addEventListener('click', addShortcut);

         const themeButton = document.getElementById('theme-toggle');
         updateThemeButtonLabel(initialTheme, themeButton);
         window.matchMedia('(max-width: 900px)').addEventListener('change', () => {
             const current = document.documentElement.getAttribute('data-theme') || initialTheme;
             updateThemeButtonLabel(current, themeButton);
         });
         themeButton.addEventListener('click', () => {
             const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
             document.documentElement.setAttribute('data-theme', next);
             localStorage.setItem('myTheme', next);
             updateThemeButtonLabel(next, themeButton);
         });

         const mobileMenuButton = document.getElementById('mobile-menu-toggle');
         const mobilePanel = document.getElementById('mobile-action-panel');
         const closeMobileMenu = () => {
             mobilePanel.classList.remove('is-open');
             mobileMenuButton.setAttribute('aria-expanded', 'false');
             mobileMenuButton.textContent = '☰ メニュー';
         };
         mobileMenuButton.addEventListener('click', () => {
             const open = mobilePanel.classList.toggle('is-open');
             mobileMenuButton.setAttribute('aria-expanded', String(open));
             mobileMenuButton.textContent = open ? '✕ 閉じる' : '☰ メニュー';
         });
         document.addEventListener('keydown', event => {
             if (event.key === 'Escape') {
                 closeMobileMenu();
                 setAppMenuState(false);
             }
         });
         document.querySelectorAll('.mobile-bottom-nav a').forEach(link => {
             link.addEventListener('click', closeMobileMenu);
         });

         if (!window.matchMedia('(max-width: 900px)').matches) {
             document.querySelector('#search-form .search-input').focus({ preventScroll: true });
         }
         applyCustomSettings();
         renderFavorites();
         renderShortcuts();
         await attemptSilentRestore();
     });
