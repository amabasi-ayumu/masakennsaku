'use strict';

// リンクの名称・起動属性
// index.html の順番で読み込むクラシックスクリプト。

// URLから登録時の既定名を生成する。
function shortcutDefaultName(url) {
    if (url === 'steam://open/main') return 'Steam';
    if (url.startsWith('steam://rungameid/')) return 'Steamゲーム ' + url.split('/').pop();
    return new URL(url).hostname;
}

// Steam起動リンクかを判定する。
function isSteamShortcut(url) {
    return typeof url === 'string' && url.startsWith('steam://');
}

// リンク先と別タブ・安全属性を設定する。
function prepareShortcutLink(anchor, url) {
    anchor.href = url;
    if (!isSteamShortcut(url)) {
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
    } else {
        anchor.title = 'Steamアプリで開く（確認が表示される場合があります）';
    }
}
