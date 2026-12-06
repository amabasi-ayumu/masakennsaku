/**
 * ============================================================================
 * js/main.js : アプリケーション全体のエントリポイント（初期化・イベントバインド）
 * ============================================================================
 * 【役割】
 * - すべての分割モジュールを読み込み、DOM要素へのイベントリスナー登録を行う
 * - 初期テーマの即時適用（画面のチラつき防止）
 * - 複数タブ間での LocalStorage 同期（storage イベント監視）
 * - 初回描画（カスタム設定反映・左ランチャー・右ショートカット・フォルダー自動復元）の実行
 */

import { CUSTOM_SETTINGS_KEY } from './config.js';
import { openInBackground } from './validator.js';
import { getEffectiveTheme, updateThemeButtonLabel, applyCustomSettings } from './theme.js';
import {
    setHtmlFolderRenderCallback,
    attemptSilentRestore,
    attemptGestureRestore,
    forceRestoreHtmlFolder,
    importHtmlFiles,
    selectHtmlFolder
} from './html-folder.js';
import { importUrlFolder } from './url-importer.js';
import { renderFavorites, clearFavorites } from './ui-left-launcher.js';
import { renderShortcuts, addShortcut } from './ui-right-sidebar.js';
import { positionAppMenu, setAppMenuState, toggleAppMenu } from './ui-app-menu.js';
import { exportShortcuts, importShortcuts, exportFolders, importFolders } from './backup.js';
import { openCustomizerWindow } from './customizer-window.js';

// 1. 画面描画前に初期テーマを <html> へ即時設定してフラッシュを防止
const initialTheme = getEffectiveTheme();
document.documentElement.setAttribute('data-theme', initialTheme);

// 2. html-folder.js へ再描画コールバックを登録
setHtmlFolderRenderCallback(renderFavorites);

// 3. ユーザージェスチャー（クリック・キー操作）による保存済みHTMLフォルダー権限復元を監視
document.addEventListener('click', attemptGestureRestore);
document.addEventListener('keydown', attemptGestureRestore);

// 4. Googleアプリ一覧メニューの外側クリック・ウィンドウリサイズ時の制御
document.addEventListener('click', (event) => {
    const menu = document.getElementById('app-launcher-menu');
    const btn = document.getElementById('app-launcher-btn');
    if (menu && menu.classList.contains('is-open') && !menu.contains(event.target) && (!btn || !btn.contains(event.target))) {
        setAppMenuState(false);
    }
});
window.addEventListener('resize', positionAppMenu);

// 5. 別タブや別ウィンドウで LocalStorage が更新された場合に自動同期
window.addEventListener('storage', (event) => {
    if ([CUSTOM_SETTINGS_KEY, 'myShortcuts', 'myFolderFavoritesTree', 'myPinnedFolders', 'myTheme'].includes(event.key)) {
        applyCustomSettings();
        renderFavorites();
        renderShortcuts();
    }
});

// 6. DOM構築完了後のイベント登録と初期表示処理
document.addEventListener('DOMContentLoaded', async () => {
    // --- 検索・翻訳フォーム送信イベント ---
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

    // --- ヘッダー上部の各種ボタンイベント ---
    document.getElementById('app-launcher-btn').addEventListener('click', toggleAppMenu);
    document.getElementById('open-customizer-btn').addEventListener('click', openCustomizerWindow);

    // 左ランチャー関連ボタン
    document.getElementById('select-html-folder-btn').addEventListener('click', selectHtmlFolder);
    document.getElementById('select-html-files-btn').addEventListener('click', () => document.getElementById('html-files-fallback-input').click());
    document.getElementById('html-files-fallback-input').addEventListener('change', importHtmlFiles);
    document.getElementById('restore-folder-btn').addEventListener('click', forceRestoreHtmlFolder);

    document.getElementById('url-folder-input').addEventListener('change', event => importUrlFolder(event, renderFavorites));
    document.getElementById('add-url-btn').addEventListener('click', () => document.getElementById('url-folder-input').click());

    document.getElementById('save-folders-btn').addEventListener('click', exportFolders);
    document.getElementById('load-folders-btn').addEventListener('click', () => document.getElementById('import-folders-input').click());
    document.getElementById('import-folders-input').addEventListener('change', importFolders);
    document.getElementById('clear-favorites-btn').addEventListener('click', clearFavorites);

    // 右ショートカット関連ボタン
    document.getElementById('save-shortcuts-btn').addEventListener('click', exportShortcuts);
    document.getElementById('load-shortcuts-btn').addEventListener('click', () => document.getElementById('import-shortcuts-input').click());
    document.getElementById('import-shortcuts-input').addEventListener('change', importShortcuts);
    document.getElementById('add-shortcut-btn').addEventListener('click', addShortcut);

    // --- テーマ切り替えボタン ---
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

    // --- スマホ用ハンバーガーメニュー開閉・Escキーでの一括クローズ ---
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

    // --- 初期フォーカス設定および各エリアの初回描画 ---
    if (!window.matchMedia('(max-width: 900px)').matches) {
        document.querySelector('#search-form .search-input').focus({ preventScroll: true });
    }
    applyCustomSettings();
    renderFavorites();
    renderShortcuts();
    await attemptSilentRestore();
});
