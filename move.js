/* 搬家小幫手：把舊網址（github.io）存在手機裡的資料，搬到新網址（netlify.app）。
   用法：<script src="./move.js" data-keys="鍵1,鍵2" data-to="新網址" data-name="App 名稱"></script>
   要放在主程式之前。 */
(function () {
  var me = document.currentScript;
  var KEYS = (me.getAttribute('data-keys') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  var TO = me.getAttribute('data-to');
  var NAME = me.getAttribute('data-name') || '這個 App';
  var DISMISS = 'move-helper-dismissed';
  var isOld = /github\.io$/.test(location.hostname) || /[?&]movetest\b/.test(location.search);

  function hasData() {
    try { return KEYS.some(function (k) { return localStorage.getItem(k) != null; }); } catch (e) { return false; }
  }
  // 主程式一打開就會自己存一份空白資料，所以要在它跑之前先記下「本來有沒有資料」
  var hadData = hasData();

  // ---------- 打包／拆包 ----------
  function b64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    var bin = atob(str), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function pipe(bytes, Stream, mode) {
    return new Response(new Blob([bytes]).stream().pipeThrough(new Stream(mode))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function pack() {
    var data = {};
    KEYS.forEach(function (k) { var v = localStorage.getItem(k); if (v != null) data[k] = v; });
    var raw = new TextEncoder().encode(JSON.stringify(data));
    if (window.CompressionStream) return pipe(raw, CompressionStream, 'gzip').then(function (z) { return 'z.' + b64(z); });
    return Promise.resolve('p.' + b64(raw));
  }
  function unpack(code) {
    code = String(code || '').trim().replace(/^.*#move=/, '');
    var kind = code.slice(0, 2), body = unb64(code.slice(2));
    var p = kind === 'z.' ? pipe(body, DecompressionStream, 'gzip') : Promise.resolve(body);
    return p.then(function (bytes) { return JSON.parse(new TextDecoder().decode(bytes)); });
  }
  function importCode(code) {
    return unpack(code).then(function (data) {
      var ks = Object.keys(data).filter(function (k) { return KEYS.indexOf(k) >= 0; });
      if (!ks.length) throw new Error('empty');
      if (hadData && !confirm('這裡已經有資料了。\n要用舊網址的資料取代嗎？')) return false;
      ks.forEach(function (k) { localStorage.setItem(k, data[k]); });
      return true;
    });
  }

  // ---------- 小橫條 ----------
  function bar(html) {
    var el = document.createElement('div');
    el.setAttribute('style', 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:99999;' +
      'background:#2b3a55;color:#fff;border-radius:16px;padding:14px 16px;box-shadow:0 8px 28px rgba(0,0,0,.3);' +
      'font:15px/1.5 "Noto Sans TC","PingFang TC",sans-serif;max-width:520px;margin:0 auto');
    el.innerHTML = html;
    document.body.appendChild(el);
    return el;
  }
  var btn = 'border:0;border-radius:999px;padding:9px 14px;font:inherit;font-weight:700;cursor:pointer;margin:8px 8px 0 0;';

  function showOld() {
    var el = bar('<b>' + NAME + ' 搬新家了！</b><br>這個舊網址之後會停用。按下面的按鈕，把你的進度一起帶到新網址。' +
      '<div><button data-m="go" style="' + btn + 'background:#ffd36b;color:#2b3a55">一鍵搬到新網址</button>' +
      '<button data-m="copy" style="' + btn + 'background:rgba(255,255,255,.16);color:#fff">複製搬家碼</button></div>' +
      '<div data-m="msg" style="font-size:13px;opacity:.85;margin-top:6px"></div>');
    var msg = el.querySelector('[data-m=msg]');
    el.querySelector('[data-m=go]').onclick = function () {
      if (!hasData()) { location.href = TO; return; }
      pack().then(function (code) {
        if (code.length <= 100000) { location.href = TO + '#move=' + code; return; }
        // 資料太大（例如有圖片），改成下載搬家檔
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
        a.download = NAME + '-搬家檔.txt';
        document.body.appendChild(a); a.click(); a.remove();
        msg.innerHTML = '資料比較多，已改成下載「搬家檔」。<br>請按這裡打開新網址，再按「選擇搬家檔」選它：<br><a href="' + TO + '#import" style="color:#ffd36b">' + TO + '</a>';
      });
    };
    el.querySelector('[data-m=copy]').onclick = function () {
      pack().then(function (code) {
        return navigator.clipboard.writeText(code).then(function () {
          msg.textContent = '已複製！到新網址按「貼上搬家碼」就好。';
        });
      }).catch(function () { msg.textContent = '複製失敗，請改按「一鍵搬到新網址」。'; });
    };
  }

  function showNew() {
    var el = bar('<b>從舊網址搬資料過來？</b><br>如果你之前在舊網址用過，可以把資料搬過來。' +
      '<div><button data-m="paste" style="' + btn + 'background:#ffd36b;color:#2b3a55">貼上搬家碼</button>' +
      '<button data-m="file" style="' + btn + 'background:#ffd36b;color:#2b3a55">選擇搬家檔</button>' +
      '<button data-m="no" style="' + btn + 'background:rgba(255,255,255,.16);color:#fff">不用了</button></div>');
    el.querySelector('[data-m=no]').onclick = function () { try { localStorage.setItem(DISMISS, '1'); } catch (e) {} el.remove(); };
    el.querySelector('[data-m=file]').onclick = function () {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.txt,text/plain';
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        f.text().then(importCode).then(function (ok) { if (ok) { alert('搬家完成！'); location.reload(); } })
          .catch(function () { alert('這個檔案讀不出來，請回舊網址重新下載搬家檔。'); });
      };
      inp.click();
    };
    el.querySelector('[data-m=paste]').onclick = function () {
      var code = prompt('請貼上在舊網址複製的搬家碼：');
      if (!code) return;
      importCode(code).then(function (ok) { if (ok) { alert('搬家完成！'); location.reload(); } })
        .catch(function () { alert('搬家碼好像不完整，請回舊網址再複製一次。'); });
    };
  }

  // ---------- 啟動 ----------
  var m = location.hash.match(/#move=([^&]+)/);
  if (m && !isOld) {
    history.replaceState(null, '', location.pathname + location.search);
    importCode(m[1]).then(function (ok) { if (ok) { alert('搬家完成！你的資料已經在新網址了。'); location.reload(); } })
      .catch(function () { alert('搬家資料讀取失敗，請回舊網址再按一次。'); });
    return;
  }
  document.addEventListener('DOMContentLoaded', function () {
    if (isOld) showOld();
    else if (/#import\b/.test(location.hash)) showNew();   // 新網址已有舊資料時，用 #import 也能叫出匯入
    else if (!hadData && !localStorage.getItem(DISMISS)) showNew();
  });
})();
