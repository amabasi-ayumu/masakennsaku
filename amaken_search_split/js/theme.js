/**
 * ============================================================================
 * js/theme.js : カラーテーマ（ライト／ダーク）制御とカスタム設定のDOM反映
 * ============================================================================
 * 【役割】
 * - 現在の有効テーマの判定（手動設定 > OSのダークモード設定）
 * - 画面幅（PC/スマホ）に応じたテーマ切替ボタンの表示ラベル更新
 * - 総合カスタマイズで変更されたタイトル・ロゴ・検索バー・Googleアプリ一覧のDOM反映
 */

import { readCustomSettings } from './storage.js';
import { normalizeCustomIcon, isCustomIconUrl } from './validator.js';

/**
 * 現在適用すべきテーマ（'dark' または 'light'）を取得します。
 * LocalStorage に手動保存されていればそれを優先し、なければOS設定を参照します。
 * @returns {'dark' | 'light'}
 */
export function getEffectiveTheme() {
    const savedTheme = localStorage.getItem('myTheme');
    if (savedTheme === 'dark' || savedTheme === 'light') return savedTheme;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * テーマ切替ボタンのテキスト表示を画面幅と現在のテーマに合わせて更新します。
 * @param {'dark' | 'light'} theme - 現在のテーマ
 * @param {HTMLElement} button - テーマ切替ボタン要素
 */
export function updateThemeButtonLabel(theme, button) {
    const isMobile = window.matchMedia('(max-width: 900px)').matches;
    if (isMobile) {
        button.textContent = theme === 'dark' ? '☀️ 明るいテーマ' : '🌙 暗いテーマ';
    } else {
        button.textContent = theme === 'dark' ? '☀️' : '🌙';
    }
}

/**
 * カスタマイズ設定を読み込み、メイン画面のDOM要素へ一括反映します。
 */
export function applyCustomSettings() {
    const settings = readCustomSettings();

    // 1. ページタイトルの更新
    document.title = settings.siteTitle;

    // 2. 中央ロゴの文字と色の更新
    const logoSpan = document.getElementById('main-logo-text');
    if (logoSpan) {
        logoSpan.textContent = settings.logoText;
        logoSpan.className = settings.logoColor;
    }

    // 3. メイン検索欄・スマホヘッダー検索欄のプレースホルダー更新
    const mainSearchInput = document.getElementById('main-search-input');
    if (mainSearchInput) mainSearchInput.placeholder = settings.searchPlaceholder;

    const headerSearchInput = document.querySelector('#header-search-form .search-input');
    if (headerSearchInput) headerSearchInput.placeholder = settings.searchPlaceholder;

    // 4. 検索実行ボタンのテキスト更新
    const mainSearchBtn = document.getElementById('main-search-btn');
    if (mainSearchBtn) mainSearchBtn.textContent = settings.searchButtonText;

    // 5. Googleアプリ一覧（9つのドットメニュー内グリッド）の再描画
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
                // 絵文字やテキストアイコンの場合
                const glyph = document.createElement('div');
                glyph.className = 'app-custom-glyph';
                glyph.textContent = cleanIcon;
                glyph.setAttribute('aria-hidden', 'true');
                a.appendChild(glyph);
            } else {
                // 画像URLまたは自動取得ファビコンの場合
                const img = document.createElement('img');
                img.alt = app.name;
                const hostname = new URL(app.url).hostname;
                const fallbackFavicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
                img.src = cleanIcon || fallbackFavicon;
                img.addEventListener('error', () => {
                    img.src = fallbackFavicon;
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

    // 6. テーマ属性とボタンラベルの同期
    const currentTheme = getEffectiveTheme();
    document.documentElement.setAttribute('data-theme', currentTheme);
    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) updateThemeButtonLabel(currentTheme, themeBtn);
}
