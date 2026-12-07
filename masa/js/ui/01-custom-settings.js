'use strict';

// 表示設定のDOM反映
// index.html の順番で読み込むクラシックスクリプト。

// 保存された表示設定をメイン画面のDOMへ反映する。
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
