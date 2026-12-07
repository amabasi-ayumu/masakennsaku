'use strict';

// 別窓の基本表示・テーマ編集
// index.html の順番で読み込むクラシックスクリプト。

function initGeneralEditor(doc, notifyParent, syncPopupTheme) {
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

    // 復元・初期化の際、入力欄だけを更新する。テーマを維持する場合は false。
    return { save: saveGeneral, reload(settings, includeTheme = true) {
        siteTitleInput.value = settings.siteTitle;
        logoTextInput.value = settings.logoText;
        logoColorSelect.value = settings.logoColor;
        placeholderInput.value = settings.searchPlaceholder;
        btnTextInput.value = settings.searchButtonText;
        if (includeTheme) {
            const pref = localStorage.getItem('myTheme');
            themeSelect.value = (pref === 'dark' || pref === 'light') ? pref : 'auto';
            syncPopupTheme();
        }
    } };
}
