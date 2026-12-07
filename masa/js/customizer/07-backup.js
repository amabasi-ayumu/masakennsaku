'use strict';

// 別窓の全設定バックアップ・復元・確定
// index.html の順番で読み込むクラシックスクリプト。

function initCustomizerBackup(doc, popup, notifyParent, general, shortcuts, folders, apps) {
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
            general.reload(refreshed);
            shortcuts.reload();
            folders.reload();
            apps.reload(refreshed);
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
        general.reload(resetCfg, false);
        apps.reload(resetCfg);
        notifyParent();
    });

    doc.getElementById('save-all-btn').addEventListener('click', () => {
        general.save();
        shortcuts.save();
        folders.save();
        apps.save();
    });

    doc.getElementById('close-win-btn').addEventListener('click', () => popup.close());
}
