'use strict';
// 直接開いた場合も設定ページとして起動。旧親画面との互換性も維持する。
(() => {
    const badge = document.getElementById('sync-status');
    let parentInit = null;
    try {
        if (window.opener && !window.opener.closed && typeof window.opener.initCustomizerPopup === 'function') {
            parentInit = window.opener.initCustomizerPopup.bind(window.opener);
        }
    } catch (error) { console.warn('親画面との直接接続は利用できません:', error); }
    const close = () => {
        if (window.opener) window.close();
        else location.href = './原体.html';
    };
    try {
        if (parentInit) parentInit(window, close);
        else if (location.protocol === 'file:') throw new Error('ローカルファイルは検索画面の総合カスタマイズから開いてください。');
        else if (typeof initCustomizerPopup === 'function') initCustomizerPopup(window, close);
        else throw new Error('設定用JavaScriptを読み込めませんでした。');
        badge.textContent = '編集可能・変更は自動保存されます';
    } catch (error) {
        badge.textContent = '初期化失敗：' + error.message;
        badge.style.color = 'var(--danger)';
        document.querySelectorAll('main input, main select, main button, .tab-btn, #save-all-btn').forEach(el => el.disabled = true);
        document.getElementById('close-win-btn').addEventListener('click', close);
        console.error('カスタマイズ画面の初期化失敗:', error);
    }
})();
