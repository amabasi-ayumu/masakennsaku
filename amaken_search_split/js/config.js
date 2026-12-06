/**
 * ============================================================================
 * js/config.js : アプリケーション全体の定数・初期設定データ
 * ============================================================================
 * 【役割】
 * - IndexedDB や LocalStorage のキー名・ストア名の定義
 * - セキュリティ・パフォーマンス保護のための文字数・容量・登録件数の上限値
 * - 初期状態（未カスタマイズ時）のGoogleアプリ一覧および表示設定
 */

/** IndexedDB のデータベース名とオブジェクトストア名 */
export const DB_NAME = 'MasaSearchDB';
export const STORE_NAME = 'dirHandles';

/** LocalStorage に保存するカスタム設定のキー名 */
export const CUSTOM_SETTINGS_KEY = 'amakenCustomSettings';

/** 各種データの最大許容サイズ・件数（DoS・メモリ枯渇防止用） */
export const MAX_NAME_LENGTH = 160;              // ショートカット・フォルダー名の最大文字数
export const MAX_URL_LENGTH = 4096;              // URL文字列の最大長
export const MAX_ICON_LENGTH = 4096;             // アイコン文字列（絵文字 or Data URI/URL）の最大長
export const MAX_SHORTCUTS = 2000;               // 登録可能な最大アイテム数
export const MAX_IMPORT_SIZE = 2 * 1024 * 1024;  // インポートするJSON/CSVファイルの最大サイズ（2MB）
export const MAX_URL_FILE_SIZE = 64 * 1024;      // 個別の .url / .webloc ファイルの最大サイズ（64KB）

/** 9つのドット（Googleアプリランチャー）の初期アプリ一覧 */
export const DEFAULT_GOOGLE_APPS = [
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

/** ページデザイン・文言の初期設定オブジェクト */
export const DEFAULT_CUSTOM_SETTINGS = {
    siteTitle: '天橋 歩の検索',
    logoText: '天橋 歩の検索',
    logoColor: 'red',
    searchPlaceholder: '天橋 歩の検索',
    searchButtonText: '天橋 歩の検索',
    googleApps: DEFAULT_GOOGLE_APPS
};
