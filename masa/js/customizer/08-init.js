'use strict';

// 別窓の全体制御・タブ切替・親画面との同期
// index.html の順番で読み込むクラシックスクリプト。

// 各エディターを初期化し、編集とバックアップを接続する。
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


    // 各エディターの依存関係をここで組み立てる。
    const general = initGeneralEditor(doc, notifyParent, syncPopupTheme);
    const updatePreviewBox = createCustomizerPreview(doc);
    const shortcuts = initShortcutEditor(doc, popup, notifyParent, updatePreviewBox);
    const folders = initFolderEditor(doc, popup, notifyParent, updatePreviewBox);
    const apps = initAppEditor(doc, popup, notifyParent, updatePreviewBox);
    initCustomizerBackup(doc, popup, notifyParent, general, shortcuts, folders, apps);
}
