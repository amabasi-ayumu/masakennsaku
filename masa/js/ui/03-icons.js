'use strict';

// アイコン生成
// index.html の順番で読み込むクラシックスクリプト。

// SteamまたはWebの既定アイコンを生成する。
function makeDefaultFavicon(url, size, holder) {
    if (isSteamShortcut(url)) {
        holder.textContent = '🎮';
        holder.setAttribute('aria-hidden', 'true');
        return holder;
    }
    const img = document.createElement('img');
    img.alt = '';
    const hostname = new URL(url).hostname;
    img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=${size}`;
    img.addEventListener('error', () => { img.hidden = true; }, { once: true });
    holder.appendChild(img);
    return holder;
}

// カスタム設定に応じたアイコン要素を生成する。
function makeIcon(url, size, customIcon = '') {
    const holder = document.createElement('div');
    holder.className = size === 32 ? 'icon-wrapper' : 'shortcut-icon';
    const cleanIcon = normalizeCustomIcon(customIcon);

    if (cleanIcon) {
        if (isCustomIconUrl(cleanIcon)) {
            const img = document.createElement('img');
            img.alt = '';
            img.src = cleanIcon;
            img.addEventListener('error', () => {
                img.remove();
                makeDefaultFavicon(url, size, holder);
            }, { once: true });
            holder.appendChild(img);
        } else {
            const glyph = document.createElement('span');
            glyph.className = 'shortcut-custom-glyph';
            glyph.textContent = cleanIcon;
            glyph.setAttribute('aria-hidden', 'true');
            holder.appendChild(glyph);
        }
        return holder;
    }

    return makeDefaultFavicon(url, size, holder);
}
