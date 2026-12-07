'use strict';

// 共有状態：HTMLフォルダー参照・権限復元・別窓参照
// index.html の順番で読み込むクラシックスクリプト。

let isFolderRestored = false;
let gestureRestoreAttempted = false;
let htmlFolderHandleName = '';
let htmlFileHandles = Object.create(null);
let customizerWindowRef = null;
