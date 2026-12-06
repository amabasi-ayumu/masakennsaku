/**
 * ============================================================================
 * js/ui-app-menu.js : Googleアプリ一覧（9つのドット）ポップアップ制御
 * ============================================================================
 * 【役割】
 * - 9つのドットボタン（#app-launcher-btn）の真下に吹き出しメニューを配置する位置計算
 * - 吹き出しの三角矢印（--arrow-left）がボタン中央を指すように動的に座標調整
 * - メニューの開閉および外側クリック時の自動クローズ処理
 */

/**
 * 吹き出しメニューの表示座標と上向き矢印の位置を、ボタンの現在位置に合わせて計算・反映します。
 */
export function positionAppMenu() {
    const menu = document.getElementById('app-launcher-menu');
    const btn = document.getElementById('app-launcher-btn');
    if (!menu || !btn || !menu.classList.contains('is-open')) return;

    const rect = btn.getBoundingClientRect();
    const menuWidth = menu.offsetWidth || 280;
    const margin = 10;
    const btnCenterX = rect.left + (rect.width / 2);

    // 画面の左右端からはみ出さないように位置をクランプ
    let left = btnCenterX - (menuWidth / 2);
    left = Math.max(margin, Math.min(left, window.innerWidth - menuWidth - margin));

    menu.style.left = left + 'px';
    menu.style.right = 'auto';
    menu.style.top = (rect.bottom + 10) + 'px';

    // 吹き出しの三角矢印のX座標をボタン中心に合わせる
    const arrowOffset = Math.max(18, Math.min(btnCenterX - left, menuWidth - 18));
    menu.style.setProperty('--arrow-left', arrowOffset + 'px');
}

/**
 * Googleアプリ一覧メニューの開閉状態を設定します。
 * @param {boolean} open - 開く場合は true、閉じる場合は false
 */
export function setAppMenuState(open) {
    const menu = document.getElementById('app-launcher-menu');
    const btn = document.getElementById('app-launcher-btn');
    if (!menu) return;

    menu.classList.toggle('is-open', open);
    if (btn) btn.setAttribute('aria-expanded', String(open));
    if (open) positionAppMenu();
}

/**
 * Googleアプリ一覧メニューの開閉をトグルします。
 * @param {MouseEvent} event
 */
export function toggleAppMenu(event) {
    event.stopPropagation();
    const menu = document.getElementById('app-launcher-menu');
    if (!menu) return;
    setAppMenuState(!menu.classList.contains('is-open'));
}
