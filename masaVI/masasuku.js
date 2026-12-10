'use strict';
// ===== ./modules/00-quality-storage.js =====

// 01. 保存領域：旧キーは読み取り専用。新しい状態は1キーで確定する。
const MasaQualityStore = (() => {
    const stateKey = 'masaV:state:v2';
    const legacyKeys = ['myTheme','amakenCustomSettings','myShortcuts','myFolderFavoritesTree','myPinnedFolders'];
    const maxChars = 1_500_000;
    const parse = (raw, fallback) => { try { return raw == null ? fallback : JSON.parse(raw); } catch { return fallback; } };
    function read() {
        const raw = localStorage.getItem(stateKey);
        if (raw !== null) {
            const state = JSON.parse(raw);
            if (!state || state.version !== 2 || !state.values || typeof state.values !== 'object' || Array.isArray(state.values) || !Array.isArray(state.history)) throw new Error('masaVの保存データが破損しています。元データを上書きせず処理を中止しました。');
            return state;
        }
        const values = Object.create(null);
        for (const key of legacyKeys) { const value = localStorage.getItem(key); if (value !== null) values[key] = value; }
        return { version: 2, values, history: [] };
    }
    function entries(values) {
        const right = parse(values.myShortcuts, []);
        const left = parse(values.myFolderFavoritesTree, {folders:{}})?.folders;
        const out = [];
        if (Array.isArray(right)) for (const item of right) if (item && typeof item.url === 'string') out.push({side:'right', folder:'', item});
        if (left && typeof left === 'object') for (const [folder, list] of Object.entries(left)) if (Array.isArray(list)) for (const item of list) if (item && typeof item.url === 'string') out.push({side:'left',folder,item});
        return out;
    }
    const identity = e => JSON.stringify([e.side,e.folder,e.item.url]);
    function commit(changes, removeHistoryId = null) {
        const previous = read();
        const values = Object.assign(Object.create(null), previous.values);
        for (const [key, value] of Object.entries(changes)) {
            if (value === null) delete values[key]; else values[key] = String(value);
        }
        const currentIds = new Set(entries(values).map(identity));
        const removed = entries(previous.values).filter(e => !currentIds.has(identity(e)));
        const now = new Date().toISOString();
        const history = [...removed.map((e,i) => ({...e, at:now, id: `${now}-${i}-${Math.random().toString(36).slice(2)}`})), ...previous.history.filter(e => e.id !== removeHistoryId)].slice(0,100);
        const state = {version:2, values, history};
        let raw = JSON.stringify(state);
        // 履歴の古い項目から削減する。現行データは削らない。
        while (raw.length > maxChars && state.history.length) { state.history.pop(); raw = JSON.stringify(state); }
        if (raw.length > maxChars) throw new Error('保存データが上限（約150万文字）を超えました。不要な項目を減らしてください。');
        // setItem は1回だけ。失敗時は直前の値が残る。
        localStorage.setItem(stateKey, raw);
    }
    return Object.freeze({stateKey, read, commit,
        getItem: key => { const values=read().values; return Object.hasOwn(values,key) ? values[key] : null; },
        setItem: (key,value) => commit({[key]:value}),
        removeItem: key => commit({[key]:null}),
        migrate: () => { if (localStorage.getItem(stateKey) === null) commit({}); }
    });
})();
// 02. 全設定の厳格検証。異常項目が1つでもあれば確定しない。
function masaRestoreBundle(parsed) {
    if (!isPlainObject(parsed) || parsed.version !== 1) throw new Error('対応する全設定JSON（version 1）ではありません。');
    if (!['auto','dark','light'].includes(parsed.theme)) throw new Error('テーマが不正です。');
    if (!Array.isArray(parsed.shortcuts) || !isPlainObject(parsed.folderTree) || !isPlainObject(parsed.folderTree.folders) || !isPlainObject(parsed.pinnedFolders) || !isPlainObject(parsed.customSettings)) throw new Error('必須の設定項目が不足しています。');
    function validateItems(list, label) {
        if (!Array.isArray(list) || list.length > MAX_SHORTCUTS) throw new Error(label+'：件数または形式が不正です。');
        const seen = new Set();
        return list.map(item => {
            const valid = normalizeShortcut(item);
            if (!valid || seen.has(valid.url)) throw new Error(label+'：不正または重複したURLがあります。');
            seen.add(valid.url); return valid;
        });
    }
    const shortcuts = validateItems(parsed.shortcuts,'右ショートカット');
    const folders = Object.create(null); let total = 0;
    for (const [name,list] of Object.entries(parsed.folderTree.folders)) {
        const cleaned = extractCleanName(name);
        if (!cleaned || Object.hasOwn(folders,cleaned)) throw new Error('フォルダー名が不正または重複しています。');
        folders[cleaned] = validateItems(list,cleaned); total += folders[cleaned].length;
    }
    if (total > MAX_SHORTCUTS) throw new Error('左側の登録件数が上限を超えています。');
    const pins = Object.create(null);
    for (const [name,val] of Object.entries(parsed.pinnedFolders)) { if (val !== true || !name || name.length > MAX_NAME_LENGTH) throw new Error('ピン留め設定が不正です。'); pins[name] = true; }
    const cfg = parsed.customSettings;
    const custom = {};
    for (const [key,limit] of Object.entries({siteTitle:80,logoText:40,searchPlaceholder:60,searchButtonText:40})) {
        if (typeof cfg[key] !== 'string' || !cfg[key].trim() || cfg[key].length > limit) throw new Error('表示設定が不正です：'+key);
        custom[key] = sanitizeDisplayLabel(cfg[key],DEFAULT_CUSTOM_SETTINGS[key],limit);
    }
    if (!['red','blue','yellow','green'].includes(cfg.logoColor)) throw new Error('ロゴの色が不正です。');
    custom.logoColor = cfg.logoColor;
    if (!Array.isArray(cfg.googleApps) || !cfg.googleApps.length || cfg.googleApps.length > 18) throw new Error('Googleアプリ設定が不正です。');
    custom.googleApps = cfg.googleApps.map(app => {
        const url = isPlainObject(app) && normalizeWebUrl(app.url,true);
        if (!url) throw new Error('GoogleアプリのURLが不正です。');
        return {name:sanitizeDisplayLabel(app.name,new URL(url).hostname,24),url,icon:normalizeCustomIcon(app.icon)};
    });
    MasaQualityStore.commit({myTheme:parsed.theme === 'auto' ? null : parsed.theme, [CUSTOM_SETTINGS_KEY]:JSON.stringify(custom),myShortcuts:JSON.stringify(shortcuts),myFolderFavoritesTree:JSON.stringify({folders}),myPinnedFolders:JSON.stringify(pins)});
}
// 03. CSVの数式解釈を抑制。JSONは原本保存用として従来形式を維持。
function masaSafeCsvCell(value) {
    let text = value == null ? '' : String(value);
    if (/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(text)) text = "'" + text;
    return /[",\r\n]/.test(text) ? '"'+text.replace(/"/g,'""')+'"' : text;
}


// ===== ./modules/01-quality-ui.js =====

// 01. ネイティブprompt/confirmを、操作名が明確なモーダルへ置換する。
function masaAsk(message, initial, {doc=document, confirmOnly=false, positive='確定する'}={}) {
    return new Promise(resolve => {
        const dialog = doc.createElement('dialog');
        if (typeof dialog.showModal !== 'function') { resolve(confirmOnly ? doc.defaultView.confirm(message) : doc.defaultView.prompt(message,initial)); return; }
        dialog.className='masa-quality-dialog'; dialog.setAttribute('aria-label',confirmOnly?'操作の確認':'入力');
        const form=doc.createElement('form'); form.method='dialog';
        const label=doc.createElement('label'); label.textContent=message; label.style.whiteSpace='pre-wrap'; form.append(label);
        const field=doc.createElement('input'); field.type='text'; field.value=initial ?? ''; field.maxLength=4096;
        if(!confirmOnly) label.append(field);
        const actions=doc.createElement('div'); actions.className='masa-quality-actions';
        const cancel=doc.createElement('button'); cancel.type='button'; cancel.textContent='キャンセル';
        const ok=doc.createElement('button'); ok.type='submit'; ok.textContent=positive; actions.append(cancel,ok); form.append(actions); dialog.append(form);
        let result=confirmOnly?false:null;
        cancel.addEventListener('click',()=>dialog.close());
        form.addEventListener('submit',event=>{event.preventDefault();result=confirmOnly?true:field.value;dialog.close();});
        dialog.addEventListener('close',()=>{dialog.remove();resolve(result);},{once:true});
        doc.body.append(dialog); dialog.showModal(); (confirmOnly?cancel:field).focus();
    });
}
const masaPrompt = (message,initial='') => masaAsk(message,initial);
const masaConfirm = (message,doc=document) => masaAsk(message,'',{doc,confirmOnly:true,positive:'実行する'});
// 02. 履歴：現在の登録を上書きせず、選択した項目だけ追加する。
function masaRestoreHistory(id) {
    const record=MasaQualityStore.read().history.find(e=>e.id===id);
    if(!record) throw new Error('履歴が見つかりません。');
    const item=normalizeShortcut(record.item); if(!item) throw new Error('復元できないURLです。');
    if(record.side==='right') {
        const list=readShortcuts();
        if(!list.some(e=>e.url===item.url)) {if(list.length>=MAX_SHORTCUTS)throw new Error('登録上限です。');list.push(item);}
        MasaQualityStore.commit({myShortcuts:JSON.stringify(list)},id);
    } else {
        const tree=readFolderTree(); const name=extractCleanName(record.folder)||'URLリスト';
        if(!Object.hasOwn(tree.folders,name))tree.folders[name]=[];
        if(!tree.folders[name].some(e=>e.url===item.url)) {if(Object.values(tree.folders).reduce((n,l)=>n+l.length,0)>=MAX_SHORTCUTS)throw new Error('登録上限です。');tree.folders[name].push(item);}
        MasaQualityStore.commit({myFolderFavoritesTree:JSON.stringify(tree)},id);
    }
    renderFavorites();renderShortcuts();
}
function masaShowHistory(){
    const dialog=document.createElement('dialog');dialog.className='masa-quality-dialog';dialog.setAttribute('aria-label','削除・変更履歴');
    const title=document.createElement('h2');title.textContent='削除・変更履歴';dialog.append(title);
    const note=document.createElement('p');note.textContent='URL削除・置換・フォルダー移動等で消えた登録を最大100件記録します。HTMLファイル自体は記録しません。';dialog.append(note);
    const list=document.createElement('div');list.className='masa-history-list';dialog.append(list);
    function draw(){list.replaceChildren();const records=MasaQualityStore.read().history;if(!records.length){list.textContent='履歴はありません。';return;}
        records.forEach(e=>{const row=document.createElement('div');row.className='masa-history-row';const text=document.createElement('span');text.textContent=`${e.side==='left'?'左：'+e.folder:'右'} / ${e.item.name || e.item.url} / ${new Date(e.at).toLocaleString('ja-JP')}`;const button=document.createElement('button');button.textContent='復元';button.addEventListener('click',()=>{try{masaRestoreHistory(e.id);draw();}catch(err){alert(err.message);}});row.append(text,button);list.append(row);});}
    const close=document.createElement('button');close.textContent='閉じる';close.addEventListener('click',()=>dialog.close());dialog.append(close);dialog.addEventListener('close',()=>dialog.remove(),{once:true});draw();document.body.append(dialog);dialog.showModal();
}
// 03. 初めての利用者向け説明と任意のサンプル追加。
function masaShowHelp(){
    const dialog=document.createElement('dialog');dialog.className='masa-quality-dialog';dialog.setAttribute('aria-label','使い方');
    const h=document.createElement('h2');h.textContent='まさ検索の使い方';dialog.append(h);
    const instructions=[['左側：切替環境','HTMLフォルダーやURL集を用途に応じて選択。ピン留めで展開状態を保持。左保存で登録URLを保存できます。'],['中央：検索','キーワードを入力してGoogle検索。上部では翻訳やGoogleアプリを利用できます。'],['右側：固定環境','常用サイトやSteamを登録。総合カスタマイズから名前やアイコン、全体設定を管理します。'],['保存と注意事項','JSONを原本のバックアップに推奨。CSVは表計算向け。ローカルHTMLのファイル本体は設定JSONに含まれません。別版と保存領域を分離しています。']];
    for(const [title,body] of instructions){const sub=document.createElement('h3');sub.textContent=title;const p=document.createElement('p');p.textContent=body;dialog.append(sub,p);}
    const sample=document.createElement('button');sample.textContent='サンプルを左側に追加';sample.addEventListener('click',()=>{try{const tree=readFolderTree();const name='サンプル資料';const items=tree.folders[name]||[];const examples=[{name:'MDN Web Docs',url:'https://developer.mozilla.org/ja/'},{name:'GitHub',url:'https://github.com/'}];for(const item of examples)if(!items.some(e=>e.url===item.url))items.push(item);tree.folders[name]=items;if(Object.values(tree.folders).reduce((n,l)=>n+l.length,0)>MAX_SHORTCUTS)throw new Error('登録上限です。');if(writeStoredJSON('myFolderFavoritesTree',tree)){renderFavorites();sample.textContent='追加済み';sample.disabled=true;}}catch(err){alert(err.message);}});
    const close=document.createElement('button');close.textContent='閉じる';close.addEventListener('click',()=>dialog.close());const actions=document.createElement('div');actions.className='masa-quality-actions';actions.append(sample,close);dialog.append(actions);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
}
function masaInitQualityUI(){
    // 旧HTMLでも起動できるよう、追加ボタンがなければ既存メニューに補う。
    const anchor = document.getElementById('add-shortcut-btn');
    for (const [id, label, handler] of [
        ['masa-help-btn', '使い方', masaShowHelp],
        ['masa-history-btn', '削除・変更履歴', masaShowHistory]
    ]) {
        let button = document.getElementById(id);
        if (!button && anchor?.parentElement) {
            button = document.createElement('button');
            button.type = 'button'; button.id = id;
            button.className = 'action-btn'; button.textContent = label;
            anchor.parentElement.appendChild(button);
        }
        if (button) button.addEventListener('click', handler);
    }
    // 上部メニューが複数行になったときも固定パネルが重ならないようにする。
    const header=document.querySelector('.favorites-bar');
    const update=()=>document.documentElement.style.setProperty('--masa-header-height',`${Math.ceil(header.getBoundingClientRect().height)+8}px`);
    if (header) { update(); if(typeof ResizeObserver==='function')new ResizeObserver(update).observe(header);else window.addEventListener('resize',update); }
}


// ===== ./modules/02-quality-preview.js =====

// 選択したフォルダー内の直接参照だけを読み取る。隔離iframeの権限は緩めない。
let masaPreviewDirectory = null;
function masaLocalPath(ref, base='') {
    if (!ref || /^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(ref) || ref.includes('\\')) return null;
    const result = base.split('/').filter(Boolean);
    const clean = ref.split(/[?#]/)[0];
    for (const raw of clean.split('/')) {
        let part;try{part=decodeURIComponent(raw);}catch{return null;}
        if(!part || part==='.')continue;
        if(part==='..'){if(!result.length)return null;result.pop();continue;}
        if(/[\\/\u0000]/.test(part))return null;result.push(part);
    }
    return result.length?result:null;
}
async function masaReadAsset(parts) {
    let dir=masaPreviewDirectory;
    for(const part of parts.slice(0,-1))dir=await dir.getDirectoryHandle(part);
    const file=await (await dir.getFileHandle(parts.at(-1))).getFile();
    if(file.size>4*1024*1024)throw new Error('単一素材が4MBを超えています。');
    return file;
}
function masaDataURL(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});}
async function masaBuildPreview(file) {
    if(file.size>8*1024*1024)throw new Error('HTMLが8MBを超えています。');
    if(!masaPreviewDirectory)return file;
    const parsed=new DOMParser().parseFromString(await file.text(),'text/html');
    let bytes=file.size;const missing=[];
    // base要素による参照先変更を防ぎ、選択フォルダー基準に統一する。
    parsed.querySelectorAll('base').forEach(e=>e.remove());
    async function asset(ref,base=''){
        const path=masaLocalPath(ref,base);if(!path)return null;
        const f=await masaReadAsset(path);bytes+=f.size;if(bytes>16*1024*1024)throw new Error('素材の合計が16MBを超えました。');return {f,path};
    }
    async function cssText(text,base){
        const regex=/url\(\s*(['"]?)([^'"()]+)\1\s*\)/gi;
        const matches=[...text.matchAll(regex)];let output='',offset=0;
        for(const match of matches){output+=text.slice(offset,match.index);let replacement=match[0];try{const a=await asset(match[2].trim(),base);if(a)replacement=`url("${await masaDataURL(a.f)}")`;}catch{missing.push(match[2]);}output+=replacement;offset=match.index+match[0].length;}
        return output+text.slice(offset);
    }
    for(const element of parsed.querySelectorAll('link[rel~="stylesheet"][href],script[src],img[src],source[src],audio[src],video[src],video[poster]')){
        const attr=element.hasAttribute('src')?'src':element.hasAttribute('href')?'href':'poster';const ref=element.getAttribute(attr);
        try{const a=await asset(ref);if(!a)continue;
            if(element.tagName==='LINK'){
                const content=await cssText(await a.f.text(),a.path.slice(0,-1).join('/'));
                element.setAttribute(attr,await masaDataURL(new Blob([content],{type:'text/css'})));
            }else if(element.tagName==='SCRIPT'){
                if(element.getAttribute('type')==='module'){missing.push(ref+'（moduleは非対応）');continue;}
                element.setAttribute(attr,await masaDataURL(new Blob([await a.f.text()],{type:'text/javascript'})));
            }else element.setAttribute(attr,await masaDataURL(a.f));
        }catch(err){missing.push(ref+'：'+err.message);}
    }
    for(const style of parsed.querySelectorAll('style'))style.textContent=await cssText(style.textContent,'');
    if(missing.length)console.warn('HTMLプレビュー：未解決素材',missing);
    return new Blob(['<!DOCTYPE html>\n'+parsed.documentElement.outerHTML],{type:'text/html;charset=utf-8'});
}


// ===== ./modules/10-core.js =====
     

     // ============================================================================
     //  amasuku.js : 機能別コード案内
     // 01 URL・Steam・アイコン検証  02 名前／JSON・CSV処理  03 保存データの検証
     // 04 Web起動                05 IndexedDB          06 HTMLフォルダー操作
     // 07 HTMLプレビュー         08 フォルダー一括入力    09 左ランチャー描画・編集
     // 10 右ショートカット       11 JSON・CSV入出力     12 イベント・初期化
     // 13 総合カスタマイズ（別窓）
     // ============================================================================

     // IndexedDBおよびlocalStorageの保存キー・入力上限の定数定義
     const DB_NAME = 'MasaSearchDB_masaV_v2';
     const STORE_NAME = 'dirHandles';
     const CUSTOM_SETTINGS_KEY = 'amakenCustomSettings';
     const MAX_NAME_LENGTH = 160;
     const MAX_URL_LENGTH = 4096;
     const MAX_ICON_LENGTH = 4096;
     const MAX_SHORTCUTS = 2000;
     const MAX_IMPORT_SIZE = 8 * 1024 * 1024;
     const MAX_URL_FILE_SIZE = 64 * 1024;

     // 9つのドットボタン（Googleアプリ一覧）の初期9項目データ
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

     // ページ表示設定のデフォルト値
     const DEFAULT_CUSTOM_SETTINGS = {
         siteTitle: 'まさ検索',
         logoText: 'まさ検索',
         logoColor: 'red',
         searchPlaceholder: 'まさ検索',
         searchButtonText: 'まさ検索',
         googleApps: DEFAULT_GOOGLE_APPS
     };

     // 実行時状態管理フラグ（HTMLフォルダー復元状態・ファイルハンドル一覧・別窓参照）
     let isFolderRestored = false;
     let gestureRestoreAttempted = false;
     let htmlFolderHandleName = '';
     let htmlFileHandles = Object.create(null);
     let customizerWindowRef = null;

     // 現在有効にすべきカラーテーマ（dark / light）を判定（手動保存がなければOS設定を参照）
     function getEffectiveTheme() {
         let savedTheme = null; try { savedTheme = MasaQualityStore.getItem('myTheme'); } catch (error) { console.warn(error); }
         if (savedTheme === 'dark' || savedTheme === 'light') return savedTheme;
         return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
     }

     try { MasaQualityStore.migrate(); } catch (error) { console.error("保存領域の移行ができませんでした。元データは保持されています。", error); }
     const initialTheme = getEffectiveTheme();
     document.documentElement.setAttribute('data-theme', initialTheme);


// ===== ./modules/11-validation.js =====


     // ============================================================================
     // 01. URLの検証とSteam対応・カスタムアイコン検証
     // ============================================================================
     // 通常のWeb URL（http: / https:）を検証・正規化する（危険なスキームや認証付きURLを除外）
     function normalizeWebUrl(input, allowMissingScheme = false) {
         if (typeof input !== 'string') return null;
         let raw = input.trim();
         if (!raw || raw.length > MAX_URL_LENGTH || /[\u0000-\u001f\u007f\\\s]/.test(raw)) return null;
         if (allowMissingScheme && !/^[a-z][a-z\d+.-]*:/i.test(raw)) {
             if (raw.includes('://')) return null;
             raw = 'https://' + raw;
         }
         try {
             const parsed = new URL(raw);
             if (!['http:', 'https:'].includes(parsed.protocol)) return null;
             if (!parsed.hostname || parsed.username || parsed.password) return null;
             return parsed.href;
         } catch {
             return null;
         }
     }

     // ショートカット用URLを検証・正規化する（http/https に加えて steam:// 起動URLに対応）
     function normalizeShortcutUrl(input, allowMissingScheme = false) {
         if (typeof input !== 'string') return null;
         const raw = input.trim();
         if (raw === 'steam://open/main') return raw;
         const match = /^steam:\/\/(?:rungameid|run)\/([1-9][0-9]{0,9})$/i.exec(raw);
         if (match) return 'steam://rungameid/' + match[1];
         return normalizeWebUrl(raw, allowMissingScheme);
     }

     // カスタムアイコン入力値（Base64画像 / 画像URL / 絵文字・最大4書記素）を検証・無害化する
     function normalizeCustomIcon(input) {
         if (typeof input !== 'string') return '';
         const raw = input.trim();
         if (!raw || raw.length > MAX_ICON_LENGTH) return '';

         if (/^data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[a-z0-9+/=]+$/i.test(raw)) {
             return raw;
         }

         if (/^https?:\/\//i.test(raw) || (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(raw) && !/\s/.test(raw))) {
             const imgUrl = normalizeWebUrl(raw, true);
             return imgUrl || '';
         }

         const sanitized = raw.replace(/["'<>\u0000-\u001f\u007f]/g, '').trim();
         if (!sanitized) return '';
         if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
             const segments = Array.from(new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(sanitized));
             return segments.slice(0, 4).map(s => s.segment).join('');
         }
         return Array.from(sanitized).slice(0, 4).join('');
     }

     function isCustomIconUrl(icon) {
         return typeof icon === 'string' && (/^https?:\/\//i.test(icon) || icon.startsWith('data:image/'));
     }

     function shortcutDefaultName(url) {
         if (url === 'steam://open/main') return 'Steam';
         if (url.startsWith('steam://rungameid/')) return 'Steamゲーム ' + url.split('/').pop();
         return new URL(url).hostname;
     }

     function isSteamShortcut(url) {
         return typeof url === 'string' && url.startsWith('steam://');
     }

     // リンク要素（<a>）にURLと安全なターゲット属性を設定（Webは別タブ、Steamは同一遷移）
     function prepareShortcutLink(anchor, url) {
         anchor.href = url;
         if (!isSteamShortcut(url)) {
             anchor.target = '_blank';
             anchor.rel = 'noopener noreferrer';
         } else {
             anchor.title = 'Steamアプリで開く（確認が表示される場合があります）';
         }
     }


// ===== ./modules/12-data-utils.js =====


     // ============================================================================
     // 02. 名称整形・共通データ処理（JSON・CSVユーティリティ含む）
     // ============================================================================
     // ファイル名やタイトル文字列から不要なHTMLタグ・属性・パス・拡張子を除去して整形する
     function extractCleanName(rawName) {
         if (rawName === null || rawName === undefined) return '';
         let str = String(rawName);
         try { str = decodeURIComponent(str); } catch { /* 不正な%エンコードは原文を使う */ }
         str = str.replace(/<[^>]*>/g, '');
         str = str.replace(/(?:alt|title|src|href|class|id|style)\s*=\s*["'][^"']*["']/gi, '');
         str = str.replace(/(?:alt|title|src|href|class|id|style)\s*=\s*\S+/gi, '');
         if (str.includes('/') || str.includes('\\')) {
             const parts = str.split(/[/\\]/);
             str = parts[parts.length - 1];
         }
         str = str.split('?')[0].split('#')[0].split('=')[0];
         return str.replace(/["'<>\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').replace(/\.(html|htm|url|webloc|json|csv|php|asp|jsp)$/i, '').trim().slice(0, MAX_NAME_LENGTH);
     }

     function isPlainObject(value) {
         return value !== null && typeof value === 'object' && !Array.isArray(value);
     }

     // localStorageからJSONデータを安全に読み込む（破損データ時はバックアップキーへ退避）
     function readStoredJSON(key, fallback) {
         let raw;
         try { raw = MasaQualityStore.getItem(key); } catch (error) {
             console.warn('保存データを取得できません:', key, error);
             return fallback;
         }
         if (raw === null) return fallback;
         try { return JSON.parse(raw); } catch (error) {
             console.warn('保存データの形式が不正です:', key, error);
             try {
                 const backupKey = key + '__invalid_backup';
                 if (MasaQualityStore.getItem(backupKey) === null) MasaQualityStore.setItem(backupKey, raw);
             } catch { /* 保存容量不足でも画面動作は継続 */ }
             return fallback;
         }
     }

     // localStorageへJSONデータを安全に書き込む（容量超過時はアラート通知）
     function writeStoredJSON(key, value) {
         try {
             MasaQualityStore.setItem(key, JSON.stringify(value));
             return true;
         } catch (error) {
             console.error('保存処理に失敗:', key, error);
             alert('保存できませんでした。ブラウザーの保存容量・設定を確認してください。');
             return false;
         }
     }

     function escapeCsvCell(value) { return masaSafeCsvCell(value); }

     // 2次元配列からExcelでも文字化けしないUTF-8 BOM付きCSV文字列を生成する
     function buildCsvString(rows) {
         return '\uFEFF' + rows.map(row => row.map(escapeCsvCell).join(',')).join('\r\n');
     }

     // CSVテキストをパースして2次元配列に変換する（ダブルクォート囲み・セル内改行対応）
     function parseCsvString(text) {
         const clean = text.replace(/^\uFEFF/, '');
         const rows = [];
         let row = [];
         let cell = '';
         let inQuotes = false;

         for (let i = 0; i < clean.length; i++) {
             const ch = clean[i];
             const next = clean[i + 1];
             if (inQuotes) {
                 if (ch === '"' && next === '"') {
                     cell += '"';
                     i++;
                 } else if (ch === '"') {
                     inQuotes = false;
                 } else {
                     cell += ch;
                 }
             } else {
                 if (ch === '"') {
                     inQuotes = true;
                 } else if (ch === ',') {
                     row.push(cell);
                     cell = '';
                 } else if (ch === '\r' && next === '\n') {
                     row.push(cell);
                     rows.push(row);
                     row = [];
                     cell = '';
                     i++;
                 } else if (ch === '\n' || ch === '\r') {
                     row.push(cell);
                     rows.push(row);
                     row = [];
                     cell = '';
                 } else {
                     cell += ch;
                 }
             }
         }
         if (cell.length > 0 || row.length > 0) {
             row.push(cell);
             rows.push(row);
         }
         return rows.filter(r => r.some(c => c.trim() !== ''));
     }

     // 文字列データをBlob化して指定ファイル名でブラウザからダウンロードさせる
     function downloadTextFile(content, filename, mimeType) {
         const blob = new Blob([content], { type: mimeType });
          if (blob.size > MAX_IMPORT_SIZE) { alert("保存ファイルが読み込み上限を超えています。"); return; }
          const url = URL.createObjectURL(blob);
         const a = document.createElement('a');
         a.href = url;
         a.download = filename;
         document.body.appendChild(a);
         a.click();
         a.remove();
         setTimeout(() => URL.revokeObjectURL(url), 1000);
     }


// ===== ./modules/13-settings.js =====


     // ============================================================================
     // 03. 保存済みショートカット・フォルダー・カスタム設定の検証
     // ============================================================================
     function normalizeShortcut(item) {
         if (!isPlainObject(item)) return null;
         const url = normalizeShortcutUrl(item.url);
         if (!url) return null;
         const name = extractCleanName(item.name) || shortcutDefaultName(url);
         const icon = normalizeCustomIcon(item.icon);
         return icon ? { name, url, icon } : { name, url };
     }

     // localStorageから右ショートカット一覧を読み込み、重複URLや不正データを除外して返す
     function readShortcuts() {
         const stored = readStoredJSON('myShortcuts', []);
         if (!Array.isArray(stored)) return [];
         const shortcuts = [];
         const seen = new Set();
         for (const item of stored) {
             const valid = normalizeShortcut(item);
             if (!valid || seen.has(valid.url)) continue;
             shortcuts.push(valid);
             seen.add(valid.url);
             if (shortcuts.length >= MAX_SHORTCUTS) break;
         }
         return shortcuts;
     }

     // localStorageから左ランチャーのフォルダーツリーを読み込み、検証済みオブジェクトを返す
     function readFolderTree() {
         const stored = readStoredJSON('myFolderFavoritesTree', { folders: {} });
         const folders = Object.create(null);
         if (!isPlainObject(stored) || !isPlainObject(stored.folders)) return { folders };
         let total = 0;
         for (const [rawName, rawItems] of Object.entries(stored.folders)) {
             if (!Array.isArray(rawItems)) continue;
             const folderName = extractCleanName(rawName) || 'URLリスト';
             if (!Object.hasOwn(folders, folderName)) folders[folderName] = [];
             const seen = new Set(folders[folderName].map(item => item.url));
             for (const item of rawItems) {
                 const valid = normalizeShortcut(item);
                 if (!valid || seen.has(valid.url)) continue;
                 folders[folderName].push(valid);
                 seen.add(valid.url);
                 if (++total >= MAX_SHORTCUTS) return { folders };
             }
         }
         return { folders };
     }

     function readPinnedFolders() {
         const stored = readStoredJSON('myPinnedFolders', {});
         const pinned = Object.create(null);
         if (!isPlainObject(stored)) return pinned;
         for (const [key, value] of Object.entries(stored)) {
             if (value === true) pinned[key] = true;
         }
         return pinned;
     }

     function sanitizeDisplayLabel(value, fallback, maxLen = 60) {
         if (typeof value !== 'string') return fallback;
         const cleaned = value.replace(/["'<>\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
         return cleaned || fallback;
     }

     function readCustomSettings() {
         const stored = readStoredJSON(CUSTOM_SETTINGS_KEY, null);
         const base = {
             siteTitle: DEFAULT_CUSTOM_SETTINGS.siteTitle,
             logoText: DEFAULT_CUSTOM_SETTINGS.logoText,
             logoColor: DEFAULT_CUSTOM_SETTINGS.logoColor,
             searchPlaceholder: DEFAULT_CUSTOM_SETTINGS.searchPlaceholder,
             searchButtonText: DEFAULT_CUSTOM_SETTINGS.searchButtonText,
             googleApps: DEFAULT_GOOGLE_APPS.map(app => ({ ...app }))
         };
         if (!isPlainObject(stored)) return base;

         base.siteTitle = sanitizeDisplayLabel(stored.siteTitle, DEFAULT_CUSTOM_SETTINGS.siteTitle, 80);
         base.logoText = sanitizeDisplayLabel(stored.logoText, DEFAULT_CUSTOM_SETTINGS.logoText, 40);
         if (['red', 'blue', 'yellow', 'green'].includes(stored.logoColor)) {
             base.logoColor = stored.logoColor;
         }
         base.searchPlaceholder = sanitizeDisplayLabel(stored.searchPlaceholder, DEFAULT_CUSTOM_SETTINGS.searchPlaceholder, 60);
         base.searchButtonText = sanitizeDisplayLabel(stored.searchButtonText, DEFAULT_CUSTOM_SETTINGS.searchButtonText, 40);

         if (Array.isArray(stored.googleApps) && stored.googleApps.length > 0) {
             const validApps = [];
             for (const item of stored.googleApps) {
                 if (!isPlainObject(item)) continue;
                 const url = normalizeWebUrl(item.url, true);
                 if (!url) continue;
                 const name = sanitizeDisplayLabel(item.name, new URL(url).hostname, 24);
                 const icon = normalizeCustomIcon(item.icon);
                 validApps.push({ name, url, icon });
                 if (validApps.length >= 18) break;
             }
             if (validApps.length > 0) base.googleApps = validApps;
         }
         return base;
     }

     // 読み込んだカスタム設定をDOM要素（タイトル・ロゴ・検索窓・Googleアプリメニュー・テーマ）へ反映する
     function applyCustomSettings() {
         const settings = readCustomSettings();
         document.title = settings.siteTitle;
          const mobileBrand = document.querySelector(".mobile-brand");
          if (mobileBrand) mobileBrand.textContent = settings.logoText;

         const logoSpan = document.getElementById('main-logo-text');
         if (logoSpan) {
             logoSpan.textContent = settings.logoText;
             logoSpan.className = settings.logoColor;
         }

         const mainSearchInput = document.getElementById('main-search-input');
         if (mainSearchInput) mainSearchInput.placeholder = settings.searchPlaceholder;

         const headerSearchInput = document.querySelector('#header-search-form .search-input');
         if (headerSearchInput) headerSearchInput.placeholder = settings.searchPlaceholder;

         const mainSearchBtn = document.getElementById('main-search-btn');
         if (mainSearchBtn) mainSearchBtn.textContent = settings.searchButtonText;

         const appGrid = document.getElementById('app-launcher-grid');
         if (appGrid) {
             appGrid.replaceChildren();
             for (const app of settings.googleApps) {
                 const a = document.createElement('a');
                 a.className = 'app-item';
                 a.href = app.url;
                 a.target = '_blank';
                 a.rel = 'noopener noreferrer';

                 const cleanIcon = normalizeCustomIcon(app.icon);
                 if (cleanIcon && !isCustomIconUrl(cleanIcon)) {
                     const glyph = document.createElement('div');
                     glyph.className = 'app-custom-glyph';
                     glyph.textContent = cleanIcon;
                     glyph.setAttribute('aria-hidden', 'true');
                     a.appendChild(glyph);
                 } else {
                     const img = document.createElement('img');
              img.loading = 'lazy'; img.decoding = 'async';
                     img.alt = app.name;
                     const hostname = new URL(app.url).hostname;
                     img.src = cleanIcon || `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
                     img.addEventListener('error', () => {
                         img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
                     }, { once: true });
                     a.appendChild(img);
                 }

                 const span = document.createElement('span');
                 span.className = 'app-label';
                 span.textContent = app.name;
                 a.appendChild(span);
                 appGrid.appendChild(a);
             }
         }

         const currentTheme = getEffectiveTheme();
         document.documentElement.setAttribute('data-theme', currentTheme);
         const themeBtn = document.getElementById('theme-toggle');
         if (themeBtn) updateThemeButtonLabel(currentTheme, themeBtn);
     }


// ===== ./modules/14-navigation.js =====


     // ============================================================================
     // 04. Webページを開く
     // ============================================================================
     function openInBackground(url) {
         const safeUrl = normalizeWebUrl(url);
         if (!safeUrl) return;
         window.open(safeUrl, '_blank', 'noopener,noreferrer');
     }


// ===== ./modules/15-indexeddb.js =====


     // ============================================================================
     // 05. IndexedDB：HTMLフォルダーの参照管理
     // ============================================================================
     // IndexedDBデータベースを開く（初回はオブジェクトストアを作成）
     function openDB() {
         return new Promise((resolve, reject) => {
             const request = indexedDB.open(DB_NAME, 1);
             request.onupgradeneeded = (event) => {
                 const db = event.target.result;
                 if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
             };
             request.onsuccess = () => resolve(request.result);
             request.onerror = () => reject(request.error);
         });
     }

     async function saveDirectoryHandle(handle) {
         try {
             const db = await openDB();
             await new Promise((resolve, reject) => {
                 const tx = db.transaction(STORE_NAME, 'readwrite');
                 tx.objectStore(STORE_NAME).put(handle, 'htmlFolder');
                 tx.oncomplete = resolve;
                 tx.onerror = () => reject(tx.error);
             });
             db.close();
         } catch (error) { console.error('フォルダー保存エラー:', error); }
     }

     async function loadDirectoryHandle() {
         try {
             const db = await openDB();
             const result = await new Promise((resolve, reject) => {
                 const tx = db.transaction(STORE_NAME, 'readonly');
                 const request = tx.objectStore(STORE_NAME).get('htmlFolder');
                 request.onsuccess = () => resolve(request.result);
                 request.onerror = () => reject(request.error);
             });
             db.close();
             return result;
         } catch (error) { console.warn('フォルダー復元エラー:', error); return null; }
     }

     async function removeDirectoryHandle() {
         try {
             const db = await openDB();
             await new Promise((resolve, reject) => {
                 const tx = db.transaction(STORE_NAME, 'readwrite');
                 tx.objectStore(STORE_NAME).delete('htmlFolder');
                 tx.oncomplete = resolve;
                 tx.onerror = () => reject(tx.error);
             });
             db.close();
         } catch (error) { console.warn('フォルダー削除エラー:', error); }
     }


// ===== ./modules/16-html-folder.js =====


     // ============================================================================
     // 06. HTMLフォルダーの選択・権限復元
     // ============================================================================
     function showRestoreButton(visible) {
         document.getElementById('restore-folder-btn').hidden = !visible;
     }

     // ページ読み込み時に、すでに読み取り権限が許可されていれば自動復元を試みる
     async function attemptSilentRestore() {
         const handle = await loadDirectoryHandle();
         if (!handle) return;
         try {
             if (await handle.queryPermission({ mode: 'read' }) === 'granted') {
                 await processDirectoryHandle(handle);
                 isFolderRestored = true;
             } else showRestoreButton(true);
         } catch (error) { console.warn('自動復元エラー:', error); showRestoreButton(true); }
     }

     // クリックやキー入力を契機に、フォルダー読み取り権限のダイアログを出して復元する
     async function attemptGestureRestore() {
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
         } catch (error) { console.warn('復元エラー:', error); }
     }

     async function forceRestoreHtmlFolder() {
         gestureRestoreAttempted = false;
         await attemptGestureRestore();
     }

     async function processDirectoryHandle(directory) {
          masaPreviewDirectory = directory;
         const handles = Object.create(null);
         for await (const entry of directory.values()) {
             if (entry.kind !== 'file' || !/\.html?$/i.test(entry.name)) continue;
             handles[entry.name] = entry;
         }
         htmlFolderHandleName = directory.name;
         htmlFileHandles = handles;
         renderFavorites();
         if (Object.keys(handles).length === 0) alert('HTMLファイルが見つかりませんでした。');
     }

     function importHtmlFiles(event) {
          masaPreviewDirectory = null;
         const files = Array.from(event.target.files || []).filter(file => /\.html?$/i.test(file.name));
         event.target.value = '';
         if (!files.length) return;
         htmlFileHandles = Object.create(null);
         for (const file of files) {
             htmlFileHandles[file.name] = { getFile: async () => file };
         }
         htmlFolderHandleName = '選択したHTML';
         isFolderRestored = false;
         showRestoreButton(false);
         renderFavorites();
     }

     // 「📁 HTMLフォルダー」ボタン押下時の処理（非対応環境ではファイル選択へフォールバック）
     async function selectHtmlFolder() {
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
             if (error.name !== 'AbortError') console.warn('フォルダー選択に失敗:', error);
         }
     }


// ===== ./modules/17-preview.js =====


     // ============================================================================
     // 07. ローカルHTMLの隔離プレビュー
     // ============================================================================
     // ローカルHTMLファイルを新しいタブ内の sandbox 付き iframe で安全に隔離プレビュー表示する
     async function openHTML(entry) {
         const tab = window.open('about:blank', '_blank');
         if (!tab) { alert('新しいタブを開けませんでした。'); return; }
         tab.opener = null;
         try {
             const file = await entry.getFile();
             const previewFile = await masaBuildPreview(file);
              const blobUrl = URL.createObjectURL(previewFile);
             const doc = tab.document;
             doc.title = 'HTMLプレビュー（隔離表示）';
             doc.body.style.margin = '0';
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


// ===== ./modules/18-url-import.js =====


     // ============================================================================
     // 08. フォルダーからの一括インポート（.url / .webloc / .json / .csv）
     // ============================================================================
     function parseUrlFile(text, extension) {
         let candidate = '';
         if (extension === '.url') {
             candidate = text.match(/^URL\s*=\s*(.*?)\s*$/im)?.[1] || '';
         } else {
             candidate = text.match(/<string>\s*([^<]+?)\s*<\/string>/i)?.[1] || '';
             candidate = candidate.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
         }
         return normalizeShortcutUrl(candidate);
     }

     function extractFolderEntriesFromText(text, isCsv, fileFolderName = 'URLリスト') {
         const entries = [];
         const cleanFileFolder = extractCleanName(fileFolderName) || 'URLリスト';

         if (isCsv) {
             const rows = parseCsvString(text);
             rows.forEach((cols, idx) => {
                 if (cols.length >= 3) {
                     const col0 = cols[0].trim();
                     const col1 = cols[1].trim();
                     const col2 = cols[2].trim();
                     const col3 = (cols[3] || '').trim();

                     if (idx === 0) {
                         if (/^(folder|フォルダー|フォルダー名|フォルダ)$/i.test(col0) && /^url$/i.test(col2)) return;
                         if (/^(name|名前|タイトル)$/i.test(col0) && /^url$/i.test(col1)) return;
                     }

                     if (normalizeShortcutUrl(col1) && !normalizeShortcutUrl(col2)) {
                         entries.push({ folderName: cleanFileFolder, name: col0, url: col1, icon: col2 });
                     } else {
                         entries.push({ folderName: cleanFileFolder, name: col1, url: col2, icon: col3 });
                     }
                 } else if (cols.length === 2) {
                     const nameCol = cols[0].trim();
                     const urlCol = cols[1].trim();
                     if (idx === 0 && /^(name|名前|タイトル)$/i.test(nameCol) && /^url$/i.test(urlCol)) return;
                     entries.push({ folderName: cleanFileFolder, name: nameCol, url: urlCol, icon: '' });
                 }
             });
         } else {
             const data = JSON.parse(text);
             if (Array.isArray(data)) {
                 for (const item of data) {
                     if (isPlainObject(item)) {
                         entries.push({
                             folderName: cleanFileFolder,
                             name: item.name,
                             url: item.url,
                             icon: item.icon || ''
                         });
                     }
                 }
             } else {
                 const folderMap = isPlainObject(data) && isPlainObject(data.folders) ? data.folders : (isPlainObject(data) ? data : null);
                 if (!folderMap) throw new Error('JSON形式が不正です。');
                 for (const items of Object.values(folderMap)) {
                     if (!Array.isArray(items)) continue;
                     for (const item of items) {
                         if (isPlainObject(item)) {
                             entries.push({
                                 folderName: cleanFileFolder,
                                 name: item.name,
                                 url: item.url,
                                 icon: item.icon || ''
                             });
                         }
                     }
                 }
             }
         }
         return entries;
     }

     // 「📁 URLを追加」から選択されたディレクトリ内の .url / .webloc / .json / .csv を一括取込
     async function importUrlFolder(event) {
         const files = event.target.files;
         if (!files || files.length === 0) return;
         const tree = readFolderTree();
         let added = 0;
         let ignored = 0;
         let total = Object.values(tree.folders).reduce((sum, list) => sum + list.length, 0);

         for (const file of files) {
             const lowerName = file.name.toLowerCase();
             const isUrlOrWebloc = lowerName.endsWith('.webloc') || lowerName.endsWith('.url');
             const isJsonOrCsv = lowerName.endsWith('.json') || lowerName.endsWith('.csv');
             if (!isUrlOrWebloc && !isJsonOrCsv) continue;

             if (total >= MAX_SHORTCUTS) { ignored++; continue; }

             const pathParts = (file.webkitRelativePath || file.name).split('/');
             const parentFolderName = pathParts.length >= 2
                 ? extractCleanName(pathParts[pathParts.length - 2]) || 'URLリスト'
                 : 'URLリスト';

             if (isUrlOrWebloc) {
                 const extension = lowerName.endsWith('.webloc') ? '.webloc' : '.url';
                 if (file.size > MAX_URL_FILE_SIZE) { ignored++; continue; }
                 try {
                     const url = parseUrlFile(await file.text(), extension);
                     if (!url) { ignored++; continue; }
                     if (!Object.hasOwn(tree.folders, parentFolderName)) tree.folders[parentFolderName] = [];
                     if (tree.folders[parentFolderName].some(item => item.url === url)) continue;
                     tree.folders[parentFolderName].push({ name: extractCleanName(file.name) || shortcutDefaultName(url), url });
                     added++;
                     total++;
                 } catch (error) { console.warn('URLファイルの解析に失敗:', file.name, error); ignored++; }
             } else if (isJsonOrCsv) {
                 if (file.size > MAX_IMPORT_SIZE) { ignored++; continue; }
                 try {
                     const text = await file.text();
                     const isCsv = lowerName.endsWith('.csv');
                     const fileFolderName = extractCleanName(file.name) || parentFolderName;
                     const entries = extractFolderEntriesFromText(text, isCsv, fileFolderName);

                     for (const entry of entries) {
                         if (total >= MAX_SHORTCUTS) { ignored++; continue; }
                         const valid = normalizeShortcut({ name: entry.name, url: entry.url, icon: entry.icon });
                         if (!valid) { ignored++; continue; }
                         const targetFolder = extractCleanName(entry.folderName) || fileFolderName;
                         if (!Object.hasOwn(tree.folders, targetFolder)) tree.folders[targetFolder] = [];
                         if (tree.folders[targetFolder].some(item => item.url === valid.url)) continue;
                         tree.folders[targetFolder].push(valid);
                         added++;
                         total++;
                     }
                 } catch (error) { console.warn('JSON/CSVファイルの解析に失敗:', file.name, error); ignored++; }
             }
         }

         if (added && writeStoredJSON('myFolderFavoritesTree', tree)) {
             renderFavorites();
             alert(`${added} 件のショートカットを追加しました。` + (ignored ? `\n無効なデータ等 ${ignored} 件を除外しました。` : ''));
         } else if (!added) {
             alert('追加可能なショートカットはありませんでした。' + (ignored ? `\n無効なデータ等 ${ignored} 件を除外しました。` : ''));
         }
         event.target.value = '';
     }


// ===== ./modules/19-left-launcher.js =====


     // ============================================================================
     // 09. 左ランチャーの画面生成・入れ替え・アイコンカスタマイズ
     // ============================================================================
     function createFolderHeader(titleText, column) {
         const header = document.createElement('div');
         header.className = 'folder-title';
         const inner = document.createElement('div');
         inner.className = 'folder-title-inner';
         const label = document.createElement('span');
         label.append(document.createTextNode('📁 '));
         const title = document.createElement('span');
         title.className = 'title-text';
         title.textContent = titleText;
         label.appendChild(title);
         const pinButton = document.createElement('button');
         pinButton.type = 'button';
         pinButton.className = 'pin-btn';
         pinButton.title = 'フォルダーを固定 / 解除';
         const pinned = readPinnedFolders();
         if (Object.hasOwn(pinned, titleText)) {
             pinButton.textContent = '📌';
             column.classList.add('pinned');
         } else pinButton.textContent = '📍';
         pinButton.addEventListener('click', event => {
             event.stopPropagation();
             const next = readPinnedFolders();
             if (column.classList.contains('pinned')) {
                 column.classList.remove('pinned');
                 delete next[titleText];
                 pinButton.textContent = '📍';
             } else {
                 column.classList.add('pinned');
                 next[titleText] = true;
                 pinButton.textContent = '📌';
             }
             if (!writeStoredJSON('myPinnedFolders', next)) renderFavorites();
         });
         const expandButton = document.createElement('button');
         expandButton.type = 'button';
         expandButton.className = 'folder-expand-btn';
         expandButton.textContent = '開く';
         expandButton.setAttribute('aria-expanded', 'false');
         expandButton.setAttribute('aria-label', titleText + 'を開く');
         expandButton.addEventListener('click', () => {
             const open = column.classList.toggle('mobile-expanded');
             expandButton.setAttribute('aria-expanded', String(open));
             expandButton.setAttribute('aria-label', titleText + (open ? 'を閉じる' : 'を開く'));
             expandButton.textContent = open ? '閉じる' : '開く';
         });
         inner.append(label, pinButton, expandButton);
         header.appendChild(inner);
         return header;
     }

     function makeDefaultFavicon(url, size, holder) {
         if (isSteamShortcut(url)) {
             holder.textContent = '🎮';
             holder.setAttribute('aria-hidden', 'true');
             return holder;
         }
         const img = document.createElement('img');
              img.loading = 'lazy'; img.decoding = 'async';
         img.alt = '';
         const hostname = new URL(url).hostname;
         img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=${size}`;
         img.addEventListener('error', () => { img.hidden = true; }, { once: true });
         holder.appendChild(img);
         return holder;
     }

     function makeIcon(url, size, customIcon = '') {
         const holder = document.createElement('div');
         holder.className = size === 32 ? 'icon-wrapper' : 'shortcut-icon';
         const cleanIcon = normalizeCustomIcon(customIcon);

         if (cleanIcon) {
             if (isCustomIconUrl(cleanIcon)) {
                 const img = document.createElement('img');
              img.loading = 'lazy'; img.decoding = 'async';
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

     // 左ランチャーの現在展開中（モバイル用）フォルダー名を記録して再描画後も維持する
     function getExpandedMobileFolders() {
         const expanded = new Set();
         document.querySelectorAll('#launcher-content .folder-col.mobile-expanded .title-text').forEach(el => {
             if (el.textContent) expanded.add(el.textContent);
         });
         return expanded;
     }

     // 左ランチャー内のアイテムアイコンを変更する
     async function editFolderFavoriteIcon(event, folderName, index) {
         event.preventDefault();
         event.stopPropagation();
         const tree = readFolderTree();
         const items = tree.folders[folderName];
         const target = items && items[index];
         if (!target) return;

         const current = target.icon || '';
         const input = await masaPrompt(
             `「${target.name}」のアイコンを設定:\n` +
             `・絵文字や文字（例: 📺, 🛒, ★）\n` +
             `・画像のURL（例: https://example.com/icon.png）\n` +
             `※空欄にして確定するを押すと標準アイコンに戻ります。`,
             current
         );
         if (input === null) return;

         const trimmed = input.trim();
         if (!trimmed) {
             delete target.icon;
         } else {
             const validIcon = normalizeCustomIcon(trimmed);
             if (!validIcon) {
                 alert('アイコンの入力内容が無効です。絵文字・短い文字、または有効な画像URLを入力してください。');
                 return;
             }
             target.icon = validIcon;
         }

         if (writeStoredJSON('myFolderFavoritesTree', tree)) renderFavorites();
     }

     // 左ランチャー内のアイテムの並び順を上下に入れ替える
     function moveFolderFavorite(event, folderName, index, direction) {
         event.preventDefault();
         event.stopPropagation();
         const tree = readFolderTree();
         const items = tree.folders[folderName];
         if (!items) return;
         const target = index + direction;
         if (target < 0 || target >= items.length) return;
         const item = items.splice(index, 1)[0];
         items.splice(target, 0, item);
         if (writeStoredJSON('myFolderFavoritesTree', tree)) renderFavorites();
     }

     // 左ランチャー内のアイテムを削除する
     async function deleteFolderFavorite(event, folderName, index) {
         event.preventDefault();
         event.stopPropagation();
         const selected = readFolderTree().folders[folderName]?.[index];
         if (!selected || !await masaConfirm('フォルダー内のこのリンクを削除しますか？')) return;
         const tree = readFolderTree();
         const items = tree.folders[folderName];
         if (!items) return;
         const selectedIndex = items.findIndex(item => item.url === selected.url);
          if (selectedIndex < 0) return;
          items.splice(selectedIndex, 1);
          const pinned = readPinnedFolders();
          if (items.length === 0) { delete tree.folders[folderName]; delete pinned[folderName]; }
          try { MasaQualityStore.commit({myFolderFavoritesTree:JSON.stringify(tree),myPinnedFolders:JSON.stringify(pinned)}); renderFavorites(); }
          catch (err) { alert(err.message); }
     }

     // 左ランチャー全体（HTMLファイル群＋保存済みURLフォルダー群）を再描画する
     function renderFavorites() {
         const expandedFolders = getExpandedMobileFolders();
         const content = document.getElementById('launcher-content');
         content.replaceChildren();
         let count = 0;
         if (Object.keys(htmlFileHandles).length > 0) {
             count++;
             const col = document.createElement('div');
             col.className = 'folder-col';
             const htmlTitle = extractCleanName(htmlFolderHandleName);
             col.appendChild(createFolderHeader(htmlTitle, col));
             if (expandedFolders.has(htmlTitle)) {
                 col.classList.add('mobile-expanded');
                 const expBtn = col.querySelector('.folder-expand-btn');
                 if (expBtn) {
                     expBtn.setAttribute('aria-expanded', 'true');
                     expBtn.textContent = '閉じる';
                 }
             }
             for (const [name, entry] of Object.entries(htmlFileHandles)) {
                 const a = document.createElement('a');
                 a.className = 'dock-btn html-file-link';
                 a.href = '#';
                 a.addEventListener('click', event => { event.preventDefault(); openHTML(entry); });
                 const wrapper = document.createElement('div');
                 wrapper.className = 'icon-wrapper';
                 const img = document.createElement('img');
              img.loading = 'lazy'; img.decoding = 'async';
                 img.alt = '';
                 img.src = 'data:image/svg+xml;charset=UTF-8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%239aa0a6"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" /></svg>';
                 wrapper.appendChild(img);
                 const span = document.createElement('span');
                 span.className = 'text';
                 span.textContent = extractCleanName(name);
                 a.append(wrapper, span);
                 col.appendChild(a);
             }
             content.appendChild(col);
         }
         const tree = readFolderTree();
         for (const [folderName, items] of Object.entries(tree.folders)) {
             if (!items.length) continue;
             count++;
             const col = document.createElement('div');
             col.className = 'folder-col';
             const cleanFolder = extractCleanName(folderName);
             col.appendChild(createFolderHeader(cleanFolder, col));
             if (expandedFolders.has(cleanFolder)) {
                 col.classList.add('mobile-expanded');
                 const expBtn = col.querySelector('.folder-expand-btn');
                 if (expBtn) {
                     expBtn.setAttribute('aria-expanded', 'true');
                     expBtn.textContent = '閉じる';
                 }
             }
             items.forEach((favorite, index) => {
                 const a = document.createElement('a');
                 a.className = 'dock-btn';
                 prepareShortcutLink(a, favorite.url);
                 const cleanItemName = extractCleanName(favorite.name);
                 const span = document.createElement('span');
                 span.className = 'text';
                 span.textContent = cleanItemName;
                 a.append(makeIcon(favorite.url, 32, favorite.icon), span);

                 const controls = document.createElement('div');
                 controls.className = 'shortcut-controls';
                 for (const [label, title, className, action] of [
                     ['✎', 'アイコン変更', 'ctrl-btn edit-icon-btn', event => editFolderFavoriteIcon(event, folderName, index)],
                     ['▲', '上へ移動', 'ctrl-btn' + (index === 0 ? ' disabled' : ''), event => moveFolderFavorite(event, folderName, index, -1)],
                     ['▼', '下へ移動', 'ctrl-btn' + (index === items.length - 1 ? ' disabled' : ''), event => moveFolderFavorite(event, folderName, index, 1)],
                     ['×', '削除', 'ctrl-btn del-btn', event => deleteFolderFavorite(event, folderName, index)]
                 ]) {
                     const button = document.createElement('button');
                     button.type = 'button';
                     button.className = className;
                     button.textContent = label;
                     button.title = title;
                     button.setAttribute('aria-label', cleanItemName + '：' + title);
                     button.disabled = className.includes('disabled');
                     button.addEventListener('click', action);
                     controls.appendChild(button);
                 }

                 const row = document.createElement('div');
                 row.className = 'dock-row';
                 row.append(a, controls);
                 col.appendChild(row);
             });
             content.appendChild(col);
         }
         if (!count) {
             const col = document.createElement('div');
             col.className = 'folder-col';
             const label = document.createElement('div');
             label.className = 'folder-title';
             label.textContent = '📁';
             col.appendChild(label);
             content.appendChild(col);
         }
     }

     async function clearFavorites() {
         if (!await masaConfirm('左側に読み込んだリストをすべて消去してリセットしますか？\n（※HTMLフォルダの保存情報もクリアされます）')) return;
         try { MasaQualityStore.commit({myFolderFavoritesTree:null,myPinnedFolders:null}); } catch (err) { alert(err.message); return; }
          masaPreviewDirectory = null;
         htmlFileHandles = Object.create(null);
         htmlFolderHandleName = '';
         isFolderRestored = false;
         gestureRestoreAttempted = true;
         await removeDirectoryHandle();
         showRestoreButton(false);
         renderFavorites();
     }


// ===== ./modules/20-right-shortcuts.js =====


     // ============================================================================
     // 10. 右ショートカットの表示・編集・アイコンカスタマイズ
     // ============================================================================
     // 右サイドバーのショートカット一覧と操作ボタン（✎ / ▲ / ▼ / ×）を再描画する
     function renderShortcuts() {
         const container = document.getElementById('shortcut-list');
         container.replaceChildren();
         const shortcuts = readShortcuts();
         shortcuts.forEach((sc, index) => {
             const a = document.createElement('a');
             a.className = 'shortcut';
             prepareShortcutLink(a, sc.url);
             const span = document.createElement('span');
             span.className = 'text';
             span.textContent = sc.name;
             const controls = document.createElement('div');
             controls.className = 'shortcut-controls';
             for (const [label, title, className, action] of [
                 ['✎', 'アイコン変更', 'ctrl-btn edit-icon-btn', event => editShortcutIcon(event, index)],
                 ['▲', '上へ移動', 'ctrl-btn' + (index === 0 ? ' disabled' : ''), event => moveShortcut(event, index, -1)],
                 ['▼', '下へ移動', 'ctrl-btn' + (index === shortcuts.length - 1 ? ' disabled' : ''), event => moveShortcut(event, index, 1)],
                 ['×', '削除', 'ctrl-btn del-btn', event => deleteShortcut(event, index)]
             ]) {
                 const button = document.createElement('button');
                 button.type = 'button';
                 button.className = className;
                 button.textContent = label;
                 button.title = title;
                 button.setAttribute('aria-label', sc.name + '：' + title);
                 button.disabled = className.includes('disabled');
                 button.addEventListener('click', action);
                 controls.appendChild(button);
             }
             a.append(makeIcon(sc.url, 64, sc.icon), span);
             const row = document.createElement('div');
             row.className = 'shortcut-row';
             row.append(a, controls);
             container.appendChild(row);
         });
     }

     async function editShortcutIcon(event, index) {
         event.preventDefault();
         event.stopPropagation();
         const shortcuts = readShortcuts();
         const target = shortcuts[index];
         if (!target) return;

         const current = target.icon || '';
         const input = await masaPrompt(
             `「${target.name}」のアイコンを設定:\n` +
             `・絵文字や文字（例: 📺, 🛒, ★）\n` +
             `・画像のURL（例: https://example.com/icon.png）\n` +
             `※空欄にして確定するを押すと標準アイコンに戻ります。`,
             current
         );
         if (input === null) return;

         const trimmed = input.trim();
         if (!trimmed) {
             delete target.icon;
         } else {
             const validIcon = normalizeCustomIcon(trimmed);
             if (!validIcon) {
                 alert('アイコンの入力内容が無効です。絵文字・短い文字、または有効な画像URLを入力してください。');
                 return;
             }
             target.icon = validIcon;
         }

         if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
     }

     function moveShortcut(event, index, direction) {
         event.preventDefault();
         event.stopPropagation();
         const shortcuts = readShortcuts();
         const target = index + direction;
         if (target < 0 || target >= shortcuts.length) return;
         const item = shortcuts.splice(index, 1)[0];
         shortcuts.splice(target, 0, item);
         if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
     }

     async function deleteShortcut(event, index) {
         event.preventDefault();
         event.stopPropagation();
         const selected = readShortcuts()[index];
         if (!selected || !await masaConfirm('このショートカットを削除しますか？')) return;
         const shortcuts = readShortcuts();
         const selectedIndex = shortcuts.findIndex(item => item.url === selected.url);
         if (selectedIndex < 0) return;
         shortcuts.splice(selectedIndex, 1);
         if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
     }

     async function addShortcut() {
         const name = await masaPrompt('ショートカットの名前を入力:\n（例: Yahoo!ニュース）');
         if (!name) return;
         const rawUrl = await masaPrompt('URLを入力:\n（例: https://news.yahoo.co.jp）\nSteamゲーム: steam://rungameid/123456\nSteam本体: steam://open/main');
         if (!rawUrl) return;
         const url = normalizeShortcutUrl(rawUrl, true);
         if (!url) { alert('URLが無効です。http(s) URL、または指定形式のSteam起動URLのみ使用できます。'); return; }
         let shortcuts = readShortcuts();
         if (shortcuts.length >= MAX_SHORTCUTS) { alert('登録数の上限に達しました。'); return; }
         if (shortcuts.some(item => item.url === url)) { alert('同じURLは登録済みです。'); return; }

         const rawIcon = await masaPrompt('アイコンをカスタマイズする場合は入力（空欄で自動アイコン）:\n（例: 📰 や https://example.com/icon.png）', '');
         if (rawIcon === null) return;
         shortcuts = readShortcuts();
         if (shortcuts.length >= MAX_SHORTCUTS || shortcuts.some(item => item.url === url)) { alert('登録上限、または同じURLが登録済みです。'); return; }
         const customIcon = normalizeCustomIcon(rawIcon);
         const newEntry = { name: extractCleanName(name) || shortcutDefaultName(url), url };
         if (customIcon) newEntry.icon = customIcon;

         shortcuts.push(newEntry);
         if (writeStoredJSON('myShortcuts', shortcuts)) renderShortcuts();
     }


// ===== ./modules/21-import-export.js =====


     // ============================================================================
     // 11. バックアップ・復元（右ショートカット & 左ランチャー JSON / CSV）
     // ============================================================================
     // 11-1. 左右共通の保存形式選択（画面表示とファイル出力を分離）
     // 左右共通の保存形式選択モーダルダイアログ（JSON / CSV / キャンセル）を初期化する
     function setupSaveFormatDialog() {
         const dialog = document.getElementById('save-format-dialog');
         const title = document.getElementById('save-format-title');
         let target = null;

         // 保存対象を選択してから、共通のダイアログを表示する。
         function openSaveFormatDialog(scope) {
             target = scope;
             title.textContent = scope === 'folders'
                 ? '左フォルダーの保存形式'
                 : '右ショートカットの保存形式';
             if (!dialog.open) dialog.showModal();
         }

         // 選択した形式でのみ保存を実行する。
         function saveSelectedFormat(format) {
             const selected = target;
             target = null;
             dialog.close();
             if (selected === 'folders') exportFolders(format);
             if (selected === 'shortcuts') exportShortcuts(format);
         }

         document.getElementById('save-folders-btn').addEventListener('click', () => openSaveFormatDialog('folders'));
         document.getElementById('save-shortcuts-btn').addEventListener('click', () => openSaveFormatDialog('shortcuts'));
         document.getElementById('save-format-json').addEventListener('click', () => saveSelectedFormat('json'));
         document.getElementById('save-format-csv').addEventListener('click', () => saveSelectedFormat('csv'));

         // キャンセル・Escキーは保存処理を呼び出さない。
         document.getElementById('save-format-cancel').addEventListener('click', () => {
             target = null;
             dialog.close();
         });
         dialog.addEventListener('cancel', () => { target = null; });
     }

     // 11-2. 右ショートカットのファイル出力
     function exportShortcuts(format) {
         // 保存形式が指定されていない場合は、何も保存しない。
         if (format !== 'json' && format !== 'csv') return;
         const shortcuts = readShortcuts();
         if (format === 'json') {
             const exported = shortcuts.map(item => {
                 const entry = { name: item.name, url: item.url };
                 if (item.icon) entry.icon = item.icon;
                 return entry;
             });
             const data = JSON.stringify(exported, null, 2);
             downloadTextFile(data, 'shortcuts.json', 'application/json;charset=utf-8');
         } else {
             const rows = [['名前', 'URL', 'アイコン'], ...shortcuts.map(item => [item.name, item.url, item.icon || ''])];
             downloadTextFile(buildCsvString(rows), 'shortcuts.csv', 'text/csv;charset=utf-8');
         }
     }

     async function importShortcuts(event) {
         const file = event.target.files?.[0];
         if (!file) return;
         try {
             if (file.size > MAX_IMPORT_SIZE) throw new Error('ファイルが大きすぎます。');
             const text = await file.text();
             const isCsv = file.name.toLowerCase().endsWith('.csv') || (!text.trim().startsWith('[') && !text.trim().startsWith('{'));
             let candidates = [];

             if (isCsv) {
                 const rows = parseCsvString(text);
                 rows.forEach((cols, idx) => {
                     if (cols.length < 2) return;
                     const nameCol = cols[0].trim();
                     const urlCol = cols[1].trim();
                     const iconCol = (cols[2] || '').trim();
                     if (idx === 0 && /^(name|名前|タイトル)$/i.test(nameCol) && /^url$/i.test(urlCol)) return;
                     candidates.push({ name: nameCol, url: urlCol, icon: iconCol });
                 });
             } else {
                 const data = JSON.parse(text);
                 if (!Array.isArray(data)) throw new Error('JSON配列ではありません。');
                 candidates = data;
             }

             const shortcuts = readShortcuts();
             const indexByUrl = new Map(shortcuts.map((item, idx) => [item.url, idx]));
             let added = 0;
             let updated = 0;
             let rejected = 0;
             for (const item of candidates) {
                 if (shortcuts.length >= MAX_SHORTCUTS && !indexByUrl.has(item?.url)) { rejected++; continue; }
                 const valid = normalizeShortcut(item);
                 if (!valid) { rejected++; continue; }
                 if (indexByUrl.has(valid.url)) {
                     const existingIdx = indexByUrl.get(valid.url);
                     if (valid.icon && shortcuts[existingIdx].icon !== valid.icon) {
                         shortcuts[existingIdx].icon = valid.icon;
                         updated++;
                     }
                     continue;
                 }
                 indexByUrl.set(valid.url, shortcuts.length);
                 shortcuts.push(valid);
                 added++;
             }
             if (writeStoredJSON('myShortcuts', shortcuts)) {
                 renderShortcuts();
                 const messages = [`${added} 件のショートカットを追加（結合）しました。`];
                 if (updated) messages.push(`${updated} 件のアイコン設定を更新しました。`);
                 if (rejected) messages.push(`不正なデータ等 ${rejected} 件を除外しました。`);
                 alert(messages.join('\n'));
             }
         } catch (error) {
             console.warn('読込エラー:', error);
             alert('ファイルの読み込みに失敗しました。JSON/CSV形式・サイズを確認してください。');
         } finally { event.target.value = ''; }
     }

     // 11-3. 左フォルダーのファイル出力
     function exportFolders(format) {
         // 保存形式が指定されていない場合は、何も保存しない。
         if (format !== 'json' && format !== 'csv') return;
         const tree = readFolderTree();
         if (format === 'json') {
             const data = JSON.stringify(tree, null, 2);
             downloadTextFile(data, 'folders.json', 'application/json;charset=utf-8');
         } else {
             const rows = [['フォルダー名', '名前', 'URL', 'アイコン']];
             for (const [folderName, items] of Object.entries(tree.folders)) {
                 for (const item of items) {
                     rows.push([folderName, item.name, item.url, item.icon || '']);
                 }
             }
             downloadTextFile(buildCsvString(rows), 'folders.csv', 'text/csv;charset=utf-8');
         }
     }

     async function importFolders(event) {
         const file = event.target.files?.[0];
         if (!file) return;
         try {
             if (file.size > MAX_IMPORT_SIZE) throw new Error('ファイルが大きすぎます。');
             const text = await file.text();
             const isCsv = file.name.toLowerCase().endsWith('.csv') || (!text.trim().startsWith('{') && !text.trim().startsWith('['));
             const folderNameFromFile = extractCleanName(file.name) || 'URLリスト';
             const entries = extractFolderEntriesFromText(text, isCsv, folderNameFromFile);

             const tree = readFolderTree();
             let total = Object.values(tree.folders).reduce((sum, list) => sum + list.length, 0);
             let added = 0;
             let rejected = 0;

             for (const entry of entries) {
                 if (total >= MAX_SHORTCUTS) { rejected++; continue; }
                 const valid = normalizeShortcut({ name: entry.name, url: entry.url, icon: entry.icon });
                 if (!valid) { rejected++; continue; }
                 const folderName = extractCleanName(entry.folderName) || folderNameFromFile;
                 if (!Object.hasOwn(tree.folders, folderName)) tree.folders[folderName] = [];
                 if (tree.folders[folderName].some(item => item.url === valid.url)) continue;
                 tree.folders[folderName].push(valid);
                 added++;
                 total++;
             }

             if (writeStoredJSON('myFolderFavoritesTree', tree)) {
                 renderFavorites();
                 alert(`フォルダー「${folderNameFromFile}」に ${added} 件のURLを追加しました。` + (rejected ? `\n不正なデータ等 ${rejected} 件を除外しました。` : ''));
             }
         } catch (error) {
             console.warn('左側読込エラー:', error);
             alert('ファイルの読み込みに失敗しました。JSON/CSV形式・サイズを確認してください。');
         } finally { event.target.value = ''; }
     }

     function positionAppMenu() {
         const menu = document.getElementById('app-launcher-menu');
         const btn = document.getElementById('app-launcher-btn');
         if (!menu || !btn || !menu.classList.contains('is-open')) return;

         const rect = btn.getBoundingClientRect();
         const menuWidth = menu.offsetWidth || 280;
         const margin = 10;
         const btnCenterX = rect.left + (rect.width / 2);
         let left = btnCenterX - (menuWidth / 2);
         left = Math.max(margin, Math.min(left, window.innerWidth - menuWidth - margin));

         menu.style.left = left + 'px';
         menu.style.right = 'auto';
         menu.style.top = (rect.bottom + 10) + 'px';

         const arrowOffset = Math.max(18, Math.min(btnCenterX - left, menuWidth - 18));
         menu.style.setProperty('--arrow-left', arrowOffset + 'px');
     }

     function setAppMenuState(open) {
         const menu = document.getElementById('app-launcher-menu');
         const btn = document.getElementById('app-launcher-btn');
         if (!menu) return;

         menu.classList.toggle('is-open', open);
         if (btn) btn.setAttribute('aria-expanded', String(open));
         if (open) positionAppMenu();
     }

     function toggleAppMenu(event) {
         event.stopPropagation();
         const menu = document.getElementById('app-launcher-menu');
         if (!menu) return;
         setAppMenuState(!menu.classList.contains('is-open'));
     }

     document.addEventListener('click', (event) => {
         const menu = document.getElementById('app-launcher-menu');
         const btn = document.getElementById('app-launcher-btn');
         if (menu && menu.classList.contains('is-open') && !menu.contains(event.target) && (!btn || !btn.contains(event.target))) {
             setAppMenuState(false);
         }
     });

     window.addEventListener('resize', positionAppMenu);

     function updateThemeButtonLabel(theme, button) {
         const isMobile = window.matchMedia('(max-width: 900px)').matches;
         if (isMobile) {
             button.textContent = theme === 'dark' ? '☀️ 明るいテーマ' : '🌙 暗いテーマ';
         } else {
             button.textContent = theme === 'dark' ? '☀️' : '🌙';
         }
     }


// ===== ./modules/22-customizer.js =====


     // ============================================================================
     // 13. 総合カスタマイズページ（別ウィンドウで開いて一括編集＆リアルタイム反映）
     // ============================================================================
     // 「⚙ 総合カスタマイズ」ボタン押下時に専用HTMLを直接開く。
     // 初期化は読み込み完了後、tepmasasuku.js から呼び出す。
     // カスタマイズ画面の固定テンプレート。利用者の入力は埋め込まない。
     const MASA_CUSTOMIZER_HTML = `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>総合カスタマイズ - まさ検索</title><style>
:root {
    --bg: #f4f6f9;
    --card: #ffffff;
    --text: #202124;
    --muted: #5f6368;
    --border: #dadce0;
    --accent: #1a73e8;
    --accent-hover: #1557b0;
    --danger: #d93025;
    --success: #188038;
    --input-bg: #ffffff;
    --sub-bg: #f8f9fa;
}

[data-theme="dark"] {
    --bg: #17181b;
    --card: #242529;
    --text: #e8eaed;
    --muted: #9aa0a6;
    --border: #3c4043;
    --accent: #8ab4f8;
    --accent-hover: #aecbfa;
    --danger: #f28b82;
    --success: #81c995;
    --input-bg: #1c1d21;
    --sub-bg: #2d2e33;
}

* {
    box-sizing: border-box;
}

body {
    margin: 0;
    font-family: 'Segoe UI', Meiryo, sans-serif;
    background: var(--bg);
    color: var(--text);
    line-height: 1.5;
}

header.topbar {
    position: sticky;
    top: 0;
    z-index: 20;
    background: var(--card);
    border-bottom: 1px solid var(--border);
    padding: 12px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
}

.topbar-title {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 18px;
    font-weight: 700;
}

.topbar-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
}

.status-badge {
    font-size: 12px;
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--sub-bg);
    color: var(--success);
    border: 1px solid var(--border);
    font-weight: 700;
}

nav.tabs {
    background: var(--card);
    border-bottom: 1px solid var(--border);
    padding: 0 20px;
    display: flex;
    gap: 4px;
    overflow-x: auto;
}

.tab-btn {
    border: none;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    padding: 12px 16px;
    cursor: pointer;
    border-bottom: 3px solid transparent;
    white-space: nowrap;
}

    .tab-btn.active {
        color: var(--accent);
        border-bottom-color: var(--accent);
    }

main {
    max-width: 920px;
    margin: 20px auto;
    padding: 0 16px 48px;
}

.panel {
    display: none;
}

    .panel.active {
        display: block;
    }

.card {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 18px;
    margin-bottom: 16px;
}

    .card h2 {
        margin: 0 0 12px;
        font-size: 16px;
    }

    .card p.desc {
        margin: 0 0 14px;
        font-size: 13px;
        color: var(--muted);
    }

.form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 14px;
}

.field {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

    .field label {
        font-size: 12px;
        font-weight: 700;
        color: var(--muted);
    }

input[type="text"], select {
    width: 100%;
    padding: 9px 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--input-bg);
    color: var(--text);
    font: inherit;
    font-size: 14px;
}

    input[type="text"]:focus, select:focus {
        outline: none;
        border-color: var(--accent);
    }

.btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 8px 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--sub-bg);
    color: var(--text);
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
}

    .btn:hover {
        filter: brightness(0.96);
    }

.btn-primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
}

[data-theme="dark"] .btn-primary {
    color: #17181b;
}

.btn-danger {
    color: var(--danger);
    border-color: var(--border);
}

.btn-sm {
    padding: 5px 9px;
    font-size: 12px;
    border-radius: 8px;
}

.item-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.edit-row {
    display: grid;
    grid-template-columns: 40px minmax(120px, 1fr) minmax(160px, 1.4fr) minmax(110px, 0.9fr) auto;
    gap: 8px;
    align-items: center;
    padding: 8px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--sub-bg);
}

.icon-preview {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    background: var(--card);
    border: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    overflow: hidden;
}

    .icon-preview img {
        width: 22px;
        height: 22px;
        object-fit: contain;
        border-radius: 4px;
    }

.row-actions {
    display: flex;
    gap: 4px;
}

.folder-box {
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 12px;
    margin-bottom: 14px;
    background: var(--sub-bg);
}

.folder-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
    flex-wrap: wrap;
}

    .folder-head input {
        flex: 1;
        min-width: 160px;
        font-weight: 700;
    }

@media (max-width: 720px) {
    .edit-row {
        grid-template-columns: 36px 1fr;
    }

        .edit-row .col-url,
        .edit-row .col-icon,
        .edit-row .row-actions {
            grid-column: 1 / -1;
        }
}



/* 追加品質改善：既存テーマ変数を尊重する */
.masa-quality-dialog{box-sizing:border-box;width:min(560px,calc(100% - 28px));max-height:85dvh;overflow:auto;border:1px solid var(--border-color,#888);border-radius:16px;background:var(--bg-color,#fff);color:var(--text-color,#222);padding:24px;font:inherit;box-shadow:0 12px 48px #0004}
.masa-quality-dialog::backdrop{background:#0007}
.masa-quality-dialog h2{font-size:1.3rem;margin:0 0 14px}.masa-quality-dialog h3{font-size:1rem;margin:18px 0 4px}.masa-quality-dialog p{line-height:1.6;margin:5px 0 12px}.masa-quality-dialog label{display:block;line-height:1.5}
.masa-quality-dialog input{box-sizing:border-box;width:100%;margin-top:12px;padding:10px;border:1px solid var(--border-color,#888);border-radius:8px;background:var(--bg-color,#fff);color:inherit;font:inherit}
.masa-quality-dialog button{padding:9px 14px;border:1px solid var(--border-color,#888);border-radius:9px;background:var(--bar-bg,#eee);color:inherit;font:inherit;cursor:pointer}.masa-quality-dialog button[type=submit]{background:#1769c2;color:white;border-color:#1769c2}
.masa-quality-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:18px}.masa-history-list{max-height:46vh;overflow:auto;margin-bottom:12px}.masa-history-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--border-color,#aaa)}.masa-history-row span{overflow-wrap:anywhere}.masa-history-row button{flex-shrink:0}
:where(button,a,input,select):focus-visible{outline:2px solid var(--logo-b,#2675cb);outline-offset:2px}.masa-quality-dialog button:focus-visible{outline:2px solid #2675cb;outline-offset:3px}

@media(max-width:900px){.masa-quality-dialog{padding:16px}.masa-quality-dialog button{min-height:44px}}
</style></head><body>


        <header class="topbar">
            <div class="topbar-title">⚙ 総合カスタマイズ</div>
            <div class="topbar-actions">
                <span class="status-badge" id="sync-status">元画面との接続を確認中</span>
                <button type="button" class="btn btn-primary" id="save-all-btn">✔ 変更を確定・反映</button>
                <button type="button" class="btn" id="close-win-btn">閉じる</button>
            </div>
        </header>

        <nav class="tabs" role="tablist">
            <button type="button" class="tab-btn active" data-tab="general">🎨 基本・テーマ</button>
            <button type="button" class="tab-btn" data-tab="shortcuts">⭐ 右ショートカット</button>
            <button type="button" class="tab-btn" data-tab="folders">📁 左フォルダー</button>
            <button type="button" class="tab-btn" data-tab="apps">⋮⋮⋮ Googleアプリ</button>
            <button type="button" class="tab-btn" data-tab="backup">💾 全体保存・復元</button>
        </nav>

        <main>
            <!-- 1. 基本・テーマ -->
            <section class="panel active" id="panel-general">
                <div class="card">
                    <h2>検索ページの基本表示</h2>
                    <p class="desc">ページタイトル、中央ロゴの文字・色、検索ボックスの案内文を変更できます。</p>
                    <div class="form-grid">
                        <div class="field">
                            <label for="cfg-site-title">ブラウザーのタブ名（タイトル）</label>
                            <input type="text" id="cfg-site-title" maxlength="80">
                        </div>
                        <div class="field">
                            <label for="cfg-logo-text">中央ロゴの表示文字</label>
                            <input type="text" id="cfg-logo-text" maxlength="40">
                        </div>
                        <div class="field">
                            <label for="cfg-logo-color">中央ロゴの色</label>
                            <select id="cfg-logo-color">
                                <option value="red">レッド（赤）</option>
                                <option value="blue">ブルー（青）</option>
                                <option value="yellow">イエロー（黄）</option>
                                <option value="green">グリーン（緑）</option>
                            </select>
                        </div>
                        <div class="field">
                            <label for="cfg-placeholder">検索ボックスのプレースホルダー</label>
                            <input type="text" id="cfg-placeholder" maxlength="60">
                        </div>
                        <div class="field">
                            <label for="cfg-btn-text">検索ボタンの文字</label>
                            <input type="text" id="cfg-btn-text" maxlength="40">
                        </div>
                        <div class="field">
                            <label for="cfg-theme">カラーテーマ</label>
                            <select id="cfg-theme">
                                <option value="auto">OSの設定に合わせる（自動）</option>
                                <option value="light">☀️ 明るいテーマ（ライト）</option>
                                <option value="dark">🌙 暗いテーマ（ダーク）</option>
                            </select>
                        </div>
                    </div>
                </div>
            </section>

            <!-- 2. 右ショートカット -->
            <section class="panel" id="panel-shortcuts">
                <div class="card">
                    <h2>右ショートカットの一括編集</h2>
                    <p class="desc">名前・URL・アイコン（絵文字または画像URL、空欄で自動取得）を自由に編集できます。</p>
                    <div style="margin-bottom:12px;">
                        <button type="button" class="btn btn-primary" id="add-sc-row-btn">＋ 新しいショートカットを追加</button>
                    </div>
                    <div class="item-list" id="sc-editor-list"></div>
                </div>
            </section>

            <!-- 3. 左フォルダー -->
            <section class="panel" id="panel-folders">
                <div class="card">
                    <h2>左ランチャー（フォルダー・URL）の編集</h2>
                    <p class="desc">フォルダーの作成・名前変更・固定ピン設定、および各フォルダー内のURL・アイコン・並び順を編集できます。</p>
                    <div style="margin-bottom:12px;">
                        <button type="button" class="btn btn-primary" id="add-folder-group-btn">📁 新しいフォルダーを作成</button>
                    </div>
                    <div id="folder-editor-list"></div>
                </div>
            </section>

            <!-- 4. Googleアプリ -->
            <section class="panel" id="panel-apps">
                <div class="card">
                    <h2>Googleアプリ一覧（9つのドット）の編集</h2>
                    <p class="desc">上部バーの「⋮⋮⋮」ボタンを押したときに表示されるアプリ一覧をカスタマイズできます。</p>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
                        <button type="button" class="btn btn-primary" id="add-app-row-btn">＋ アプリを追加</button>
                        <button type="button" class="btn" id="reset-apps-btn">↺ 初期の9アプリに戻す</button>
                    </div>
                    <div class="item-list" id="app-editor-list"></div>
                </div>
            </section>

            <!-- 5. 全体保存・復元 -->
            <section class="panel" id="panel-backup">
                <div class="card">
                    <h2>全設定のバックアップ・復元</h2>
                    <p class="desc">基本表示設定・右ショートカット・左フォルダー・Googleアプリを1つのJSONファイルにまとめて保存・復元できます。</p>
                    <div style="display:flex;gap:10px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary" id="export-all-json-btn">💾 全設定をJSON保存</button>
                        <input type="file" id="import-all-json-input" accept=".json,application/json" hidden>
                        <button type="button" class="btn" id="import-all-json-btn">📂 全設定JSONを読み込み</button>
                        <button type="button" class="btn btn-danger" id="reset-design-btn">🗑 デザイン・アプリ設定のみ初期化</button>
                    </div>
                </div>
            </section>
        </main>
    </body></html>`;

     function openCustomizerWindow() {
         if (customizerWindowRef && !customizerWindowRef.closed) {
             customizerWindowRef.focus();
             return;
         }
         // 空の別窓を作り、親画面と同じ実行コンテキストで初期化する。
         // 別HTMLの取得・キャッシュ・window.opener からのコールバックに依存しない。
         let popup = null;
         try { popup = window.open('', '_blank', 'width=980,height=780,resizable=yes,scrollbars=yes'); }
         catch (error) { console.warn('別窓を開けませんでした:', error); }
         if (popup) {
             try {
                 const parsed = new DOMParser().parseFromString(MASA_CUSTOMIZER_HTML, 'text/html');
                 popup.document.documentElement.lang = 'ja';
                 popup.document.head.replaceChildren(...Array.from(parsed.head.childNodes, n => popup.document.importNode(n, true)));
                 popup.document.body.replaceChildren(...Array.from(parsed.body.childNodes, n => popup.document.importNode(n, true)));
                 initCustomizerPopup(popup);
                 customizerWindowRef = popup;
                 return;
             } catch (error) {
                 console.error('別窓の初期化に失敗:', error);
                 try { popup.close(); } catch (_) {}
             }
         }
         // ポップアップが禁止されていても同じ編集機能を利用できる。
         if (document.getElementById('masa-customizer-dialog')) return;
         const dialog = document.createElement('dialog');
         dialog.id = 'masa-customizer-dialog';
         dialog.setAttribute('aria-label', '総合カスタマイズ');
         dialog.style.cssText = 'width:min(980px,96vw);height:min(780px,94dvh);max-width:96vw;max-height:94dvh;padding:0;border:1px solid #888;border-radius:12px;overflow:hidden;';
         const frame = document.createElement('iframe');
         frame.title = '総合カスタマイズ';
         frame.style.cssText = 'width:100%;height:100%;border:0;display:block;';
         dialog.addEventListener('close', () => dialog.remove(), {once:true});
         frame.addEventListener('load', () => {
             try { initCustomizerPopup(frame.contentWindow, () => dialog.close()); }
             catch (error) {
                 console.error('カスタマイズ初期化失敗:', error);
                 const badge = frame.contentDocument?.getElementById('sync-status');
                 if (badge) badge.textContent = '初期化失敗：' + error.message;
             }
         }, {once:true});
         frame.srcdoc = MASA_CUSTOMIZER_HTML;
         dialog.appendChild(frame);
         document.body.appendChild(dialog);
         dialog.showModal();
     }

     // 別ウィンドウ内の全フォーム・タブ・エディタリスト・保存ボタンのイベントを初期化する
     function initCustomizerPopup(popup, closeCustomizer = () => popup.close()) {
         const doc = popup.document;
         if (doc.documentElement.dataset.masaCustomizerReady === "true") return;
         const notifyParent = () => {
             // 親画面の表示更新。直接開いた設定ページには検索画面のDOMがない。
             if (document.getElementById('search-form')) {
                 applyCustomSettings();
                 renderFavorites();
                 renderShortcuts();
             }
             const badge = doc.getElementById('sync-status');
             if (badge) {
                 badge.textContent = '✔ 保存・反映済み (' + new Date().toLocaleTimeString('ja-JP') + ')';
             }
         };

         const syncPopupTheme = () => {
             doc.documentElement.setAttribute('data-theme', getEffectiveTheme());
         };
         syncPopupTheme();

         // タブ切り替え
         doc.querySelectorAll('.tab-btn').forEach(btn => {
             btn.addEventListener('click', () => {
                 doc.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                 doc.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
                 btn.classList.add('active');
                 const target = doc.getElementById('panel-' + btn.dataset.tab);
                 if (target) target.classList.add('active');
             });
         });

         // 1. 基本・テーマの初期値反映
         const settings = readCustomSettings();
         const siteTitleInput = doc.getElementById('cfg-site-title');
         const logoTextInput = doc.getElementById('cfg-logo-text');
         const logoColorSelect = doc.getElementById('cfg-logo-color');
         const placeholderInput = doc.getElementById('cfg-placeholder');
         const btnTextInput = doc.getElementById('cfg-btn-text');
         const themeSelect = doc.getElementById('cfg-theme');

         siteTitleInput.value = settings.siteTitle;
         logoTextInput.value = settings.logoText;
         logoColorSelect.value = settings.logoColor;
         placeholderInput.value = settings.searchPlaceholder;
         btnTextInput.value = settings.searchButtonText;
         const storedThemePref = MasaQualityStore.getItem('myTheme');
         themeSelect.value = (storedThemePref === 'dark' || storedThemePref === 'light') ? storedThemePref : 'auto';

         const saveGeneral = () => {
             const current = readCustomSettings();
             current.siteTitle = sanitizeDisplayLabel(siteTitleInput.value, DEFAULT_CUSTOM_SETTINGS.siteTitle, 80);
             current.logoText = sanitizeDisplayLabel(logoTextInput.value, DEFAULT_CUSTOM_SETTINGS.logoText, 40);
             current.logoColor = ['red', 'blue', 'yellow', 'green'].includes(logoColorSelect.value) ? logoColorSelect.value : 'red';
             current.searchPlaceholder = sanitizeDisplayLabel(placeholderInput.value, DEFAULT_CUSTOM_SETTINGS.searchPlaceholder, 60);
             current.searchButtonText = sanitizeDisplayLabel(btnTextInput.value, DEFAULT_CUSTOM_SETTINGS.searchButtonText, 40);

             try { MasaQualityStore.commit({myTheme:themeSelect.value === 'auto' ? null : themeSelect.value, [CUSTOM_SETTINGS_KEY]:JSON.stringify(current)}); syncPopupTheme(); notifyParent(); } catch(err) { popup.alert(err.message); }
         };

         [siteTitleInput, logoTextInput, placeholderInput, btnTextInput].forEach(el => el.addEventListener('input', saveGeneral));
         [logoColorSelect, themeSelect].forEach(el => el.addEventListener('change', saveGeneral));

         // アイコンプレビュー更新用ヘルパー
         function updatePreviewBox(box, url, iconVal) {
             box.replaceChildren();
             const cleanIcon = normalizeCustomIcon(iconVal);
             if (cleanIcon && !isCustomIconUrl(cleanIcon)) {
                 box.textContent = cleanIcon;
                 return;
             }
             const img = doc.createElement('img');
              img.loading = 'lazy'; img.decoding = 'async';
             img.alt = '';
             if (cleanIcon && isCustomIconUrl(cleanIcon)) {
                 img.src = cleanIcon;
             } else {
                 const validUrl = normalizeShortcutUrl(url, true);
                 if (validUrl && isSteamShortcut(validUrl)) {
                     box.textContent = '🎮';
                     return;
                 }
                 if (validUrl) {
                     img.src = 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(new URL(validUrl).hostname) + '&sz=64';
                 } else {
                     box.textContent = '🌐';
                     return;
                 }
             }
             img.addEventListener('error', () => { box.textContent = '🌐'; }, { once: true });
             box.appendChild(img);
         }

         // 2. 右ショートカットエディタ
         let editShortcuts = readShortcuts();
         const scListEl = doc.getElementById('sc-editor-list');

         function saveShortcutsFromEditor() {
             const cleaned = [];
             const seen = new Set();
             for (const item of editShortcuts) {
                 const url = normalizeShortcutUrl(item.url, true);
                 if (!url || seen.has(url)) continue;
                 seen.add(url);
                 const name = extractCleanName(item.name) || shortcutDefaultName(url);
                 const icon = normalizeCustomIcon(item.icon || '');
                 cleaned.push(icon ? { name, url, icon } : { name, url });
             }
             if (cleaned.length > MAX_SHORTCUTS) { popup.alert('登録件数が上限を超えています。'); return; }
              if (writeStoredJSON('myShortcuts', cleaned)) notifyParent();
         }

         function renderShortcutEditor() {
             scListEl.replaceChildren();
             editShortcuts.forEach((sc, idx) => {
                 const row = doc.createElement('div');
                 row.className = 'edit-row';

                 const preview = doc.createElement('div');
                 preview.className = 'icon-preview';
                 updatePreviewBox(preview, sc.url, sc.icon);

                 const nameInput = doc.createElement('input');
                 nameInput.type = 'text';
                 nameInput.placeholder = '名前';
                 nameInput.value = sc.name;
                 nameInput.addEventListener('input', () => {
                     editShortcuts[idx].name = nameInput.value;
                     saveShortcutsFromEditor();
                 });

                 const urlInput = doc.createElement('input');
                 urlInput.type = 'text';
                 urlInput.className = 'col-url';
                 urlInput.placeholder = 'https://... または steam://...';
                 urlInput.value = sc.url;
                 urlInput.addEventListener('change', () => {
                     editShortcuts[idx].url = urlInput.value;
                     updatePreviewBox(preview, urlInput.value, iconInput.value);
                     saveShortcutsFromEditor();
                 });

                 const iconInput = doc.createElement('input');
                 iconInput.type = 'text';
                 iconInput.className = 'col-icon';
                 iconInput.placeholder = '絵文字 or 画像URL';
                 iconInput.value = sc.icon || '';
                 iconInput.addEventListener('input', () => {
                     editShortcuts[idx].icon = iconInput.value;
                     updatePreviewBox(preview, urlInput.value, iconInput.value);
                     saveShortcutsFromEditor();
                 });

                 const actions = doc.createElement('div');
                 actions.className = 'row-actions';

                 const upBtn = doc.createElement('button');
                 upBtn.type = 'button';
                 upBtn.className = 'btn btn-sm';
                 upBtn.textContent = '▲';
                 upBtn.disabled = idx === 0;
                 upBtn.addEventListener('click', () => {
                     if (idx === 0) return;
                     const [moved] = editShortcuts.splice(idx, 1);
                     editShortcuts.splice(idx - 1, 0, moved);
                     saveShortcutsFromEditor();
                     renderShortcutEditor();
                 });

                 const downBtn = doc.createElement('button');
                 downBtn.type = 'button';
                 downBtn.className = 'btn btn-sm';
                 downBtn.textContent = '▼';
                 downBtn.disabled = idx === editShortcuts.length - 1;
                 downBtn.addEventListener('click', () => {
                     if (idx >= editShortcuts.length - 1) return;
                     const [moved] = editShortcuts.splice(idx, 1);
                     editShortcuts.splice(idx + 1, 0, moved);
                     saveShortcutsFromEditor();
                     renderShortcutEditor();
                 });

                 const delBtn = doc.createElement('button');
                 delBtn.type = 'button';
                 delBtn.className = 'btn btn-sm btn-danger';
                 delBtn.textContent = '削除';
                 delBtn.addEventListener('click', () => {
                     editShortcuts.splice(idx, 1);
                     saveShortcutsFromEditor();
                     renderShortcutEditor();
                 });

                 actions.append(upBtn, downBtn, delBtn);
                 row.append(preview, nameInput, urlInput, iconInput, actions);
                 scListEl.appendChild(row);
             });
         }

         doc.getElementById('add-sc-row-btn').addEventListener('click', () => {
             editShortcuts.push({ name: '新規ショートカット', url: 'https://www.google.co.jp/', icon: '' });
             saveShortcutsFromEditor();
             renderShortcutEditor();
         });
         renderShortcutEditor();

         // 3. 左フォルダーエディタ
         let editTree = readFolderTree();
         let editPinned = readPinnedFolders();
         const folderListEl = doc.getElementById('folder-editor-list');

         function saveFoldersFromEditor() {
             const nextFolders = Object.create(null);
             const nextPinned = Object.create(null);
             for (const [rawFName, items] of Object.entries(editTree.folders)) {
                 const fName = extractCleanName(rawFName) || 'URLリスト';
                 if (!Object.hasOwn(nextFolders, fName)) nextFolders[fName] = [];
                 if (editPinned[rawFName]) nextPinned[fName] = true;
                 const seen = new Set(nextFolders[fName].map(x => x.url));
                 for (const item of items) {
                     const url = normalizeShortcutUrl(item.url, true);
                     if (!url || seen.has(url)) continue;
                     seen.add(url);
                     const name = extractCleanName(item.name) || shortcutDefaultName(url);
                     const icon = normalizeCustomIcon(item.icon || '');
                     nextFolders[fName].push(icon ? { name, url, icon } : { name, url });
                 }
             }
             if (Object.values(nextFolders).reduce((n,list)=>n+list.length,0)>MAX_SHORTCUTS) { popup.alert('登録件数が上限を超えています。'); return; }
              try { MasaQualityStore.commit({myFolderFavoritesTree:JSON.stringify({folders:nextFolders}),myPinnedFolders:JSON.stringify(nextPinned)}); notifyParent(); }
              catch(err) { popup.alert(err.message); }
         }

         function renderFolderEditor() {
             folderListEl.replaceChildren();
             const folderNames = Object.keys(editTree.folders);
             if (folderNames.length === 0) {
                 const empty = doc.createElement('p');
                 empty.className = 'desc';
                 empty.textContent = '登録されているURLフォルダーはありません。「📁 新しいフォルダーを作成」から追加できます。';
                 folderListEl.appendChild(empty);
                 return;
             }

             folderNames.forEach(folderName => {
                 const box = doc.createElement('div');
                 box.className = 'folder-box';

                 const head = doc.createElement('div');
                 head.className = 'folder-head';

                 const fNameInput = doc.createElement('input');
                 fNameInput.type = 'text';
                 fNameInput.value = folderName;
                 fNameInput.addEventListener('change', () => {
                     const nextName = extractCleanName(fNameInput.value) || 'URLリスト';
                     if (nextName === folderName) return;
                     const existing = editTree.folders[nextName] || [];
                     editTree.folders[nextName] = existing.concat(editTree.folders[folderName]);
                     delete editTree.folders[folderName];
                     if (editPinned[folderName]) {
                         delete editPinned[folderName];
                         editPinned[nextName] = true;
                     }
                     saveFoldersFromEditor();
                     renderFolderEditor();
                 });

                 const pinToggleBtn = doc.createElement('button');
                 pinToggleBtn.type = 'button';
                 pinToggleBtn.className = 'btn btn-sm';
                 const updatePinBtn = () => {
                     pinToggleBtn.textContent = editPinned[folderName] ? '📌 固定中' : '📍 固定する';
                 };
                 updatePinBtn();
                 pinToggleBtn.addEventListener('click', () => {
                     if (editPinned[folderName]) {
                         delete editPinned[folderName];
                     } else {
                         editPinned[folderName] = true;
                     }
                     updatePinBtn();
                     saveFoldersFromEditor();
                 });

                 const addItemBtn = doc.createElement('button');
                 addItemBtn.type = 'button';
                 addItemBtn.className = 'btn btn-sm btn-primary';
                 addItemBtn.textContent = '＋ URL追加';
                 addItemBtn.addEventListener('click', () => {
                     editTree.folders[folderName].push({ name: '新規リンク', url: 'https://www.google.co.jp/', icon: '' });
                     saveFoldersFromEditor();
                     renderFolderEditor();
                 });

                 const delFolderBtn = doc.createElement('button');
                 delFolderBtn.type = 'button';
                 delFolderBtn.className = 'btn btn-sm btn-danger';
                 delFolderBtn.textContent = 'フォルダー削除';
                 delFolderBtn.addEventListener('click', async () => {
                     if (!await masaConfirm(`フォルダー「${folderName}」を削除しますか？`, doc)) return;
                     delete editTree.folders[folderName];
                     delete editPinned[folderName];
                     saveFoldersFromEditor();
                     renderFolderEditor();
                 });

                 head.append(fNameInput, pinToggleBtn, addItemBtn, delFolderBtn);
                 box.appendChild(head);

                 const itemsList = doc.createElement('div');
                 itemsList.className = 'item-list';

                 const folderItems = editTree.folders[folderName];
                 folderItems.forEach((item, itemIdx) => {
                     const row = doc.createElement('div');
                     row.className = 'edit-row';

                     const preview = doc.createElement('div');
                     preview.className = 'icon-preview';
                     updatePreviewBox(preview, item.url, item.icon);

                     const nInput = doc.createElement('input');
                     nInput.type = 'text';
                     nInput.value = item.name;
                     nInput.placeholder = '名前';
                     nInput.addEventListener('input', () => {
                         editTree.folders[folderName][itemIdx].name = nInput.value;
                         saveFoldersFromEditor();
                     });

                     const uInput = doc.createElement('input');
                     uInput.type = 'text';
                     uInput.className = 'col-url';
                     uInput.value = item.url;
                     uInput.placeholder = 'https://...';
                     uInput.addEventListener('change', () => {
                         editTree.folders[folderName][itemIdx].url = uInput.value;
                         updatePreviewBox(preview, uInput.value, iInput.value);
                         saveFoldersFromEditor();
                     });

                     const iInput = doc.createElement('input');
                     iInput.type = 'text';
                     iInput.className = 'col-icon';
                     iInput.value = item.icon || '';
                     iInput.placeholder = '絵文字 or 画像URL';
                     iInput.addEventListener('input', () => {
                         editTree.folders[folderName][itemIdx].icon = iInput.value;
                         updatePreviewBox(preview, uInput.value, iInput.value);
                         saveFoldersFromEditor();
                     });

                     const rowAct = doc.createElement('div');
                     rowAct.className = 'row-actions';

                     const upItemBtn = doc.createElement('button');
                     upItemBtn.type = 'button';
                     upItemBtn.className = 'btn btn-sm';
                     upItemBtn.textContent = '▲';
                     upItemBtn.disabled = itemIdx === 0;
                     upItemBtn.addEventListener('click', () => {
                         if (itemIdx === 0) return;
                         const [moved] = editTree.folders[folderName].splice(itemIdx, 1);
                         editTree.folders[folderName].splice(itemIdx - 1, 0, moved);
                         saveFoldersFromEditor();
                         renderFolderEditor();
                     });

                     const downItemBtn = doc.createElement('button');
                     downItemBtn.type = 'button';
                     downItemBtn.className = 'btn btn-sm';
                     downItemBtn.textContent = '▼';
                     downItemBtn.disabled = itemIdx === folderItems.length - 1;
                     downItemBtn.addEventListener('click', () => {
                         if (itemIdx >= folderItems.length - 1) return;
                         const [moved] = editTree.folders[folderName].splice(itemIdx, 1);
                         editTree.folders[folderName].splice(itemIdx + 1, 0, moved);
                         saveFoldersFromEditor();
                         renderFolderEditor();
                     });

                     const delItemBtn = doc.createElement('button');
                     delItemBtn.type = 'button';
                     delItemBtn.className = 'btn btn-sm btn-danger';
                     delItemBtn.textContent = '削除';
                     delItemBtn.addEventListener('click', () => {
                         editTree.folders[folderName].splice(itemIdx, 1);
                         saveFoldersFromEditor();
                         renderFolderEditor();
                     });
                     rowAct.append(upItemBtn, downItemBtn, delItemBtn);

                     row.append(preview, nInput, uInput, iInput, rowAct);
                     itemsList.appendChild(row);
                 });

                 box.appendChild(itemsList);
                 folderListEl.appendChild(box);
             });
         }

         doc.getElementById('add-folder-group-btn').addEventListener('click', () => {
             let baseName = '新規フォルダー';
             let counter = 1;
             while (Object.hasOwn(editTree.folders, baseName)) {
                 counter++;
                 baseName = '新規フォルダー' + counter;
             }
             editTree.folders[baseName] = [{ name: 'Google', url: 'https://www.google.co.jp/', icon: '' }];
             saveFoldersFromEditor();
             renderFolderEditor();
         });
         renderFolderEditor();

         // 4. Googleアプリエディタ
         let editApps = readCustomSettings().googleApps;
         const appListEl = doc.getElementById('app-editor-list');

         function saveAppsFromEditor() {
             const current = readCustomSettings();
             const validApps = [];
             for (const app of editApps) {
                 const url = normalizeWebUrl(app.url, true);
                 if (!url) continue;
                 const name = sanitizeDisplayLabel(app.name, new URL(url).hostname, 24);
                 const icon = normalizeCustomIcon(app.icon || '');
                 validApps.push({ name, url, icon });
                 if (validApps.length >= 18) break;
             }
             if (validApps.length > 0) {
                 current.googleApps = validApps;
                 if (writeStoredJSON(CUSTOM_SETTINGS_KEY, current)) notifyParent();
             }
         }

         function renderAppEditor() {
             appListEl.replaceChildren();
             editApps.forEach((app, idx) => {
                 const row = doc.createElement('div');
                 row.className = 'edit-row';

                 const preview = doc.createElement('div');
                 preview.className = 'icon-preview';
                 updatePreviewBox(preview, app.url, app.icon);

                 const nInput = doc.createElement('input');
                 nInput.type = 'text';
                 nInput.value = app.name;
                 nInput.placeholder = 'アプリ名';
                 nInput.addEventListener('input', () => {
                     editApps[idx].name = nInput.value;
                     saveAppsFromEditor();
                 });

                 const uInput = doc.createElement('input');
                 uInput.type = 'text';
                 uInput.className = 'col-url';
                 uInput.value = app.url;
                 uInput.placeholder = 'https://...';
                 uInput.addEventListener('change', () => {
                     editApps[idx].url = uInput.value;
                     updatePreviewBox(preview, uInput.value, iInput.value);
                     saveAppsFromEditor();
                 });

                 const iInput = doc.createElement('input');
                 iInput.type = 'text';
                 iInput.className = 'col-icon';
                 iInput.value = app.icon || '';
                 iInput.placeholder = '絵文字 or 画像URL';
                 iInput.addEventListener('input', () => {
                     editApps[idx].icon = iInput.value;
                     updatePreviewBox(preview, uInput.value, iInput.value);
                     saveAppsFromEditor();
                 });

                 const rowAct = doc.createElement('div');
                 rowAct.className = 'row-actions';
                 const delBtn = doc.createElement('button');
                 delBtn.type = 'button';
                 delBtn.className = 'btn btn-sm btn-danger';
                 delBtn.textContent = '削除';
                 delBtn.disabled = editApps.length <= 1;
                 delBtn.addEventListener('click', () => {
                     if (editApps.length <= 1) return;
                     editApps.splice(idx, 1);
                     saveAppsFromEditor();
                     renderAppEditor();
                 });
                 rowAct.appendChild(delBtn);

                 row.append(preview, nInput, uInput, iInput, rowAct);
                 appListEl.appendChild(row);
             });
         }

         doc.getElementById('add-app-row-btn').addEventListener('click', () => {
             if (editApps.length >= 18) { popup.alert('Googleアプリは最大18件まで登録できます。'); return; }
             editApps.push({ name: '新規アプリ', url: 'https://www.google.co.jp/', icon: '' });
             saveAppsFromEditor();
             renderAppEditor();
         });

         doc.getElementById('reset-apps-btn').addEventListener('click', async () => {
             if (!await masaConfirm('Googleアプリ一覧を初期の9項目に戻しますか？', doc)) return;
             editApps = DEFAULT_GOOGLE_APPS.map(a => ({ ...a }));
             saveAppsFromEditor();
             renderAppEditor();
         });
         renderAppEditor();

         // 5. 全体保存・復元
         doc.getElementById('export-all-json-btn').addEventListener('click', () => {
             const bundle = {
                 version: 1,
                 exportedAt: new Date().toISOString(),
                 theme: MasaQualityStore.getItem('myTheme') || 'auto',
                 customSettings: readCustomSettings(),
                 shortcuts: readShortcuts(),
                 folderTree: readFolderTree(),
                 pinnedFolders: readPinnedFolders()
             };
             downloadTextFile(JSON.stringify(bundle, null, 2), 'amaken-all-settings.json', 'application/json;charset=utf-8');
         });

         const importAllInput = doc.getElementById('import-all-json-input');
         doc.getElementById('import-all-json-btn').addEventListener('click', () => importAllInput.click());
         importAllInput.addEventListener('change', async (ev) => {
             const file = ev.target.files?.[0];
             if (!file) return;
             try {
                 if (file.size > MAX_IMPORT_SIZE) throw new Error('ファイルサイズが大きすぎます。');
                 const parsed = JSON.parse(await file.text());
                 masaRestoreBundle(parsed);


                 // エディタ表示を再読込
                 const refreshed = readCustomSettings();
                 siteTitleInput.value = refreshed.siteTitle;
                 logoTextInput.value = refreshed.logoText;
                 logoColorSelect.value = refreshed.logoColor;
                 placeholderInput.value = refreshed.searchPlaceholder;
                 btnTextInput.value = refreshed.searchButtonText;
                 const tPref = MasaQualityStore.getItem('myTheme');
                 themeSelect.value = (tPref === 'dark' || tPref === 'light') ? tPref : 'auto';
                 syncPopupTheme();

                 editShortcuts = readShortcuts();
                 editTree = readFolderTree();
                 editPinned = readPinnedFolders();
                 editApps = refreshed.googleApps;
                 renderShortcutEditor();
                 renderFolderEditor();
                 renderAppEditor();
                 notifyParent();
                 popup.alert('全設定を復元しました。');
             } catch (err) {
                 popup.alert('読み込みに失敗しました: ' + err.message);
             } finally {
                 ev.target.value = '';
             }
         });

         doc.getElementById('reset-design-btn').addEventListener('click', async () => {
             if (!await masaConfirm('基本表示・ロゴ・Googleアプリ一覧を初期状態に戻しますか？（ショートカットとフォルダーは残ります）', doc)) return;
             MasaQualityStore.removeItem(CUSTOM_SETTINGS_KEY);
             const resetCfg = readCustomSettings();
             siteTitleInput.value = resetCfg.siteTitle;
             logoTextInput.value = resetCfg.logoText;
             logoColorSelect.value = resetCfg.logoColor;
             placeholderInput.value = resetCfg.searchPlaceholder;
             btnTextInput.value = resetCfg.searchButtonText;
             editApps = resetCfg.googleApps;
             renderAppEditor();
             notifyParent();
         });

         doc.getElementById('save-all-btn').addEventListener('click', () => {
             saveGeneral();
             saveShortcutsFromEditor();
             saveFoldersFromEditor();
             saveAppsFromEditor();
         });

         doc.getElementById('close-win-btn').addEventListener('click', closeCustomizer);
         doc.documentElement.dataset.masaCustomizerReady = 'true';
         doc.getElementById('sync-status').textContent = '編集可能・変更は自動保存されます';
     }


// ===== ./modules/23-startup.js =====


     // ============================================================================
     // 12. イベント登録・画面の初期化
     // ============================================================================
     if (document.getElementById('search-form')) {
         document.addEventListener('click', attemptGestureRestore);
         document.addEventListener('keydown', attemptGestureRestore);
     }

     window.addEventListener('storage', (event) => {
         if (document.getElementById('search-form') && (event.key === MasaQualityStore.stateKey || event.key === null)) {
             applyCustomSettings();
             renderFavorites();
             renderShortcuts();
         }
     });

     document.addEventListener('DOMContentLoaded', async () => {
         if (!document.getElementById('search-form')) return;
         // 補助UIに異常があっても検索や既存ボタンの初期化を止めない。
         try { masaInitQualityUI(); } catch (error) { console.error('補助UIの初期化:', error); }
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

         document.getElementById('app-launcher-btn').addEventListener('click', toggleAppMenu);
         document.getElementById('open-customizer-btn').addEventListener('click', openCustomizerWindow);

         document.getElementById('select-html-folder-btn').addEventListener('click', selectHtmlFolder);
         document.getElementById('select-html-files-btn').addEventListener('click', () => document.getElementById('html-files-fallback-input').click());
         document.getElementById('html-files-fallback-input').addEventListener('change', importHtmlFiles);
         document.getElementById('restore-folder-btn').addEventListener('click', forceRestoreHtmlFolder);
         document.getElementById('url-folder-input').addEventListener('change', importUrlFolder);
         document.getElementById('add-url-btn').addEventListener('click', () => document.getElementById('url-folder-input').click());

         // 左ランチャーの保存・読込
         setupSaveFormatDialog();
         document.getElementById('load-folders-btn').addEventListener('click', () => document.getElementById('import-folders-input').click());
         document.getElementById('import-folders-input').addEventListener('change', importFolders);

         document.getElementById('clear-favorites-btn').addEventListener('click', clearFavorites);

         // 右ショートカットの保存・読込
         document.getElementById('load-shortcuts-btn').addEventListener('click', () => document.getElementById('import-shortcuts-input').click());
         document.getElementById('import-shortcuts-input').addEventListener('change', importShortcuts);
         document.getElementById('add-shortcut-btn').addEventListener('click', addShortcut);

         const themeButton = document.getElementById('theme-toggle');
         updateThemeButtonLabel(initialTheme, themeButton);
         window.matchMedia('(max-width: 900px)').addEventListener('change', () => {
             const current = document.documentElement.getAttribute('data-theme') || initialTheme;
             updateThemeButtonLabel(current, themeButton);
         });
         themeButton.addEventListener('click', () => {
             const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
             try { MasaQualityStore.setItem('myTheme', next); } catch(err) { alert(err.message); return; }
              document.documentElement.setAttribute('data-theme', next);
             updateThemeButtonLabel(next, themeButton);
         });

         const mobileMenuButton = document.getElementById('mobile-menu-toggle');
         const mobilePanel = document.getElementById('mobile-action-panel');
         const closeMobileMenu = () => {
             mobilePanel.classList.remove('is-open');
             mobileMenuButton.setAttribute('aria-expanded', 'false');
             mobileMenuButton.textContent = '☰ メニュー';
         };
         mobileMenuButton.addEventListener('click', () => {
             const open = mobilePanel.classList.toggle('is-open');
             mobileMenuButton.setAttribute('aria-expanded', String(open));
             mobileMenuButton.textContent = open ? '✕ 閉じる' : '☰ メニュー';
         });
         document.addEventListener('keydown', event => {
             if (event.key === 'Escape') {
                 closeMobileMenu();
                 setAppMenuState(false);
             }
         });
         document.querySelectorAll('.mobile-bottom-nav a').forEach(link => {
             link.addEventListener('click', closeMobileMenu);
         });

         if (!window.matchMedia('(max-width: 900px)').matches) {
             document.querySelector('#search-form .search-input').focus({ preventScroll: true });
         }
         applyCustomSettings();
         renderFavorites();
         renderShortcuts();
         await attemptSilentRestore();
     });