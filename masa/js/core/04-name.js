'use strict';

// 名称整形・オブジェクト判定
// index.html の順番で読み込むクラシックスクリプト。

// 登録名を整形し、長さや不要な文字を制限する。
function extractCleanName(rawName) {
    if (rawName === null || rawName === undefined) return '';
    let str = String(rawName);
    try { str = decodeURIComponent(str); } catch { /* 不正な%エンコードは原文を使う */ }
    str = str.replace(/<[^>]*>/g, '');
    str = str.replace(/(?:alt|title|src|href|class|id|style)\s*=\s*["'][^"']*["']/gi, '');
    str = str.replace(/(?:alt|title|src|href|class|id|style)\s*=\s*\S+/gi, '');
    if (str.includes('/') || str.includes('\\')) {
        const parts = str.split(/[/\\]/);
        str = parts[parts.length - 1];
    }
    str = str.split('?')[0].split('#')[0].split('=')[0];
    return str.replace(/["'<>\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').replace(/\.(html|htm|url|webloc|json|csv|php|asp|jsp)$/i, '').trim().slice(0, MAX_NAME_LENGTH);
}

// 配列やnullではないオブジェクトかを確認する。
function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}
