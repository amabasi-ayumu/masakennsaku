'use strict';

// 右ショートカットのバックアップ
// index.html の順番で読み込むクラシックスクリプト。

// 右側の登録情報をJSONまたはCSVとして出力する。
function exportShortcuts() {
    const shortcuts = readShortcuts();
    const asJson = confirm('保存形式を選択してください：\n[OK] → JSON形式 (shortcuts.json)\n[キャンセル] → CSV形式 (shortcuts.csv)');
    if (asJson) {
        const exported = shortcuts.map(item => {
            const entry = { name: item.name, url: item.url };
            if (item.icon) entry.icon = item.icon;
            return entry;
        });
        const data = JSON.stringify(exported, null, 2);
        downloadTextFile(data, 'shortcuts.json', 'application/json;charset=utf-8');
    } else {
        const rows = [['名前', 'URL', 'アイコン'], ...shortcuts.map(item => [item.name, item.url, item.icon || ''])];
        downloadTextFile(buildCsvString(rows), 'shortcuts.csv', 'text/csv;charset=utf-8');
    }
}

// 右側のJSON/CSVを検証して取り込む。
async function importShortcuts(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
        if (file.size > MAX_IMPORT_SIZE) throw new Error('ファイルが大きすぎます。');
        const text = await file.text();
        const isCsv = file.name.toLowerCase().endsWith('.csv') || (!text.trim().startsWith('[') && !text.trim().startsWith('{'));
        let candidates = [];

        if (isCsv) {
            const rows = parseCsvString(text);
            rows.forEach((cols, idx) => {
                if (cols.length < 2) return;
                const nameCol = cols[0].trim();
                const urlCol = cols[1].trim();
                const iconCol = (cols[2] || '').trim();
                if (idx === 0 && /^(name|名前|タイトル)$/i.test(nameCol) && /^url$/i.test(urlCol)) return;
                candidates.push({ name: nameCol, url: urlCol, icon: iconCol });
            });
        } else {
            const data = JSON.parse(text);
            if (!Array.isArray(data)) throw new Error('JSON配列ではありません。');
            candidates = data;
        }

        const shortcuts = readShortcuts();
        const indexByUrl = new Map(shortcuts.map((item, idx) => [item.url, idx]));
        let added = 0;
        let updated = 0;
        let rejected = 0;
        for (const item of candidates) {
            if (shortcuts.length >= MAX_SHORTCUTS && !indexByUrl.has(item?.url)) { rejected++; continue; }
            const valid = normalizeShortcut(item);
            if (!valid) { rejected++; continue; }
            if (indexByUrl.has(valid.url)) {
                const existingIdx = indexByUrl.get(valid.url);
                if (valid.icon && shortcuts[existingIdx].icon !== valid.icon) {
                    shortcuts[existingIdx].icon = valid.icon;
                    updated++;
                }
                continue;
            }
            indexByUrl.set(valid.url, shortcuts.length);
            shortcuts.push(valid);
            added++;
        }
        if (writeStoredJSON('myShortcuts', shortcuts)) {
            renderShortcuts();
            const messages = [`${added} 件のショートカットを追加（結合）しました。`];
            if (updated) messages.push(`${updated} 件のアイコン設定を更新しました。`);
            if (rejected) messages.push(`不正なデータ等 ${rejected} 件を除外しました。`);
            alert(messages.join('\n'));
        }
    } catch (error) {
        console.warn('読込エラー:', error);
        alert('ファイルの読み込みに失敗しました。JSON/CSV形式・サイズを確認してください。');
    } finally { event.target.value = ''; }
}
