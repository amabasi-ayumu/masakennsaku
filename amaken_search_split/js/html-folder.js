/**
 * ============================================================================
 * js/html-folder.js : ローカルHTMLフォルダーの選択・権限復元・隔離プレビュー
 * ============================================================================
 * 【役割】
 * - ユーザーが選択したローカルフォルダー内の `.html` / `.htm` ファイル一覧の保持と更新
 * - ページ再読み込み時の自動復元（すでに許可済みの場合）およびユーザージェスチャーでの権限再要求
 * - File System Access API 非対応環境（スマホ等）での `<input type="file" multiple>` フォールバック
 * - 選択されたローカルHTMLファイルを `sandbox` 付き `<iframe>` 内で安全に隔離プレビューする機能
 */

import { saveDirectoryHandle, loadDirectoryHandle } from './indexeddb.js';

/** モジュール内で管理するHTMLファイル状態 */
let isFolderRestored = false;
let gestureRestoreAttempted = false;
let htmlFolderHandleName = '';
let htmlFileHandles = Object.create(null);

/** 画面再描画用のコールバック関数（循環参照を避けるため初期化時に登録） */
let onFoldersUpdatedCallback = () => {};

/**
 * HTMLファイル一覧が更新された際に呼び出す再描画関数を登録します。
 * @param {() => void} callback
 */
export function setHtmlFolderRenderCallback(callback) {
    onFoldersUpdatedCallback = callback;
}

/** 現在保持しているHTMLフォルダー名とファイルハンドル一覧を返します */
export function getHtmlFolderState() {
    return { htmlFolderHandleName, htmlFileHandles };
}

/** リセット時にHTMLフォルダー状態を初期化します */
export function resetHtmlFolderState() {
    htmlFileHandles = Object.create(null);
    htmlFolderHandleName = '';
    isFolderRestored = false;
    gestureRestoreAttempted = true;
    showRestoreButton(false);
}

/**
 * 「🔄 フォルダを許可して復元」ボタンの表示／非表示を切り替えます。
 * @param {boolean} visible
 */
export function showRestoreButton(visible) {
    const btn = document.getElementById('restore-folder-btn');
    if (btn) btn.hidden = !visible;
}

/**
 * ディレクトリハンドル内を走査し、HTMLファイルのみを抽出して状態に格納します。
 * @param {FileSystemDirectoryHandle} directory
 */
async function processDirectoryHandle(directory) {
    const handles = Object.create(null);
    for await (const entry of directory.values()) {
        if (entry.kind !== 'file' || !/\.html?$/i.test(entry.name)) continue;
        handles[entry.name] = entry;
    }
    htmlFolderHandleName = directory.name;
    htmlFileHandles = handles;
    onFoldersUpdatedCallback();

    if (Object.keys(handles).length === 0) {
        alert('HTMLファイルが見つかりませんでした。');
    }
}

/**
 * ページ読み込み直後に、権限が既に許可されていればユーザー操作なしで自動復元を試みます。
 */
export async function attemptSilentRestore() {
    const handle = await loadDirectoryHandle();
    if (!handle) return;
    try {
        if (await handle.queryPermission({ mode: 'read' }) === 'granted') {
            await processDirectoryHandle(handle);
            isFolderRestored = true;
        } else {
            showRestoreButton(true);
        }
    } catch (error) {
        console.warn('自動復元エラー:', error);
        showRestoreButton(true);
    }
}

/**
 * ユーザーのクリックまたはキー入力を契機に、保存済みフォルダーの読み取り権限を要求して復元します。
 */
export async function attemptGestureRestore() {
    if (isFolderRestored || gestureRestoreAttempted) return;
    const handle = await loadDirectoryHandle();
    if (!handle) return;

    gestureRestoreAttempted = true;
    try {
        const options = { mode: 'read' };
        if ((await handle.queryPermission(options)) !== 'granted') {
            if (await handle.requestPermission(options) !== 'granted') return;
        }
        await processDirectoryHandle(handle);
        isFolderRestored = true;
        showRestoreButton(false);
    } catch (error) {
        console.warn('復元エラー:', error);
    }
}

/**
 * 「🔄 フォルダを許可して復元」ボタン押下時に強制的に復元ダイアログを呼び出します。
 */
export async function forceRestoreHtmlFolder() {
    gestureRestoreAttempted = false;
    await attemptGestureRestore();
}

/**
 * スマホや非対応ブラウザ向けに、選択された複数のHTMLファイルをリストへ読み込みます。
 * @param {Event} event
 */
export function importHtmlFiles(event) {
    const files = Array.from(event.target.files || []).filter(file => /\.html?$/i.test(file.name));
    event.target.value = '';
    if (!files.length) return;

    htmlFileHandles = Object.create(null);
    for (const file of files) {
        // FileSystemFileHandle と同じインターフェース（getFile）でラップする
        htmlFileHandles[file.name] = { getFile: async () => file };
    }
    htmlFolderHandleName = '選択したHTML';
    isFolderRestored = false;
    showRestoreButton(false);
    onFoldersUpdatedCallback();
}

/**
 * 「📁 HTMLフォルダー」ボタン押下時の処理。
 * 対応ブラウザではディレクトリピッカーを開き、非対応環境ではファイル選択へフォールバックします。
 */
export async function selectHtmlFolder() {
    if (typeof window.showDirectoryPicker !== 'function') {
        document.getElementById('html-files-fallback-input').click();
        return;
    }
    try {
        const directory = await window.showDirectoryPicker({ id: 'masaHtmlFolderPicker' });
        await saveDirectoryHandle(directory);
        await processDirectoryHandle(directory);
        isFolderRestored = true;
        showRestoreButton(false);
    } catch (error) {
        if (error.name !== 'AbortError') {
            console.warn('フォルダー選択に失敗:', error);
        }
    }
}

/**
 * ローカルのHTMLファイルを新しいタブ内の `sandbox` 付き `<iframe>` で隔離プレビューします。
 * 親ウィンドウへのアクセス（window.opener）やLocalStorageへの不正アクセスを遮断します。
 * @param {{ getFile: () => Promise<File> }} entry
 */
export async function openHTML(entry) {
    const tab = window.open('about:blank', '_blank');
    if (!tab) {
        alert('新しいタブを開けませんでした。');
        return;
    }
    tab.opener = null;

    try {
        const file = await entry.getFile();
        const blobUrl = URL.createObjectURL(file);
        const doc = tab.document;
        doc.title = 'HTMLプレビュー（隔離表示）';
        doc.body.style.margin = '0';

        // allow-same-origin を付与しないことで、親ページと同じオリジン権限を与えない
        const frame = doc.createElement('iframe');
        frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups');
        frame.setAttribute('referrerpolicy', 'no-referrer');
        frame.setAttribute('title', '隔離されたHTMLプレビュー');
        frame.style.cssText = 'display:block;width:100vw;height:100vh;border:0;';
        frame.src = blobUrl;
        doc.body.appendChild(frame);

        frame.addEventListener('load', () => {
            setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
        }, { once: true });
        frame.addEventListener('error', () => URL.revokeObjectURL(blobUrl), { once: true });
    } catch (error) {
        console.error('HTMLを開けませんでした:', error);
        tab.close();
        alert('ファイルを開けませんでした。');
    }
}
