'use strict';

// 保存キー・制限値・初期設定
// index.html の順番で読み込むクラシックスクリプト。

// IndexedDB・localStorageの既存キー。変更すると保存済みデータを参照できなくなる。
const DB_NAME = 'MasaSearchDB';
const STORE_NAME = 'dirHandles';
const CUSTOM_SETTINGS_KEY = 'amakenCustomSettings';
// 入力サイズ・件数の上限。
const MAX_NAME_LENGTH = 160;
const MAX_URL_LENGTH = 4096;
const MAX_ICON_LENGTH = 4096;
const MAX_SHORTCUTS = 2000;
const MAX_IMPORT_SIZE = 2 * 1024 * 1024;
const MAX_URL_FILE_SIZE = 64 * 1024;

// 初期表示のGoogleアプリ一覧。
const DEFAULT_GOOGLE_APPS = [
    { name: '検索', url: 'https://www.google.co.jp/', icon: 'https://www.google.com/s2/favicons?domain=google.com&sz=64' },
    { name: 'マップ', url: 'https://maps.google.co.jp/', icon: 'https://www.google.com/s2/favicons?domain=maps.google.com&sz=64' },
    { name: 'YouTube', url: 'https://www.youtube.com/', icon: 'https://www.google.com/s2/favicons?domain=youtube.com&sz=64' },
    { name: 'Gmail', url: 'https://mail.google.com/', icon: 'https://www.google.com/s2/favicons?domain=mail.google.com&sz=64' },
    { name: 'ドライブ', url: 'https://drive.google.com/', icon: 'https://www.google.com/s2/favicons?domain=drive.google.com&sz=64' },
    { name: 'カレンダー', url: 'https://calendar.google.com/', icon: 'https://www.google.com/s2/favicons?domain=calendar.google.com&sz=64' },
    { name: '翻訳', url: 'https://translate.google.com/', icon: 'https://www.google.com/s2/favicons?domain=translate.google.com&sz=64' },
    { name: 'フォト', url: 'https://photos.google.com/', icon: 'https://www.google.com/s2/favicons?domain=photos.google.com&sz=64' },
    { name: 'ニュース', url: 'https://news.google.com/', icon: 'https://www.google.com/s2/favicons?domain=news.google.com&sz=64' }
];

// カスタマイズ未設定時に使う既定値。
const DEFAULT_CUSTOM_SETTINGS = {
    siteTitle: '天橋 歩の検索',
    logoText: '天橋 歩の検索',
    logoColor: 'red',
    searchPlaceholder: '天橋 歩の検索',
    searchButtonText: '天橋 歩の検索',
    googleApps: DEFAULT_GOOGLE_APPS
};
