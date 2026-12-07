'use strict';

// アイコンの形式検証
// index.html の順番で読み込むクラシックスクリプト。

// 画像URL・画像データ・短い文字アイコンを検証する。
function normalizeCustomIcon(input) {
    if (typeof input !== 'string') return '';
    const raw = input.trim();
    if (!raw || raw.length > MAX_ICON_LENGTH) return '';

    if (/^data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[a-z0-9+/=]+$/i.test(raw)) {
        return raw;
    }

    if (/^https?:\/\//i.test(raw) || (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(raw) && !/\s/.test(raw))) {
        const imgUrl = normalizeWebUrl(raw, true);
        return imgUrl || '';
    }

    const sanitized = raw.replace(/["'<>\u0000-\u001f\u007f]/g, '').trim();
    if (!sanitized) return '';
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
        const segments = Array.from(new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(sanitized));
        return segments.slice(0, 4).map(s => s.segment).join('');
    }
    return Array.from(sanitized).slice(0, 4).join('');
}

// アイコンが画像として扱える形式か判定する。
function isCustomIconUrl(icon) {
    return typeof icon === 'string' && (/^https?:\/\//i.test(icon) || icon.startsWith('data:image/'));
}
