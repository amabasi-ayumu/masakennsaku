'use strict';

// 中央・上部検索とGoogle翻訳
// index.html の順番で読み込むクラシックスクリプト。

function bindSearchEvents() {
    document.getElementById('search-form').addEventListener('submit', event => {
        event.preventDefault();
        const query = event.currentTarget.elements.namedItem('q').value;
        if (query) openInBackground('https://www.google.com/search?q=' + encodeURIComponent(query));
    });

    document.getElementById('header-search-form').addEventListener('submit', event => {
        event.preventDefault();
        const query = event.currentTarget.elements.namedItem('q').value;
        if (query) openInBackground('https://www.google.com/search?q=' + encodeURIComponent(query));
    });

    document.getElementById('translate-form').addEventListener('submit', event => {
        event.preventDefault();
        const phrase = event.currentTarget.elements.namedItem('text').value;
        if (phrase) openInBackground('https://translate.google.co.jp/?sl=auto&tl=ja&text=' + encodeURIComponent(phrase) + '&op=translate');
    });
}
