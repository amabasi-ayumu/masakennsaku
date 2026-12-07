# 天橋 歩の検索 — 機能別分割版

## 起動方法
ZIPを展開し、`index.html` を開きます。フォルダー構成を維持してください。GitHub Pagesへ配置する場合も、同じ構成でアップロードします。元HTMLの `amabasi.ico` 参照は維持していますが、画像ファイル自体は提供されていないため、必要に応じて index.html と同じ階層に置いてください。

## 編集方法
- `index.html`：メイン画面のHTMLとCSS/JSの読み込み順。
- `css/main/`：共通・PCの見た目。`css/mobile/`：携帯版の上書き。
- `js/`：機能別のJavaScript。クラシックスクリプトとして順番に読み込みます。既存のlocalStorage/IndexedDBキーは維持しています。
- `customizer/html/` と `customizer/css/`：別窓の画面構成と見た目。変更したら `python build_customizer.py`（Windowsでは `py build_customizer.py` も可）を実行し、生成済みJSを更新します。通常利用にPythonは不要です。
- `js/customizer/`：別窓の処理。各エディターは編集状態をクロージャー内に持ち、保存・再読込の入口を公開します。
- `js/events/08-init.js`：メイン画面を初期化する唯一のDOMContentLoaded。イベント登録は機能別ファイルに分離しています。

## 注意
- ファイル名やHTMLのid、JSの読み込み順を変更する場合は参照箇所も確認してください。
- ブラウザーの保存データはオリジンに依存します。URL・ローカルファイルのパス等を変えると、以前の保存データが見えないことがあります。移行前に元画面でバックアップしてください。
- フォルダー選択、Steam起動、ポップアップなどはブラウザー・OSの権限設定に依存します。元コードの機能仕様は維持する方針で、既存ロジックの全面改修は行っていません。
- `00-template.generated.js` は直接編集せず、上記のビルドで更新してください。

## ファイル一覧

