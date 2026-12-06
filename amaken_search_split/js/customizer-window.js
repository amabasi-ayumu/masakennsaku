/**
 * ============================================================================
 * js/customizer-window.js : 総合カスタマイズ画面（別ウィンドウ）の生成と連動制御
 * ============================================================================
 * 【役割】
 * - ポップアップウィンドウ（about:blank）を生成し、5つの設定タブを持つ専用GUIを構築
 *   1. 基本・テーマ（サイトタイトル・ロゴ文字/色・検索バー案内文・カラーテーマ）
 *   2. 右ショートカットの一括編集（追加・削除・並び替え・アイコンリアルタイムプレビュー）
 *   3. 左フォルダーの編集（フォルダー作成/リネーム/削除・ピン固定・URL追加）
 *   4. Googleアプリ一覧（9つのドットメニュー内のアプリ編集・初期値復元）
 *   5. 全体保存・復元（全設定を1つのJSONにまとめてエクスポート＆インポート）
 * - 編集内容をリアルタイムで LocalStorage へ保存し、親ウィンドウ（メイン画面）を即座に再描画
 */

import {
    CUSTOM_SETTINGS_KEY,
    MAX_IMPORT_SIZE,
    DEFAULT_GOOGLE_APPS,
    DEFAULT_CUSTOM_SETTINGS
} from './config.js';
import {
    isPlainObject,
    extractCleanName,
    sanitizeDisplayLabel,
    downloadTextFile
} from './utils.js';
import {
    normalizeWebUrl,
    normalizeShortcutUrl,
    normalizeCustomIcon,
    isCustomIconUrl,
    shortcutDefaultName,
    isSteamShortcut
} from './validator.js';
import {
    readStoredJSON,
    writeStoredJSON,
    readShortcuts,
    readFolderTree,
    readPinnedFolders,
    readCustomSettings
} from './storage.js';
import { getEffectiveTheme, applyCustomSettings } from './theme.js';
import { renderFavorites } from './ui-left-launcher.js';
import { renderShortcuts } from './ui-right-sidebar.js';

/** 現在開いているカスタマイズウィンドウの参照 */
let customizerWindowRef = null;

