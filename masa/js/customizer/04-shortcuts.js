'use strict';

// 別窓の右ショートカット編集
// index.html の順番で読み込むクラシックスクリプト。

function initShortcutEditor(doc, popup, notifyParent, updatePreviewBox) {
    // 2. 右ショートカットエディタ
    let editShortcuts = readShortcuts();
    const scListEl = doc.getElementById('sc-editor-list');

    // 編集用配列を検証し、右側データとして保存する。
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

    // 右側の編集行を再生成し、各操作イベントを設定する。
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

    // 編集中の配列はこのファイル内で保持する。
    return { save: saveShortcutsFromEditor, reload() {
        editShortcuts = readShortcuts();
        renderShortcutEditor();
    } };
}
