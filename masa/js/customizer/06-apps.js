'use strict';

// 別窓のGoogleアプリ編集
// index.html の順番で読み込むクラシックスクリプト。

function initAppEditor(doc, popup, notifyParent, updatePreviewBox) {
    // 4. Googleアプリエディタ
    let editApps = readCustomSettings().googleApps;
    const appListEl = doc.getElementById('app-editor-list');

    // アプリ一覧を検証し、カスタマイズ設定に保存する。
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

    // Googleアプリの編集行と操作を再生成する。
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

    return { save: saveAppsFromEditor, reload(settings) {
        editApps = settings.googleApps;
        renderAppEditor();
    } };
}
