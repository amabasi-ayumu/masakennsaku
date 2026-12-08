'use strict';

// カスタマイズ画面専用の起動処理。
// defer で読み込むため、HTMLの構築後に実行される。
const statusBadge = document.getElementById('sync-status');

try {
    // 親画面が保持する既存のカスタマイズ処理を呼び出す。
    // 同一オリジン（同一プロトコル・ホスト・ポート）での配信が必要。
    if (!window.opener || window.opener.closed) {
        throw new Error('元の検索画面から開いてください。');
    }
    if (typeof window.opener.initCustomizerPopup !== 'function') {
        throw new Error('元の検索画面の初期化処理が見つかりません。');
    }
    window.opener.initCustomizerPopup(window);
    statusBadge.textContent = '元画面とリアルタイム連動中';
} catch (error) {
    // 接続できない状態で編集できるように見せない。
    statusBadge.textContent = '接続失敗：元画面から開いてください';
    statusBadge.style.color = 'var(--danger)';
    document.querySelectorAll('main input, main select, main button, .tab-btn, #save-all-btn').forEach(element => {
        element.disabled = true;
    });
    document.getElementById('close-win-btn').addEventListener('click', () => window.close());
    console.error('カスタマイズ画面の初期化に失敗しました。', error);
    if (location.protocol === 'file:') {
        statusBadge.textContent = '接続失敗：ローカルサーバー経由で開いてください';
    }
}