| ファイル | 役割 |
|---|---|
| `css/main/01-light.css` | ライトテーマの色変数 |
| `css/main/02-dark.css` | ダークテーマの色変数 |
| `css/main/03-body.css` | ページ全体の配置と基本書式 |
| `css/main/04-header.css` | 上部メニューの外枠 |
| `css/main/05-translate.css` | 翻訳フォーム |
| `css/main/06-action-buttons.css` | 操作ボタンとテーマ切替 |
| `css/main/07-app-launcher.css` | Googleアプリのボタン・吹き出し・一覧 |
| `css/main/08-left-layout.css` | 左ランチャーの外枠・スクロール・フォルダー列 |
| `css/main/09-folder-title-pin.css` | フォルダー見出し・ピン留め |
| `css/main/10-dock-item.css` | 左ランチャーのリンクとアイコン |
| `css/main/11-right-layout.css` | 右ショートカット外枠 |
| `css/main/12-shortcut-item.css` | 右ショートカットのリンク・アイコン・文字 |
| `css/main/13-shortcut-controls.css` | 右ショートカット操作ボタン |
| `css/main/14-search-logo.css` | 中央検索エリアとロゴ |
| `css/main/15-search-form.css` | 検索欄と検索ボタン |
| `css/main/16-common.css` | 共通補助スタイルとPC時の非表示要素 |
| `css/main/17-desktop-order.css` | PCでの上部ボタンの並び順 |
| `css/main/18-shortcut-row.css` | 右側の行とフォーカス時の操作表示 |
| `css/mobile/01-layout.css` | 携帯版のページ基本配置 |
| `css/mobile/02-header.css` | 携帯版上部バー・検索欄 |
| `css/mobile/03-app-launcher.css` | 携帯版Googleアプリメニュー |
| `css/mobile/04-menu.css` | 携帯版の折りたたみ操作メニュー |
| `css/mobile/05-search.css` | 携帯版中央検索 |
| `css/mobile/06-side-layout.css` | 携帯版左右エリアと見出し |
| `css/mobile/07-folders.css` | 携帯版フォルダー展開とリンク |
| `css/mobile/08-shortcuts.css` | 携帯版ショートカットと操作ボタン |
| `css/mobile/09-navigation.css` | 携帯版下部ナビゲーション |
| `css/mobile/10-small.css` | 幅380px以下の調整 |
| `css/mobile/11-extra-small.css` | 幅330px以下の調整 |
| `css/mobile/12-reduced-motion.css` | アニメーション軽減設定 |
| `js/core/01-constants.js` | 保存キー・制限値・初期設定 |
| `js/core/02-state.js` | 共有状態：HTMLフォルダー参照・権限復元・別窓参照 |
| `js/core/03-theme.js` | 初期テーマの判定と適用 |
| `js/validation/01-web-url.js` | Web URLの検証 |
| `js/validation/02-steam-url.js` | Steam URLの検証 |
| `js/validation/03-icon.js` | アイコンの形式検証 |
| `js/validation/04-link.js` | リンクの名称・起動属性 |
| `js/core/04-name.js` | 名称整形・オブジェクト判定 |
| `js/storage/01-local-json.js` | localStorage JSON入出力 |
| `js/data/01-csv.js` | CSV生成・解析 |
| `js/data/02-download.js` | テキストファイル出力 |
| `js/storage/02-shortcuts.js` | 右側の保存データ検証 |
| `js/storage/03-folders.js` | 左側の保存データとピン状態検証 |
| `js/storage/04-custom-settings.js` | 表示設定の検証 |
| `js/ui/01-custom-settings.js` | 表示設定のDOM反映 |
| `js/core/05-open-web.js` | Webページ起動 |
| `js/storage/05-indexeddb.js` | IndexedDBフォルダーハンドル管理 |
| `js/folders/01-restore.js` | フォルダー権限の復元 |
| `js/folders/02-html-select.js` | HTMLフォルダー・ファイル選択 |
| `js/folders/03-html-preview.js` | 隔離HTMLプレビュー |
| `js/folders/04-url-parser.js` | URL・JSON・CSVのフォルダー入力解析 |
| `js/folders/05-url-import.js` | フォルダー一括取り込み |
| `js/ui/02-folder-header.js` | 左側の見出し・ピン・展開 |
| `js/ui/03-icons.js` | アイコン生成 |
| `js/folders/06-render.js` | 左ランチャー描画 |
| `js/folders/07-reset.js` | 左ランチャーリセット |
| `js/shortcuts/01-render.js` | 右ショートカット描画 |
| `js/shortcuts/02-edit.js` | 右ショートカットの追加・編集・移動・削除 |
| `js/backup/01-shortcuts.js` | 右ショートカットのバックアップ |
| `js/backup/02-folders.js` | 左フォルダーのバックアップ |
| `js/ui/04-app-menu.js` | Googleアプリメニュー開閉と配置 |
| `js/ui/05-theme-button.js` | テーマ切替ボタンの表示 |
| `customizer/css/01-theme.css` | 別窓のライト・ダーク色変数 |
| `customizer/css/02-layout.css` | 別窓全体・上部バー |
| `customizer/css/03-tabs-cards.css` | タブ・パネル・カード |
| `customizer/css/04-form.css` | 入力欄・ラベル |
| `customizer/css/05-buttons.css` | 操作ボタン |
| `customizer/css/06-editor.css` | 編集行・アイコン・フォルダー枠 |
| `customizer/css/07-mobile.css` | 別窓の携帯幅対応 |
| `customizer/html/01-header.html` | 別窓の上部バー |
| `customizer/html/02-tabs.html` | タブ切替 |
| `customizer/html/03-general.html` | 基本表示設定パネル |
| `customizer/html/04-shortcuts.html` | 右ショートカット編集パネル |
| `customizer/html/05-folders.html` | 左フォルダー編集パネル |
| `customizer/html/06-apps.html` | Googleアプリ編集パネル |
| `customizer/html/07-backup.html` | 全体保存と復元パネル |
| `js/customizer/01-window.js` | 別窓の起動とテンプレート挿入 |
| `js/customizer/02-preview.js` | 別窓で利用するアイコンプレビュー |
| `js/customizer/03-general.js` | 別窓の基本表示・テーマ編集 |
| `js/customizer/04-shortcuts.js` | 別窓の右ショートカット編集 |
| `js/customizer/05-folders.js` | 別窓の左フォルダー編集 |
| `js/customizer/06-apps.js` | 別窓のGoogleアプリ編集 |
| `js/customizer/07-backup.js` | 別窓の全設定バックアップ・復元・確定 |
| `js/customizer/08-init.js` | 別窓の全体制御・タブ切替・親画面との同期 |
| `js/events/01-global.js` | 画面全体の操作・ストレージ同期イベント |
| `js/events/02-search.js` | 中央・上部検索とGoogle翻訳 |
| `js/events/03-app-menu.js` | アプリメニューと総合カスタマイズ |
| `js/events/04-folders.js` | 左フォルダーの操作イベント |
| `js/events/05-shortcuts.js` | 右ショートカットの操作イベント |
| `js/events/06-theme.js` | テーマの切替と画面幅変更 |
| `js/events/07-mobile.js` | 携帯メニューの開閉とナビゲーション |
| `js/events/08-init.js` | メイン画面の初期化（最後に読み込む） |
| `index.html` | メイン画面HTML・CSS/JS読み込み一覧 |
| `build_customizer.py` | 別窓HTML/CSSを生成JSへ変換（Python標準ライブラリのみ） |
| `js/customizer/00-template.generated.js` | 別窓HTML/CSSの生成結果（編集不要） |

## 確認結果

- JavaScript全49ファイルの構文検査、読み込み順の評価、元コードとの11件の共通処理比較：通過。
- メインCSSの189ルールとメイン・別窓HTMLのID：一致。
- ブラウザー実操作は検証環境の管理者制限によりページを開けなかったため未確認です。