/** 別ウィンドウ内に書き込むHTMLテンプレートを返します */
function buildCustomizerHtmlTemplate() {
    return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>総合カスタマイズ - 天橋 歩の検索</title>
<style>
  :root {
    --bg: #f4f6f9; --card: #ffffff; --text: #202124; --muted: #5f6368;
    --border: #dadce0; --accent: #1a73e8; --accent-hover: #1557b0;
    --danger: #d93025; --success: #188038; --input-bg: #ffffff; --sub-bg: #f8f9fa;
  }
  [data-theme="dark"] {
    --bg: #17181b; --card: #242529; --text: #e8eaed; --muted: #9aa0a6;
    --border: #3c4043; --accent: #8ab4f8; --accent-hover: #aecbfa;
    --danger: #f28b82; --success: #81c995; --input-bg: #1c1d21; --sub-bg: #2d2e33;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Segoe UI', Meiryo, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
  header.topbar {
    position: sticky; top: 0; z-index: 20; background: var(--card); border-bottom: 1px solid var(--border);
    padding: 12px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  }
  .topbar-title { display: flex; align-items: center; gap: 10px; font-size: 18px; font-weight: 700; }
  .topbar-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .status-badge { font-size: 12px; padding: 4px 10px; border-radius: 999px; background: var(--sub-bg); color: var(--success); border: 1px solid var(--border); font-weight: 700; }
  nav.tabs { background: var(--card); border-bottom: 1px solid var(--border); padding: 0 20px; display: flex; gap: 4px; overflow-x: auto; }
  .tab-btn { border: none; background: transparent; color: var(--muted); font: inherit; font-size: 14px; font-weight: 700; padding: 12px 16px; cursor: pointer; border-bottom: 3px solid transparent; white-space: nowrap; }
  .tab-btn.active { color: var(--accent); border-bottom-color: var(--accent); }
  main { max-width: 920px; margin: 20px auto; padding: 0 16px 48px; }
  .panel { display: none; }
  .panel.active { display: block; }
  .card { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 18px; margin-bottom: 16px; }
  .card h2 { margin: 0 0 12px; font-size: 16px; }
  .card p.desc { margin: 0 0 14px; font-size: 13px; color: var(--muted); }
  .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; }
  .field { display: flex; flex-direction: column; gap: 6px; }
  .field label { font-size: 12px; font-weight: 700; color: var(--muted); }
  input[type="text"], select { width: 100%; padding: 9px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--input-bg); color: var(--text); font: inherit; font-size: 14px; }
  input[type="text"]:focus, select:focus { outline: none; border-color: var(--accent); }
  .btn { display: inline-flex; align-items: center; justify-content: center; gap: 5px; padding: 8px 14px; border-radius: 10px; border: 1px solid var(--border); background: var(--sub-bg); color: var(--text); font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; white-space: nowrap; }
  .btn:hover { filter: brightness(0.96); }
  .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
  [data-theme="dark"] .btn-primary { color: #17181b; }
  .btn-danger { color: var(--danger); border-color: var(--border); }
  .btn-sm { padding: 5px 9px; font-size: 12px; border-radius: 8px; }
  .item-list { display: flex; flex-direction: column; gap: 8px; }
  .edit-row { display: grid; grid-template-columns: 40px minmax(120px, 1fr) minmax(160px, 1.4fr) minmax(110px, 0.9fr) auto; gap: 8px; align-items: center; padding: 8px; border: 1px solid var(--border); border-radius: 10px; background: var(--sub-bg); }
  .icon-preview { width: 36px; height: 36px; border-radius: 8px; background: var(--card); border: 1px solid var(--border); display: flex; align-items: center; justify-content: center; font-size: 18px; overflow: hidden; }
  .icon-preview img { width: 22px; height: 22px; object-fit: contain; border-radius: 4px; }
  .row-actions { display: flex; gap: 4px; }
  .folder-box { border: 1px solid var(--border); border-radius: 12px; padding: 12px; margin-bottom: 14px; background: var(--sub-bg); }
  .folder-head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
  .folder-head input { flex: 1; min-width: 160px; font-weight: 700; }
  @media (max-width: 720px) {
    .edit-row { grid-template-columns: 36px 1fr; }
    .edit-row .col-url, .edit-row .col-icon, .edit-row .row-actions { grid-column: 1 / -1; }
  }
</style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-title">⚙ 総合カスタマイズ</div>
    <div class="topbar-actions">
      <span class="status-badge" id="sync-status">元画面とリアルタイム連動中</span>
      <button type="button" class="btn btn-primary" id="save-all-btn">✔ 変更を確定・反映</button>
      <button type="button" class="btn" id="close-win-btn">閉じる</button>
    </div>
  </header>
  <nav class="tabs" role="tablist">
    <button type="button" class="tab-btn active" data-tab="general">🎨 基本・テーマ</button>
    <button type="button" class="tab-btn" data-tab="shortcuts">⭐ 右ショートカット</button>
    <button type="button" class="tab-btn" data-tab="folders">📁 左フォルダー</button>
    <button type="button" class="tab-btn" data-tab="apps">⋮⋮⋮ Googleアプリ</button>
    <button type="button" class="tab-btn" data-tab="backup">💾 全体保存・復元</button>
  </nav>
  <main>
    <section class="panel active" id="panel-general">
      <div class="card">
        <h2>検索ページの基本表示</h2>
        <p class="desc">ページタイトル、中央ロゴの文字・色、検索ボックスの案内文を変更できます。</p>
        <div class="form-grid">
          <div class="field"><label for="cfg-site-title">ブラウザーのタブ名（タイトル）</label><input type="text" id="cfg-site-title" maxlength="80"></div>
          <div class="field"><label for="cfg-logo-text">中央ロゴの表示文字</label><input type="text" id="cfg-logo-text" maxlength="40"></div>
          <div class="field"><label for="cfg-logo-color">中央ロゴの色</label>
            <select id="cfg-logo-color">
              <option value="red">レッド（赤）</option><option value="blue">ブルー（青）</option>
              <option value="yellow">イエロー（黄）</option><option value="green">グリーン（緑）</option>
            </select>
          </div>
          <div class="field"><label for="cfg-placeholder">検索ボックスのプレースホルダー</label><input type="text" id="cfg-placeholder" maxlength="60"></div>
          <div class="field"><label for="cfg-btn-text">検索ボタンの文字</label><input type="text" id="cfg-btn-text" maxlength="40"></div>
          <div class="field"><label for="cfg-theme">カラーテーマ</label>
            <select id="cfg-theme">
              <option value="auto">OSの設定に合わせる（自動）</option>
              <option value="light">☀️ 明るいテーマ（ライト）</option>
              <option value="dark">🌙 暗いテーマ（ダーク）</option>
            </select>
          </div>
        </div>
      </div>
    </section>
    <section class="panel" id="panel-shortcuts">
      <div class="card">
        <h2>右ショートカットの一括編集</h2>
        <p class="desc">名前・URL・アイコン（絵文字または画像URL、空欄で自動取得）を自由に編集できます。</p>
        <div style="margin-bottom:12px;"><button type="button" class="btn btn-primary" id="add-sc-row-btn">＋ 新しいショートカットを追加</button></div>
        <div class="item-list" id="sc-editor-list"></div>
      </div>
    </section>
    <section class="panel" id="panel-folders">
      <div class="card">
        <h2>左ランチャー（フォルダー・URL）の編集</h2>
        <p class="desc">フォルダーの作成・名前変更・固定ピン設定、および各フォルダー内のURLとアイコンを編集できます。</p>
        <div style="margin-bottom:12px;"><button type="button" class="btn btn-primary" id="add-folder-group-btn">📁 新しいフォルダーを作成</button></div>
        <div id="folder-editor-list"></div>
      </div>
    </section>
    <section class="panel" id="panel-apps">
      <div class="card">
        <h2>Googleアプリ一覧（9つのドット）の編集</h2>
        <p class="desc">上部バーの「⋮⋮⋮」ボタンを押したときに表示されるアプリ一覧をカスタマイズできます。</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
          <button type="button" class="btn btn-primary" id="add-app-row-btn">＋ アプリを追加</button>
          <button type="button" class="btn" id="reset-apps-btn">↺ 初期の9アプリに戻す</button>
        </div>
        <div class="item-list" id="app-editor-list"></div>
      </div>
    </section>
    <section class="panel" id="panel-backup">
      <div class="card">
        <h2>全設定のバックアップ・復元</h2>
        <p class="desc">基本表示設定・右ショートカット・左フォルダー・Googleアプリを1つのJSONファイルにまとめて保存・復元できます。</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="export-all-json-btn">💾 全設定をJSON保存</button>
          <input type="file" id="import-all-json-input" accept=".json,application/json" hidden>
          <button type="button" class="btn" id="import-all-json-btn">📂 全設定JSONを読み込み</button>
          <button type="button" class="btn btn-danger" id="reset-design-btn">🗑 デザイン・アプリ設定のみ初期化</button>
        </div>
      </div>
    </section>
  </main>
</body>
</html>`;
}

/**
 * 別ウィンドウで「総合カスタマイズ画面」を開きます。既に開いている場合はフォーカスします。
 */
export function openCustomizerWindow() {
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

    const doc = popup.document;
    doc.open();
    doc.write(buildCustomizerHtmlTemplate());
    doc.close();

    initCustomizerPopup(popup);
}

/**
 * 開いたポップアップウィンドウ内の各種フォーム・エディタとイベントリスナーを初期化します。
 * @param {Window} popup
 */
function initCustomizerPopup(popup) {
    const doc = popup.document;

    // 親画面（メイン検索ページ）へ変更を即時反映し、ステータスバッジを更新するヘルパー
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

    // タブ切り替え制御
    doc.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            doc.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            doc.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            const target = doc.getElementById('panel-' + btn.dataset.tab);
            if (target) target.classList.add('active');
        });
    });

    // --- 1. 基本・テーマ設定 ---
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

    // 行ごとのアイコンプレビュー枠を更新するヘルパー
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

    // --- 2. 右ショートカットエディタ ---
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

    // --- 3. 左フォルダーエディタ ---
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
                if (editPinned[folderName]) delete editPinned[folderName];
                else editPinned[folderName] = true;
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

            editTree.folders[folderName].forEach((item, itemIdx) => {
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
                const delItemBtn = doc.createElement('button');
                delItemBtn.type = 'button';
                delItemBtn.className = 'btn btn-sm btn-danger';
                delItemBtn.textContent = '削除';
                delItemBtn.addEventListener('click', () => {
                    editTree.folders[folderName].splice(itemIdx, 1);
                    saveFoldersFromEditor();
                    renderFolderEditor();
                });
                rowAct.appendChild(delItemBtn);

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

    // --- 4. Googleアプリ一覧エディタ ---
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
        if (editApps.length >= 18) {
            popup.alert('Googleアプリは最大18件まで登録できます。');
            return;
        }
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

    // --- 5. 全体バックアップ・復元 ---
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
            if (isPlainObject(parsed.customSettings)) writeStoredJSON(CUSTOM_SETTINGS_KEY, parsed.customSettings);
            if (Array.isArray(parsed.shortcuts)) writeStoredJSON('myShortcuts', parsed.shortcuts);
            if (isPlainObject(parsed.folderTree)) writeStoredJSON('myFolderFavoritesTree', parsed.folderTree);
            if (isPlainObject(parsed.pinnedFolders)) writeStoredJSON('myPinnedFolders', parsed.pinnedFolders);

            // エディタ上の入力欄とリストを再読み込み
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
