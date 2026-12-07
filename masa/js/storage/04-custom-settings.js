'use strict';

// 表示設定の検証
// index.html の順番で読み込むクラシックスクリプト。

// 表示文字を整形し、空欄時の既定値と最大長を適用する。
function sanitizeDisplayLabel(value, fallback, maxLen = 60) {
    if (typeof value !== 'string') return fallback;
    const cleaned = value.replace(/["'<>\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
    return cleaned || fallback;
}

// カスタマイズ設定を読み、既定値と許可値で補正する。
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
