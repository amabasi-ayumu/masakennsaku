'use strict';

// 別窓の左フォルダー編集
// index.html の順番で読み込むクラシックスクリプト。

function initFolderEditor(doc, popup, notifyParent, updatePreviewBox) {
    // 3. 左フォルダーエディタ
    let editTree = readFolderTree();
    let editPinned = readPinnedFolders();
    const folderListEl = doc.getElementById('folder-editor-list');

    // 編集用のフォルダーとピン留め情報を検証し保存する。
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

    // フォルダー編集UIと各項目の操作を再生成する。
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
                if (editPinned[folderName]) {
                    delete editPinned[folderName];
                } else {
                    editPinned[folderName] = true;
                }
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

    // 保存と再読み込みの操作だけを外部に公開する。
    return { save: saveFoldersFromEditor, reload() {
        editTree = readFolderTree();
        editPinned = readPinnedFolders();
        renderFolderEditor();
    } };
}
