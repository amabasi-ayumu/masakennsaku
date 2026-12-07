'use strict';

// Steam URLの検証
// index.html の順番で読み込むクラシックスクリプト。

// Web URLに加え、許可されたSteam起動URLだけを受け付ける。
function normalizeShortcutUrl(input, allowMissingScheme = false) {
    if (typeof input !== 'string') return null;
    const raw = input.trim();
    if (raw === 'steam://open/main') return raw;
    const match = /^steam:\/\/(?:rungameid|run)\/([1-9][0-9]{0,9})$/i.exec(raw);
    if (match) return 'steam://rungameid/' + match[1];
    return normalizeWebUrl(raw, allowMissingScheme);
}
