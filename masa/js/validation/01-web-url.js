'use strict';

// Web URLの検証
// index.html の順番で読み込むクラシックスクリプト。

// HTTP/HTTPS URLを検証・正規化する。不正値は null を返す。
function normalizeWebUrl(input, allowMissingScheme = false) {
    if (typeof input !== 'string') return null;
    let raw = input.trim();
    if (!raw || raw.length > MAX_URL_LENGTH || /[\u0000-\u001f\u007f\\\s]/.test(raw)) return null;
    if (allowMissingScheme && !/^[a-z][a-z\d+.-]*:/i.test(raw)) {
        if (raw.includes('://')) return null;
        raw = 'https://' + raw;
    }
    try {
        const parsed = new URL(raw);
        if (!['http:', 'https:'].includes(parsed.protocol)) return null;
        if (!parsed.hostname || parsed.username || parsed.password) return null;
        return parsed.href;
    } catch {
        return null;
    }
}
