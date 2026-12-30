/* ==========================================================================
   app.js — Antarmuka & alur aplikasi (vanilla JS, tanpa framework)
   ========================================================================== */

(function(){
'use strict';

/* ---------- Util ---------- */

const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

/* ---------- Pemasangan PWA & versi aplikasi ---------- */
let installPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installPrompt = e;
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  toast('SYLA terpasang di layar utama');
  render();
});
function appInstalled(){
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    navigator.standalone === true;
}
function appVersion(){
  const sc = document.querySelector('script[src*="js/app.js"]');
  const m = sc && String(sc.getAttribute('src') || '').match(/[?&]v=(\d+)/);
  return m ? m[1] : '';
}

/* ---------- Kunci aplikasi (PIN) ----------
   PIN disimpan hanya di perangkat ini (localStorage untuk data lokal,
   sessionStorage untuk mode jelajah) dan TIDAK ikut sinkron/backup.
   Tujuannya menjaga data pribadi saat HP dipinjam orang lain; ini bukan
   enkripsi isi penyimpanan. Kode pemulihan 8 karakter ditampilkan sekali
   saat PIN dibuat. */
const LOCK_KEY = 'syla.lock';
const LOCK_TIMEOUTS = [
  { v: 0, label: 'Segera saat pindah aplikasi' },
  { v: 1, label: '1 menit' },
  { v: 3, label: '3 menit' },
  { v: 5, label: '5 menit' },
  { v: 15, label: '15 menit' },
];
let lockActive = false;
let lockBgAt = 0;
let lockFails = 0;
let lockBlockedUntil = 0;

function lockStorage(){
  try { return Store.isGuest() ? sessionStorage : localStorage; } catch(_){ return localStorage; }
}
function getLockCfg(){
  try {
    const raw = lockStorage().getItem(LOCK_KEY);
    if(!raw) return null;
    const c = JSON.parse(raw);
    if(!c || c.enabled !== true || !c.salt || !c.hash) return null;
    return {
      enabled: true,
      salt: String(c.salt),
      hash: String(c.hash),
      recSalt: String(c.recSalt || ''),
      recHash: String(c.recHash || ''),
      timeout: Math.max(0, Math.min(120, +c.timeout || 0)),
    };
  } catch(_){ return null; }
}
function saveLockCfg(cfg){
  try {
    if(cfg) lockStorage().setItem(LOCK_KEY, JSON.stringify(cfg));
    else lockStorage().removeItem(LOCK_KEY);
  } catch(_){}
}
function lockTimeoutLabel(v){
  const t = LOCK_TIMEOUTS.find(x => x.v === +v);
  return t ? t.label : '1 menit';
}
function lockApplyTopbar(){
  const b = document.getElementById('btnLock');
  if(b) b.hidden = !getLockCfg();
}
function lockBytesHex(len){
  const a = new Uint8Array(len);
  if(window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
  else for(let i = 0; i < len; i++) a[i] = Math.floor(Math.random() * 256);
  return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('');
}
function lockRecoveryCode(){
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(8);
  if(window.crypto && crypto.getRandomValues) crypto.getRandomValues(buf);
  else for(let i = 0; i < 8; i++) buf[i] = Math.floor(Math.random() * 256);
  let out = '';
  for(let i = 0; i < 8; i++) out += chars[buf[i] % chars.length];
  return out;
}
function normRecovery(s){
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
async function lockDigest(secret, salt){
  const text = 'syla|' + salt + '|' + secret;
  if(window.crypto && crypto.subtle && window.TextEncoder){
    try {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return 's:' + Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch(_){}
  }
  /* Cadangan bila Web Crypto tidak tersedia (mis. dibuka lewat http LAN). */
  let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
  for(let r = 0; r < 300; r++){
    const t = r === 0 ? text : (h1.toString(16) + '|' + r + '|' + text);
    for(let i = 0; i < t.length; i++){
      const c = t.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + r), 0x85ebca6b) >>> 0;
    }
  }
  return 'f:' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}
async function verifyLockSecret(secret, salt, hash){
  if(!salt || !hash) return false;
  try { return (await lockDigest(String(secret), String(salt))) === String(hash); }
  catch(_){ return false; }
}
async function buildLockCfg(pin, timeout){
  const salt = lockBytesHex(16);
  const hash = await lockDigest(pin, salt);
  const recovery = lockRecoveryCode();
  const recSalt = lockBytesHex(16);
  const recHash = await lockDigest(recovery, recSalt);
  return {
    cfg: { enabled: true, salt, hash, recSalt, recHash, timeout: Math.max(0, Math.min(120, +timeout || 0)) },
    recovery,
  };
}

function lockShowError(msg){
  const err = document.getElementById('lockErr');
  if(err) err.textContent = msg || '';
  const inp = document.getElementById('lockPin');
  if(inp && msg){
    inp.classList.remove('bad');
    void inp.offsetWidth;
    inp.classList.add('bad');
  }
}

function showLockScreen(){
  const cfg = getLockCfg();
  if(!cfg) return;
  const el = document.getElementById('lock');
  if(lockActive && el && !el.hidden) return;
  lockActive = true;
  /* Tutup lapisan lain supaya isi aplikasi tidak ikut terlihat. */
  try { const sh = document.getElementById('sheet'); if(sh && !sh.hidden) closeSheet(); } catch(_){}
  try { const qr = document.getElementById('quran'); if(qr && !qr.hidden) quranClose(); } catch(_){}
  const app = document.getElementById('app');
  if(app){ app.setAttribute('inert', ''); app.setAttribute('aria-hidden', 'true'); }
  document.body.classList.add('lock-open');
  if(el) el.hidden = false;
  const inp = document.getElementById('lockPin');
  if(inp){ inp.value = ''; inp.classList.remove('bad'); }
  const err = document.getElementById('lockErr');
  if(err) err.textContent = '';
  setTimeout(() => {
    const i = document.getElementById('lockPin');
    if(i && lockActive){ try { i.focus(); } catch(_){} }
  }, 70);
}

function hideLockScreen(silent){
  const was = lockActive;
  lockActive = false;
  lockBgAt = 0;
  const el = document.getElementById('lock');
  if(el) el.hidden = true;
  const app = document.getElementById('app');
  if(app){ app.removeAttribute('inert'); app.removeAttribute('aria-hidden'); }
  document.body.classList.remove('lock-open');
  const inp = document.getElementById('lockPin');
  if(inp) inp.value = '';
  const err = document.getElementById('lockErr');
  if(err) err.textContent = '';
  lockFails = 0;
  lockBlockedUntil = 0;
  if(was && !silent && Store.hasProfile()){
    const appEl = document.getElementById('app');
    if(appEl && !appEl.hidden){ try { render(); } catch(_){} }
  }
}

/* Saat halaman dibuka/dimuat ulang, kunci PIN selalu diminta. */
function maybeLockOnStart(){
  if(!getLockCfg()) return false;
  lockBgAt = 0;
  showLockScreen();
  return true;
}

function lockNow(){
  if(!getLockCfg()){ toast('Kunci PIN belum aktif'); return; }
  lockBgAt = 0;
  showLockScreen();
}

/* Pindah aplikasi / layar mati: tutup pratinjau isi aplikasi dengan layar kunci.
   Bila kembali sebelum batas waktu, kunci dibuka tanpa mengetik PIN lagi. */
function lockOnHidden(){
  if(!getLockCfg()) return;
  showLockScreen();
  lockBgAt = Date.now();
}
function lockOnVisible(){
  const cfg = getLockCfg();
  if(!cfg) return false;
  if(!lockActive) return false;
  const mins = +cfg.timeout || 0;
  const elapsed = lockBgAt ? (Date.now() - lockBgAt) : Infinity;
  if(lockBgAt && mins > 0 && elapsed < mins * 60000){
    hideLockScreen(true);
    return false;
  }
  lockBgAt = 0;
  const inp = document.getElementById('lockPin');
  if(inp) setTimeout(() => { try { inp.focus(); } catch(_){} }, 80);
  return true;
}

async function onLockSubmit(e){
  if(e && e.preventDefault) e.preventDefault();
  const cfg = getLockCfg();
  if(!cfg){ hideLockScreen(); return; }
  const inp = document.getElementById('lockPin');
  const err = document.getElementById('lockErr');
  const pin = String(inp ? inp.value : '').trim();
  if(lockBlockedUntil && Date.now() < lockBlockedUntil){
    const sec = Math.ceil((lockBlockedUntil - Date.now()) / 1000);
    lockShowError('Terlalu banyak percobaan. Coba lagi dalam ' + sec + ' detik.');
    return;
  }
  if(!/^\d{4,6}$/.test(pin)){
    lockShowError('PIN harus 4–6 angka.');
    if(inp) try { inp.focus(); } catch(_){}
    return;
  }
  const btn = document.getElementById('lockSubmit');
  if(btn) btn.disabled = true;
  const ok = await verifyLockSecret(pin, cfg.salt, cfg.hash);
  if(btn) btn.disabled = false;
  if(!ok){
    lockFails++;
    if(inp){ inp.value = ''; try { inp.focus(); } catch(_){} }
    if(lockFails >= 5){
      lockFails = 0;
      lockBlockedUntil = Date.now() + 30000;
      lockShowError('Terlalu banyak percobaan. Coba lagi dalam 30 detik.');
    } else {
      lockShowError('PIN salah. Coba lagi.');
    }
    return;
  }
  hideLockScreen();
  toast('Aplikasi dibuka');
}

/* Bersihkan semua jejak SYLA di perangkat ini lalu muat ulang ke gerbang.
   Dipakai tombol keluar akun dan tombol darurat di layar lupa PIN. */
async function wipeDeviceAndReload(){
  try { if(window.Cloud && Cloud.loggedIn()) await Cloud.logout(); } catch(_){}
  try {
    [localStorage, sessionStorage].forEach(st => {
      for(let i = st.length - 1; i >= 0; i--){
        const k = st.key(i);
        if(k && k.indexOf('syla.') === 0) st.removeItem(k);
      }
    });
  } catch(_){}
  try { Store.setMode('local'); Store.wipe(); } catch(_){}
  try { document.getElementById('app').hidden = true; } catch(_){}
  location.replace(location.pathname);
}

function openForgotPinSheet(){
  const cfg = getLockCfg();
  if(!cfg){ hideLockScreen(); return; }
  const loggedIn = !!(window.Cloud && Cloud.loggedIn());
  const escLabel = loggedIn
    ? 'Keluar dari akun di perangkat ini'
    : (Store.isGuest() ? 'Hapus data jelajah & mulai ulang' : 'Hapus data di perangkat ini & mulai ulang');
  openSheet('Lupa PIN', 'Masukkan kode pemulihan 8 karakter yang ditampilkan saat kunci PIN diaktifkan.', `
    <form id="lockForgotForm" autocomplete="off">
      <div class="field">
        <label class="field-label" for="lockRecCode">Kode pemulihan</label>
        <input class="input" id="lockRecCode" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="Contoh: K7M2-P9QX" style="letter-spacing:2px; text-transform:uppercase">
      </div>
      <div id="lockRecErr" class="lock-inline-err" role="alert"></div>
      <button type="submit" class="btn block" id="lockRecBtn">Buka dengan kode pemulihan</button>
    </form>
    <div class="field-hint" style="margin-top:10px">Kode pemulihan hanya ditampilkan sekali saat PIN dibuat. Jika kode juga hilang, kamu harus keluar/hapus data lokal untuk membuka aplikasi.</div>
    <button type="button" class="btn block ghost sm" id="lockEscapeBtn" style="margin-top:12px;color:var(--red)">${esc(escLabel)}</button>
  `);
  const codeEl = $('#lockRecCode');
  if(codeEl) codeEl.addEventListener('input', () => {
    codeEl.value = normRecovery(codeEl.value).slice(0, 8);
    const er = $('#lockRecErr'); if(er) er.textContent = '';
  });
  const form = $('#lockForgotForm');
  if(form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const er = $('#lockRecErr');
    const raw = normRecovery(codeEl ? codeEl.value : '');
    if(raw.length !== 8){ if(er) er.textContent = 'Kode pemulihan terdiri dari 8 karakter.'; return; }
    const btn = $('#lockRecBtn'); if(btn) btn.disabled = true;
    const ok = await verifyLockSecret(raw, cfg.recSalt, cfg.recHash);
    if(btn) btn.disabled = false;
    if(!ok){ if(er) er.textContent = 'Kode pemulihan salah.'; return; }
    closeSheet();
    saveLockCfg(null);
    lockFails = 0; lockBlockedUntil = 0;
    hideLockScreen();
    lockApplyTopbar();
    toast('Kode pemulihan benar · PIN lama dinonaktifkan');
    setTimeout(() => openLockSetupSheet('Kode pemulihan benar. Atur PIN baru, atau tutup jendela ini untuk memakai aplikasi tanpa PIN.'), 380);
  });
  const escapeBtn = $('#lockEscapeBtn');
  if(escapeBtn) escapeBtn.addEventListener('click', () => {
    const msg = loggedIn
      ? 'Keluar dari akun di perangkat ini?\n\nData lokal (termasuk PIN) akan dihapus dan kamu perlu masuk lagi. Data akun di server tetap aman.'
      : 'Hapus semua data di perangkat ini?\n\nTindakan ini tidak bisa dibatalkan dan semua catatan lokal akan hilang.';
    if(!confirm(msg)) return;
    toast(loggedIn ? 'Mengeluarkan akun…' : 'Menghapus data…');
    wipeDeviceAndReload();
  });
}

function showRecoverySheet(code, heading){
  const pretty = code.slice(0, 4) + '-' + code.slice(4);
  openSheet(heading || 'Kode pemulihan', 'Simpan kode ini di tempat aman. Kode hanya ditampilkan sekali dan dipakai untuk membuka kunci bila lupa PIN.', `
    <div class="lock-recovery-box" id="lockRecCodeBox">${pretty}</div>
    <button type="button" class="btn block soft sm" id="lockRecCopy" style="margin-bottom:8px">Salin kode</button>
    <button type="button" class="btn block" id="lockRecDone">Sudah saya catat</button>
    <div class="note warn" style="margin-top:12px">Jangan bagikan kode ini. Bila kode hilang dan PIN lupa, data lokal harus dihapus (data akun di server tetap aman).</div>
  `);
  const copyBtn = $('#lockRecCopy');
  if(copyBtn) copyBtn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(pretty); toast('Kode pemulihan disalin'); }
    catch(_){ toast('Salin manual: ' + pretty); }
  });
  const done = $('#lockRecDone');
  if(done) done.addEventListener('click', () => { closeSheet(); toast('Kunci PIN aktif'); });
}

function openLockSetupSheet(note){
  const cur = getLockCfg();
  const curTimeout = cur ? cur.timeout : 1;
  openSheet('Aktifkan kunci PIN', 'Buat PIN 4–6 angka. PIN hanya tersimpan di perangkat ini dan tidak ikut sinkron ke akun.', `
    ${note ? `<div class="note info" style="margin-bottom:12px">${esc(note)}</div>` : ''}
    <form id="lockSetupForm" autocomplete="off" novalidate>
      <div class="field">
        <label class="field-label" for="lockNewPin">PIN baru</label>
        <input class="input" id="lockNewPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="new-password" placeholder="4–6 angka">
      </div>
      <div class="field">
        <label class="field-label" for="lockNewPin2">Ulangi PIN</label>
        <input class="input" id="lockNewPin2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="new-password" placeholder="Ulangi PIN">
      </div>
      <div class="field">
        <label class="field-label" for="lockTimeout">Kunci otomatis</label>
        <select class="select" id="lockTimeout">${LOCK_TIMEOUTS.map(t => `<option value="${t.v}" ${t.v === curTimeout ? 'selected' : ''}>${t.label}</option>`).join('')}</select>
      </div>
      <div id="lockSetupErr" class="lock-inline-err" role="alert"></div>
      <button type="submit" class="btn block" id="lockSetupBtn">Aktifkan kunci PIN</button>
    </form>
    <div class="field-hint" style="margin-top:10px">Setelah aktif, kamu akan mendapat <b>kode pemulihan</b> satu kali. Simpan kode itu untuk membuka kunci bila lupa PIN.</div>
  `);
  ['lockNewPin', 'lockNewPin2'].forEach(id => {
    const el = $('#' + id);
    if(el) el.addEventListener('input', () => {
      el.value = el.value.replace(/\D/g, '').slice(0, 6);
      const er = $('#lockSetupErr'); if(er) er.textContent = '';
    });
  });
  const form = $('#lockSetupForm');
  if(form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const pin = String(($('#lockNewPin') || {}).value || '').trim();
    const pin2 = String(($('#lockNewPin2') || {}).value || '').trim();
    const timeout = +(($('#lockTimeout') || {}).value || 0);
    const err = $('#lockSetupErr');
    if(!/^\d{4,6}$/.test(pin)){ if(err) err.textContent = 'PIN harus 4–6 angka.'; return; }
    if(pin !== pin2){ if(err) err.textContent = 'Ulangi PIN belum sama.'; return; }
    const btn = $('#lockSetupBtn');
    if(btn){ btn.disabled = true; btn.textContent = 'Menyiapkan…'; }
    const built = await buildLockCfg(pin, timeout);
    saveLockCfg(built.cfg);
    lockFails = 0; lockBlockedUntil = 0; lockBgAt = 0;
    lockApplyTopbar();
    if(currentTab === 'atur'){ aturOpen = 'keamanan'; render(); }
    showRecoverySheet(built.recovery, 'Kunci PIN aktif');
  });
}

function openLockChangeSheet(){
  const cfg = getLockCfg();
  if(!cfg){ openLockSetupSheet(); return; }
  openSheet('Ubah PIN', 'Masukkan PIN saat ini, lalu buat PIN baru. Kode pemulihan lama akan diganti dengan yang baru.', `
    <form id="lockChangeForm" autocomplete="off" novalidate>
      <div class="field">
        <label class="field-label" for="lockCurPin">PIN saat ini</label>
        <input class="input" id="lockCurPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" placeholder="PIN saat ini">
      </div>
      <div class="field">
        <label class="field-label" for="lockChgPin">PIN baru</label>
        <input class="input" id="lockChgPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="new-password" placeholder="4–6 angka">
      </div>
      <div class="field">
        <label class="field-label" for="lockChgPin2">Ulangi PIN baru</label>
        <input class="input" id="lockChgPin2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="new-password" placeholder="Ulangi PIN baru">
      </div>
      <div id="lockChangeErr" class="lock-inline-err" role="alert"></div>
      <button type="submit" class="btn block" id="lockChangeBtn">Ubah PIN</button>
    </form>
  `);
  ['lockCurPin', 'lockChgPin', 'lockChgPin2'].forEach(id => {
    const el = $('#' + id);
    if(el) el.addEventListener('input', () => {
      el.value = el.value.replace(/\D/g, '').slice(0, 6);
      const er = $('#lockChangeErr'); if(er) er.textContent = '';
    });
  });
  const form = $('#lockChangeForm');
  if(form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const curPin = String(($('#lockCurPin') || {}).value || '').trim();
    const pin = String(($('#lockChgPin') || {}).value || '').trim();
    const pin2 = String(($('#lockChgPin2') || {}).value || '').trim();
    const err = $('#lockChangeErr');
    if(!/^\d{4,6}$/.test(curPin)){ if(err) err.textContent = 'Masukkan PIN saat ini.'; return; }
    if(!/^\d{4,6}$/.test(pin)){ if(err) err.textContent = 'PIN baru harus 4–6 angka.'; return; }
    if(pin !== pin2){ if(err) err.textContent = 'Ulangi PIN baru belum sama.'; return; }
    const btn = $('#lockChangeBtn'); if(btn){ btn.disabled = true; btn.textContent = 'Memeriksa…'; }
    const ok = await verifyLockSecret(curPin, cfg.salt, cfg.hash);
    if(!ok){ if(btn){ btn.disabled = false; btn.textContent = 'Ubah PIN'; } if(err) err.textContent = 'PIN saat ini salah.'; return; }
    const built = await buildLockCfg(pin, cfg.timeout);
    saveLockCfg(built.cfg);
    lockFails = 0; lockBlockedUntil = 0; lockBgAt = 0;
    lockApplyTopbar();
    if(currentTab === 'atur'){ aturOpen = 'keamanan'; render(); }
    showRecoverySheet(built.recovery, 'PIN berhasil diubah');
  });
}

function openLockDisableSheet(){
  const cfg = getLockCfg();
  if(!cfg){ render(); return; }
  openSheet('Matikan kunci PIN', 'Masukkan PIN saat ini untuk mematikan kunci aplikasi di perangkat ini.', `
    <form id="lockDisableForm" autocomplete="off" novalidate>
      <div class="field">
        <label class="field-label" for="lockOffPin">PIN saat ini</label>
        <input class="input" id="lockOffPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" placeholder="PIN saat ini">
      </div>
      <div id="lockDisableErr" class="lock-inline-err" role="alert"></div>
      <button type="submit" class="btn block danger" id="lockDisableBtn">Matikan kunci PIN</button>
    </form>
  `);
  const inp = $('#lockOffPin');
  if(inp) inp.addEventListener('input', () => {
    inp.value = inp.value.replace(/\D/g, '').slice(0, 6);
    const er = $('#lockDisableErr'); if(er) er.textContent = '';
  });
  const form = $('#lockDisableForm');
  if(form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const pin = String(($('#lockOffPin') || {}).value || '').trim();
    const err = $('#lockDisableErr');
    if(!/^\d{4,6}$/.test(pin)){ if(err) err.textContent = 'Masukkan PIN saat ini.'; return; }
    const btn = $('#lockDisableBtn'); if(btn){ btn.disabled = true; btn.textContent = 'Memeriksa…'; }
    const ok = await verifyLockSecret(pin, cfg.salt, cfg.hash);
    if(!ok){ if(btn){ btn.disabled = false; btn.textContent = 'Matikan kunci PIN'; } if(err) err.textContent = 'PIN salah.'; return; }
    closeSheet();
    saveLockCfg(null);
    lockBgAt = 0;
    if(lockActive) hideLockScreen(true);
    lockApplyTopbar();
    if(currentTab === 'atur'){ aturOpen = 'keamanan'; }
    render();
    toast('Kunci PIN dimatikan');
  });
}

function openLockTimeoutSheet(){
  const cfg = getLockCfg();
  if(!cfg){ render(); return; }
  openSheet('Kunci otomatis', 'Pilih berapa lama aplikasi boleh ditinggalkan sebelum terkunci lagi.', `
    <div class="field">
      <label class="field-label" for="lockTimeSel">Kunci setelah</label>
      <select class="select" id="lockTimeSel">${LOCK_TIMEOUTS.map(t => `<option value="${t.v}" ${t.v === cfg.timeout ? 'selected' : ''}>${t.label}</option>`).join('')}</select>
    </div>
    <button type="button" class="btn block" id="lockTimeSave">Simpan</button>
  `);
  const save = $('#lockTimeSave');
  if(save) save.addEventListener('click', () => {
    const cur = getLockCfg();
    if(!cur){ closeSheet(); return; }
    const v = +(($('#lockTimeSel') || {}).value || 0);
    saveLockCfg(Object.assign({}, cur, { timeout: v }));
    closeSheet();
    if(currentTab === 'atur'){ aturOpen = 'keamanan'; }
    render();
    toast('Kunci otomatis: ' + lockTimeoutLabel(v));
  });
}

const HARI  = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
const HARI_P= ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, m => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[m]));
}
function num(n, d){
  if(n == null || isNaN(n)) return '—';
  const v = d == null ? Math.round(n) : Math.round(n*Math.pow(10,d))/Math.pow(10,d);
  return v.toLocaleString('id-ID', { maximumFractionDigits: d == null ? 0 : d });
}
/* Angka untuk <input type="number">: wajib pakai titik desimal. */
function numInput(n, d){
  if(n == null || isNaN(n)) return '';
  const v = d == null ? Math.round(n) : Math.round(n*Math.pow(10,d))/Math.pow(10,d);
  return String(v).replace(',', '.');
}
function fmtShort(key){
  const d = Store.parseKey(key);
  return HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()].slice(0,3);
}
function fmtLong(key){
  const d = Store.parseKey(key);
  return HARI_P[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
}
function fmtDateObj(d){
  return d.getDate() + ' ' + BULAN[d.getMonth()].slice(0,3) + ' ' + d.getFullYear();
}
function nowTime(){
  const d = new Date();
  return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
}
function greetingWord(){
  const h = new Date().getHours();
  if(h < 4)  return 'Masih begadang';
  if(h < 11) return 'Selamat pagi';
  if(h < 15) return 'Selamat siang';
  if(h < 18) return 'Selamat sore';
  return 'Selamat malam';
}
function firstName(name){
  const s = String(name || '').trim();
  return s ? s.split(/\s+/)[0] : 'kamu';
}

/* ==========================================================================
   KARTU SEMANGAT (bacaan harian)
   Tiga bahan: umur perjalanan, progres ke target, dan bacaan harian.
   ========================================================================== */

/* Total hari sejak profil pertama dibuat — dihitung per tanggal, bukan per jam. */
function daysSinceStart(){
  const p = Store.getProfile();
  if(!p || !p.createdAt) return 1;
  const startKey = Store.dateKey(new Date(p.createdAt));
  const diff = Math.round(
    (Store.parseKey(Store.todayKey()) - Store.parseKey(startKey)) / 86400000
  );
  return Math.max(1, diff + 1);
}

/* Progres berat menuju target, dalam persen.
   Arah otomatis: menurunkan berat (start > target) atau menaikkan (start < target). */
function targetProgress(p){
  const start = p.startWeight || p.weight;
  const cur   = p.weight;
  const tgt   = p.targetWeight;
  const span  = start - tgt;        /* positif = perlu turun, negatif = perlu naik */
  const done  = start - cur;
  const reached = Math.abs(cur - tgt) < 0.05;
  let pct = 0;
  if(Math.abs(span) >= 0.05) pct = clamp(done / span, 0, 1) * 100;
  else pct = reached ? 100 : 0;
  return { start, cur, tgt, pct, reached };
}

/* Bacaan harian: tips praktis, kutipan, dan fakta bergiliran tiap hari
   supaya isinya berganti dan tetap punya bobot, bukan kalimat hiasan. */
const DAILY_READS = {
  tips: {
    label: 'Tips hari ini', icon: 'pagi',
    items: [
      'Protein dulu, karbo belakangan. Urutan ini bikin kenyang lebih lama dan gula darah lebih stabil.',
      'Minum segelas air 20 menit sebelum makan. Haus sering keliru terbaca sebagai lapar.',
      'Timbang di jam yang sama tiap hari: pagi setelah bangun, sebelum makan. Naik-turun harian itu normal.',
      'Isi separuh piring dengan sayur sebelum menambah nasi. Volume makan naik, kalori tetap terkendali.',
      'Jalan kaki 10 menit setelah makan membantu otot menyerap gula darah lebih baik.',
      'Kurang tidur menaikkan hormon lapar. Tidur 7 jam itu bagian dari diet, bukan kemewahan.',
      'Masak sendiri tiga kali seminggu. Kamu jauh lebih sadar porsi dan bahan dibanding makan di luar.',
      'Kalau ingin ngemil, cek dulu: protein dan air hari ini sudah cukup belum?',
    ],
  },
  kutipan: {
    label: 'Kutipan hari ini', icon: 'catatan',
    items: [
      'Konsistensi bukan soal tidak pernah gagal, tapi seberapa cepat kamu kembali setelah meleset.',
      'Tubuhmu mendengar hari-hari kecil yang kamu ulangi, bukan satu hari yang sempurna.',
      'Diet yang bisa kamu jalani setahun jauh lebih baik daripada diet sempurna yang bertahan dua minggu.',
      'Kamu tidak perlu membenci tubuhmu untuk mengubahnya.',
      'Progres tidak pernah garis lurus. Yang penting arahnya tetap ke depan.',
      'Makanan bukan hadiah dan bukan hukuman. Dia bahan bakar.',
    ],
  },
  fakta: {
    label: 'Fakta menarik', icon: 'target',
    items: [
      '1 kg lemak tubuh setara sekitar 7.700 kkal. Defisit 300 kkal sehari ≈ 1,1 kg per bulan.',
      'Otot membakar lebih banyak kalori saat istirahat daripada lemak — itu sebabnya latihan beban membantu.',
      'Berat bisa bergeser 1–2 kg dalam sehari karena air, garam, dan glikogen. Itu bukan lemak.',
      'Serat memperlambat pencernaan dan menahan lapar. Target 25–30 gram per hari.',
      'Protein butuh lebih banyak energi untuk dicerna dibanding karbo atau lemak, jadi ikut membantu defisit.',
      'Rasa kenyang datang terlambat sekitar 20 menit. Makan pelan membantu kamu berhenti di porsi yang pas.',
    ],
  },
};

function dailyRead(){
  const seed = dayOfYear();
  const kinds = ['tips', 'kutipan', 'fakta'];
  const kind = kinds[seed % kinds.length];
  const bucket = DAILY_READS[kind];
  const text = bucket.items[Math.floor(seed / kinds.length) % bucket.items.length];
  return { label: bucket.label, icon: bucket.icon, text };
}

/* Nomor hari dalam setahun — naik tepat 1 tiap hari, jadi cocok sebagai benih
   supaya judul & bacaan berganti tiap hari tapi tetap sama sepanjang hari itu. */
function dayOfYear(){
  const d = new Date();
  return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
}
function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
function pctStr(v){ return clamp(v,0,1.5) * 100 + '%'; }

/* ---------- Tampilan mengikuti jenis kelamin profil ----------
   Profil Perempuan memakai nuansa blush pink + motif pita (tampilan lama);
   profil Laki-laki dan layar gerbang memakai palet netral SYLA.
   Maskot, ikon, dan tata letak sama untuk keduanya. */
const BAR_SEX_NETRAL = '#f2efe9';
const BAR_SEX_FEMALE = '#fff4f9';
const BAR_DARK_NETRAL = '#131622';
const BAR_DARK_FEMALE = '#231522';

/* Warna bilah status (meta theme-color) mengikuti jenis kelamin + tema. */
function applyThemeColor(){
  const female = document.documentElement.getAttribute('data-sex') === 'female';
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  const meta = document.querySelector('meta[name="theme-color"]');
  if(!meta) return;
  meta.setAttribute('content', dark
    ? (female ? BAR_DARK_FEMALE : BAR_DARK_NETRAL)
    : (female ? BAR_SEX_FEMALE : BAR_SEX_NETRAL));
}

/* Terapkan tema tampilan dari pengaturan:
     'light' — terang (default)
     'dark'  — gelap
     'auto'  — ikut mode gelap/terang sistem HP
   Memakai atribut data-theme="dark" pada <html>; seluruh palet gelap
   didefinisikan di style.css. Dipanggil dari render (via applySexTheme),
   saat init, dan saat pengguna mengganti tema di Pengaturan. */
function applyTheme(){
  let t = 'light';
  try { t = Store.getTheme() || 'light'; } catch(_){ t = 'light'; }
  const dark = t === 'dark' ||
    (t === 'auto' && !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches));
  const root = document.documentElement;
  if(dark){
    if(root.getAttribute('data-theme') !== 'dark') root.setAttribute('data-theme', 'dark');
  } else if(root.hasAttribute('data-theme')){
    root.removeAttribute('data-theme');
  }
  applyThemeColor();
}

function applySexTheme(sex){
  let s = sex;
  if(s === undefined){
    try { s = (Store.getProfile() || {}).sex || ''; } catch(_){ s = ''; }
  }
  const on = (s === 'female');
  if(on){
    if(document.documentElement.getAttribute('data-sex') !== 'female'){
      document.documentElement.setAttribute('data-sex', 'female');
    }
  } else if(document.documentElement.hasAttribute('data-sex')){
    document.documentElement.removeAttribute('data-sex');
  }
  applyTheme();
}

/* Warna token untuk grafik SVG (atribut SVG tidak membaca var()). */
function cssv(name, fallback){
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback || '';
  } catch(_){ return fallback || ''; }
}

/* ---------- Util jadwal ---------- */

function catMeta(id){
  const list = window.TASK_CATS || [];
  return list.find(c => c.id === id) || list[list.length-1] || { icon:'pin', name:'Lainnya', color:'blue' };
}
function taskTimeRange(t){
  if(!t.start) return 'Tanpa jam';
  const end = Sched.fromMin(Sched.toMin(t.start) + (t.dur || 30));
  return t.start + '–' + end;
}
function reminderText(r){
  if(r == null) return 'tanpa pengingat';
  if(r === 0) return 'pengingat tepat waktu';
  if(r === 60) return 'pengingat 1 jam sebelum';
  return 'pengingat ' + r + ' mnt sebelum';
}
function dayDiffLabel(key){
  const today = Store.todayKey();
  if(key === today) return 'Hari ini';
  const diff = Math.round((Store.parseKey(key) - Store.parseKey(today)) / 86400000);
  if(diff === 1) return 'Besok';
  if(diff === -1) return 'Kemarin';
  return fmtShort(key);
}
/* Tugas sebuah tanggal. Hari lampau: hanya yang tersimpan.
   Hari ini & ke depan: rutinitas disalin ke daftar tugas. */
function tasksFor(key){
  const today = Store.todayKey();
  if(key < today) return Store.sortTasks(Store.state.tasks[key] || []);
  return Store.getTasks(key);
}
function wakingWindow(){
  const p = Store.getProfile() || {};
  return { from: p.sleepEnd || '06:00', to: p.sleepStart || '23:00' };
}

let toastTimer = null;
function toast(msg){
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

/* ---------- Profil efektif ---------- */

function P(){
  const p = Store.getProfile();
  if(!p) return null;
  const lw = Store.latestWeight();
  return Object.assign({}, p, { weight: lw ? lw.weight : p.weight });
}

/* Foto profil: data URL kecil (JPEG 512x512) yang disimpan di profil lokal
   sehingga ikut backup/ekspor dan sinkron akun. */
function profilePhoto(prof){
  const x = prof || (Store.hasProfile ? Store.getProfile() : null);
  const v = x && typeof x.photo === 'string' ? x.photo : '';
  return /^data:image\/(jpeg|png|webp);base64,/.test(v) ? v : '';
}

/* Fitur ibadah Islam aktif secara default. Profil lama yang belum punya
   field `muslim` dianggap Muslim; profil baru menyimpan true/false. */
function isMuslim(p){
  const x = p || (Store.hasProfile() ? Store.getProfile() : null);
  return !x || x.muslim !== false;
}

function targetInfo(p){
  const ct = Engine.calorieTarget(p);
  const plan = Engine.planById(p.planId);
  return { ct, plan };
}

/* Budget kalori untuk satu hari (memperhitungkan 5:2 dan olahraga) */
function dayBudget(p, day, ct){
  let base;
  if(ct.type === '52') base = (day && day.fastDay) ? ct.fast : ct.normal;
  else base = ct.target;
  const burned = ((day && day.activities) || []).reduce((a,b) => a + (b.kcal||0), 0);
  return { base, burned, budget: base + burned };
}

/* ======================================================================
   SHEET
   ====================================================================== */

function openSheet(title, desc, body){
  const s = $('#sheet');
  s.classList.remove('compact');
  s.classList.remove('loc-mode');
  s.querySelector('.sheet').setAttribute('aria-label', title);
  $('#sheetBody').innerHTML =
    '<h3>' + esc(title) + '</h3>' +
    (desc ? '<div class="sheet-desc">' + desc + '</div>' : '') +
    body;
  linkFieldLabels($('#sheetBody'));
  s.hidden = false;
  document.body.style.overflow = 'hidden';
  s.querySelector('.sheet').scrollTop = 0;
}
/* Label yang belum punya `for` otomatis ditautkan ke kontrol pertama
   di `.field` yang sama. Ini menjaga aksesibilitas tanpa mengubah markup
   di setiap formulir. */
function linkFieldLabels(root){
  if(!root) return;
  root.querySelectorAll('.field').forEach(f => {
    const lab = f.querySelector('.field-label');
    const ctl = f.querySelector('input, select, textarea');
    if(!lab || !ctl) return;
    if(lab.tagName === 'LABEL' && !lab.getAttribute('for')){
      if(!ctl.id) ctl.id = 'f_' + Math.random().toString(36).slice(2, 8);
      lab.setAttribute('for', ctl.id);
    }
  });
}

function closeSheet(){
  locPick = null;
  cfDraft = null;
  $('#sheet').hidden = true;
  $('#sheet').classList.remove('compact');
  $('#sheetBody').innerHTML = '';
  document.body.style.overflow = '';
}

/* ======================================================================
   ONBOARDING
   ====================================================================== */

/* Alur onboarding SAMA untuk semua orang (akun maupun tamu). Bedanya hanya
   penyimpanan: tamu (mode jelajah) memakai sessionStorage sehingga data hilang
   saat tab ditutup; pengguna akun memakai localStorage + sinkron server. */
const OB_STEPS = 5;
let ob = { step:1, data:{ sex:'female', planId:'seimbang', activity:'light', muslim:true }, error:'', result:false, fromGate:false, guest:false };
let obTouch = null;
let obSkipTap = 0;
let obBusy = false;
let obTimer = null;
let obBmiTimer = null;
let obBmiSeq = 0;
let obStageTimer = null;
let obReadyAt = 0;        /* jeda singkat setelah layar baru tampil: tap ganda
                             bekas layar sebelumnya tidak boleh ikut meloncati langkah */
let obPendingNext = false; /* pengguna menekan Lanjut saat BMI masih dihitung */

/* ---------- Animasi loading onboarding ----------
   Warna mengikuti tema jenis kelamin (html[data-sex="female"] → blush pink
   yang gemas, selain itu → navy/periwinkle PADECO). Overlay dipasang di <body>
   supaya tidak ikut terhapus saat renderOb() mengganti isi #onboard. */
function obLoadEl(){
  let el = document.getElementById('obLoad');
  if(!el){
    el = document.createElement('div');
    el.id = 'obLoad';
    el.className = 'ob-load';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.hidden = true;
    document.body.appendChild(el);
  }
  return el;
}
function obLoadIcon(){
  if(ob.data.sex === 'female'){
    return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.4S4.8 15.9 4.8 10.3A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.2 3.1C19.2 15.9 12 20.4 12 20.4Z"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>';
}
function obLoadShow(o){
  const el = obLoadEl();
  clearInterval(obStageTimer);
  const ms = o.ms || 1200;
  const stages = (o.stages && o.stages.length) ? o.stages : null;
  el.classList.remove('out');
  el.innerHTML = `
    <div class="ob-load-card">
      <div class="ob-load-spin"><span class="ob-load-core">${obLoadIcon()}</span></div>
      <div class="ob-load-kicker">${esc(o.kicker || 'Sedang diproses')}</div>
      <div class="ob-load-title">${esc(o.title || 'Menyiapkan…')}</div>
      <div class="ob-load-sub" aria-live="polite">${esc(stages ? stages[0] : (o.sub || ''))}</div>
      <div class="ob-load-bar" role="progressbar" aria-label="Memuat"><i style="--ms:${ms}ms"></i></div>
      <div class="ob-load-dots" aria-hidden="true"><i></i><i></i><i></i></div>
    </div>`;
  el.hidden = false;
  if(stages && stages.length > 1){
    let i = 0;
    const sub = el.querySelector('.ob-load-sub');
    obStageTimer = setInterval(() => {
      i = (i + 1) % stages.length;
      if(!sub) return;
      sub.classList.remove('in');
      void sub.offsetWidth;
      sub.textContent = stages[i];
      sub.classList.add('in');
    }, Math.max(420, Math.round(ms / stages.length)));
  }
}
function obLoadHide(){
  clearInterval(obStageTimer);
  obStageTimer = null;
  const el = document.getElementById('obLoad');
  if(!el || el.hidden) return;
  el.classList.add('out');
  setTimeout(() => {
    if(el.classList.contains('out')) el.hidden = true;
  }, 180);
}
function obResetLoad(){
  clearTimeout(obTimer);
  clearTimeout(obBmiTimer);
  clearInterval(obStageTimer);
  obStageTimer = null;
  obBmiSeq++;
  obBusy = false;
  obReadyAt = 0;
  obPendingNext = false;
  const el = document.getElementById('obLoad');
  if(el){ el.hidden = true; el.classList.remove('out'); }
}

function startOnboarding(opts){
  obResetLoad();
  ob = {
    step:1,
    data:{ sex:'female', planId:'seimbang', activity:'light', muslim:true },
    error:'', result:false,
    fromGate:!!(opts && opts.fromGate),
    guest:!!(opts && opts.guest) || Store.isGuest(),
  };
  $('#gate').hidden = true;
  $('#app').hidden = true;
  $('#onboard').hidden = false;
  const onb = $('#onboard');
  if(onb) onb.scrollTop = 0;
  renderOb();
}

function renderOb(){
  const d = ob.data;
  applySexTheme(d.sex);
  const step = ob.step;
  let inner = '';

  if(step === 1){
    inner = `
      <span class="ob-badge">Langkah 1 dari ${OB_STEPS}${ob.guest ? ' · Mode jelajah' : ''}</span>
      <h1 class="ob-title">Tentang kamu</h1>
      <p class="ob-desc">Dipakai untuk menghitung kebutuhan kalori dan target yang realistis. Tidak dikirim ke mana-mana.</p>
      ${ob.guest ? `<div class="note info js-guest-note">Mode jelajah tanpa akun: isiannya sama seperti pengguna akun. Bedanya hanya penyimpanan — data di sini tidak disimpan permanen dan hilang saat tab ditutup atau setelah kamu masuk akun.</div>` : ''}

      <div class="field">
        <label class="field-label">Nama panggilan</label>
        <input class="input" id="obName" placeholder="Contoh: Renyr" value="${esc(d.name||'')}" autocomplete="off">
      </div>

      <div class="field">
        <label class="field-label">Jenis kelamin</label>
        <div class="seg" data-seg="sex">
          <button type="button" data-val="female" class="${d.sex==='female'?'on':''}">Perempuan</button>
          <button type="button" data-val="male" class="${d.sex==='male'?'on':''}">Laki-laki</button>
        </div>
      </div>

      <div class="field">
        <label class="field-label">Umur</label>
        <div class="input-suffix">
          <input class="input" id="obAge" type="number" inputmode="numeric" placeholder="25" value="${d.age||''}">
          <span>tahun</span>
        </div>
      </div>
    `;
  }

  if(step === 2){
    inner = `
      <span class="ob-badge">Langkah 2 dari ${OB_STEPS}</span>
      <h1 class="ob-title">Tinggi, berat, target</h1>
      <p class="ob-desc">Berat sekarang dan berat yang ingin kamu capai. BMI dihitung otomatis begitu tinggi &amp; berat terisi.</p>

      <div class="field">
        <label class="field-label">Tinggi badan</label>
        <div class="input-suffix"><input class="input" id="obHeight" type="number" inputmode="decimal" placeholder="160" value="${d.height||''}"><span>cm</span></div>
      </div>
      <div class="field">
        <label class="field-label">Berat sekarang</label>
        <div class="input-suffix"><input class="input" id="obWeight" type="number" inputmode="decimal" placeholder="60" value="${d.weight||''}"><span>kg</span></div>
      </div>
      <div class="ob-bmi idle" id="obBmi" aria-live="polite"><span class="ob-bmi-idle-t">Isi tinggi &amp; berat badan — BMI dan kategorinya akan muncul di sini.</span></div>
      <div class="field">
        <label class="field-label">Target berat</label>
        <div class="input-suffix"><input class="input" id="obTarget" type="number" inputmode="decimal" placeholder="55" value="${d.targetWeight||''}"><span>kg</span></div>
        <div class="field-hint" id="obTargetHint">Kosongkan untuk memakai saran otomatis.</div>
      </div>
    `;
  }

  if(step === 3){
    inner = `
      <span class="ob-badge">Langkah 3 dari ${OB_STEPS}</span>
      <h1 class="ob-title">Fitur ibadah</h1>
      <p class="ob-desc">SYLA punya fitur ibadah Islam: jadwal sholat, arah kiblat, Al-Qur'an, kalender Hijriah, dan checklist amalan. Supaya tampilannya pas untukmu, boleh kami tahu dulu?</p>

      <div class="field">
        <label class="field-label">Apakah kamu seorang Muslim?</label>
        <div class="seg" data-seg="muslim">
          <button type="button" data-val="1" class="${d.muslim !== false ? 'on' : ''}">Ya, Muslim</button>
          <button type="button" data-val="0" class="${d.muslim === false ? 'on' : ''}">Bukan Muslim</button>
        </div>
      </div>
      <div class="note info">Bukan bermaksud apa-apa — ini hanya supaya fitur yang tidak kamu butuhkan tidak mengganggu tampilan. Kalau kamu <b>bukan Muslim</b>, semua fitur ibadah akan kami nonaktifkan dan hilangkan dari aplikasi. Pilihan ini bisa diubah kapan saja di menu <b>Atur → Fitur ibadah</b>.</div>
    `;
  }

  if(step === 4){
    inner = `
      <span class="ob-badge">Langkah 4 dari ${OB_STEPS}</span>
      <h1 class="ob-title">Aktivitas harian</h1>
      <p class="ob-desc">Seberapa banyak kamu bergerak di luar olahraga yang direncanakan?</p>
      <div class="field">
        <label class="field-label">Tingkat aktivitas</label>
        <select class="select" id="obActivity">
          ${Object.keys(Engine.ACTIVITY_LABEL).map(k =>
            `<option value="${k}" ${d.activity===k?'selected':''}>${Engine.ACTIVITY_LABEL[k]}</option>`
          ).join('')}
        </select>
        <div class="field-hint">Kalau ragu, pilih "Ringan". Lebih baik underestimate.</div>
      </div>
      <div class="field">
        <label class="field-label">Jam tidur (perkiraan)</label>
        <div class="input-group">
          <input class="input" id="obSleepStart" type="time" value="${d.sleepStart||'23:00'}">
          <input class="input" id="obSleepEnd" type="time" value="${d.sleepEnd||'06:00'}">
        </div>
        <div class="field-hint">Tidur cukup (7–9 jam) sangat memengaruhi nafsu makan & progres diet.</div>
      </div>
    `;
  }

  if(step === 5){
    const plan = window.DIET_PLANS.find(x => x.id === d.planId) || window.DIET_PLANS[0];
    inner = `
      <span class="ob-badge">Langkah 5 dari ${OB_STEPS}</span>
      <h1 class="ob-title">Pilih rencana diet</h1>
      <p class="ob-desc">Ketuk kartu untuk memilih — tanda centang menunjukkan pilihanmu. Bisa diubah kapan saja di menu Atur.</p>
      <div id="obPlans" class="plan-list">
        ${window.DIET_PLANS.map(p => planCardHTML(p, { selected:d.planId === p.id, mode:'ob', full:false })).join('')}
      </div>
      <div class="plan-picked">Rencana dipilih: <b>${esc(plan.name)}</b> · ${esc(plan.tag || '')}</div>
      <div class="note warn" style="margin-top:10px">Aplikasi ini alat bantu, bukan pengganti nasihat medis. Konsultasi dokter bila punya kondisi khusus.</div>
    `;
  }

  $('#onboard').innerHTML = `
    <div class="onboard-inner">
      <div class="ob-step on">${inner}</div>
      <div class="ob-alert" id="obAlert" role="alert" aria-live="assertive" ${ob.error ? '' : 'hidden'}>${esc(ob.error || '')}</div>
      <div class="ob-foot">
        <button type="button" class="btn ghost" data-ob="back">Kembali</button>
        <button type="button" class="btn" data-ob="next">${step < OB_STEPS ? 'Lanjut' : 'Lihat hasil'}</button>
      </div>
      <div class="ob-dots">${Array.from({length:OB_STEPS},(_,i)=>`<i class="${i+1===step?'on':''}"></i>`).join('')}</div>
      <div class="ob-swipe-hint">Geser ke kiri untuk kembali</div>
    </div>
  `;
  linkFieldLabels($('#onboard'));
  window.scrollTo(0,0);
  const onb = $('#onboard');
  if(onb) onb.scrollTop = 0;
  if(step !== 2){ clearTimeout(obBmiTimer); obBmiSeq++; }
  if(step === 2 && d.height && d.weight){
    clearTimeout(obBmiTimer);
    obBmiTimer = setTimeout(() => { if(ob.step === 2) obBmiKick(); }, 180);
  }
  obPendingNext = false;
  obReadyAt = Date.now() + 420;
}

/* ---------- BMI loading di langkah 2 ----------
   Begitu tinggi & berat valid, tampil spinner kecil "Menyiapkan BMI…"
   selama ±0,85 detik, lalu hasil BMI muncul dengan animasi. */
function obBmiIdleHTML(){
  return '<span class="ob-bmi-idle-t">Isi tinggi &amp; berat badan — BMI dan kategorinya akan muncul di sini.</span>';
}
function obBmiResultHTML(h, w){
  const bmiV = Engine.bmi(w, h), cls = Engine.bmiClass(bmiV);
  const obese = cls.id === 'obes1' || cls.id === 'obes2';
  return `
    <div class="ob-bmi-val"><b>${num(bmiV,1)}</b><span>BMI</span></div>
    <div class="ob-bmi-info">
      <b>${esc(cls.label)}</b>
      <span>Tinggi ${num(h,0)} cm · berat ${num(w,1)} kg · dihitung otomatis.${obese ? ' Termasuk obesitas — sebaiknya konsultasi ke tenaga kesehatan.' : ''}</span>
    </div>`;
}
function obBmiNextBtn(busyText){
  const nb = document.querySelector('#onboard [data-ob="next"]');
  if(!nb) return;
  if(busyText){
    nb.disabled = true;
    nb.classList.add('is-loading');
    nb.textContent = busyText;
  }else{
    nb.disabled = false;
    nb.classList.remove('is-loading');
    if(ob.step < OB_STEPS) nb.textContent = 'Lanjut';
    else nb.textContent = 'Lihat hasil';
  }
}
function obBmiCancelNext(){
  if(!obPendingNext) return;
  obPendingNext = false;
  obBmiNextBtn('');
}
function parseNumInput(v){
  return parseFloat(String(v == null ? '' : v).replace(',', '.'));
}
function obBmiKick(){
  clearTimeout(obBmiTimer);
  const box = document.getElementById('obBmi');
  if(!box) return;
  const h = parseNumInput((document.getElementById('obHeight') || {}).value);
  const w = parseNumInput((document.getElementById('obWeight') || {}).value);
  const valid = isFinite(h) && isFinite(w) && h >= 100 && h <= 250 && w >= 20 && w <= 300;
  const seq = ++obBmiSeq;
  if(!valid){
    box.className = 'ob-bmi idle';
    box.innerHTML = obBmiIdleHTML();
    obBmiCancelNext();
    return;
  }
  const wasOk = box.classList.contains('ok');
  box.className = 'ob-bmi loading';
  box.innerHTML = `<span class="ob-mini-spin" aria-hidden="true"></span>
    <div class="ob-bmi-load-t"><b>Menyiapkan BMI…</b><span>Mengolah tinggi ${num(h,0)} cm &amp; berat ${num(w,1)} kg.</span></div>`;
  obBmiTimer = setTimeout(() => {
    if(seq !== obBmiSeq) return;
    const el = document.getElementById('obBmi');
    if(!el) return;
    const cls = Engine.bmiClass(Engine.bmi(w, h));
    const obese = cls.id === 'obes1' || cls.id === 'obes2';
    el.className = 'ob-bmi ok' + (obese ? ' is-obese' : '');
    el.innerHTML = obBmiResultHTML(h, w);
    /* Di layar HP, keyboard bisa menutupi kotak hasil BMI — gulir agar
       hasilnya benar-benar terlihat begitu muncul. */
    try{
      const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 0;
      const r = el.getBoundingClientRect();
      if(vh && (r.bottom > vh - 8 || r.top < 8)) el.scrollIntoView({ block:'nearest', behavior:'smooth' });
    }catch(_e){}
    /* Bila tadi pengguna langsung menekan Lanjut, lanjutkan ke langkah
       berikutnya setelah hasil BMI sempat terlihat. */
    if(obPendingNext){
      obPendingNext = false;
      obBmiNextBtn('');
      obReadyAt = Date.now() + 320;
      setTimeout(() => { if(ob.step === 2 && !$('#onboard').hidden) obNext(); }, 360);
    }
  }, wasOk ? 320 : 850);
}
function onObBmiInput(e){
  if(ob.step !== 2 || !e.target || !e.target.id) return;
  if(e.target.id !== 'obHeight' && e.target.id !== 'obWeight') return;
  obPendingNext = false;
  obBmiNextBtn('');
  obBmiKick();
}

/* Tampilkan pesan kesalahan tepat di dekat tombol + sorot isian yang kurang.
   Toast dinaikkan di atas lapisan onboarding supaya selalu terlihat. */
function obFail(msg, fieldId){
  ob.error = msg;
  const al = $('#obAlert');
  if(al){ al.textContent = msg; al.hidden = false; }
  const field = fieldId ? document.getElementById(fieldId) : null;
  if(field){
    field.classList.add('invalid');
    field.setAttribute('aria-invalid', 'true');
    const wrap = field.closest('.field');
    if(wrap) wrap.classList.add('invalid');
    try { field.focus({ preventScroll: true }); } catch(_){ field.focus(); }
  }
  if(al && al.scrollIntoView) al.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  toast(msg);
  return false;
}

function obClearError(){
  if(!ob.error) return;
  ob.error = '';
  const al = $('#obAlert');
  if(al){ al.hidden = true; al.textContent = ''; }
  $$('#onboard .field.invalid').forEach(f => f.classList.remove('invalid'));
  $$('#onboard .input.invalid').forEach(f => {
    f.classList.remove('invalid');
    f.removeAttribute('aria-invalid');
  });
}

function onObInput(e){
  if(e.target && e.target.closest && e.target.closest('#onboard')) obClearError();
}

function obBack(){
  if(obBusy) return;
  if(Date.now() < obReadyAt) return;
  const onb = $('#onboard');
  if(!onb || onb.hidden) return;
  ob.error = '';
  /* Layar hasil: kembali ke langkah terakhir. */
  if(ob.result){
    ob.result = false;
    ob.step = OB_STEPS;
    renderOb();
    return;
  }
  /* Langkah 2–4: kembali ke slide sebelumnya tanpa kehilangan isian. */
  if(ob.step > 1){
    obCapture();
    ob.step--;
    renderOb();
    return;
  }
  /* Langkah 1: pengguna yang sudah masuk akun tidak dikembalikan ke gerbang
     login (sesi tetap aktif); pengguna dari gerbang kembali ke sambutan. */
  if(window.Cloud && Cloud.loggedIn()){
    toast('Selesaikan data awal dulu untuk masuk ke aplikasi.');
    return;
  }
  obCapture();
  onb.hidden = true;
  onb.innerHTML = '';
  $('#app').hidden = true;
  if(window.Gate && Gate.show) Gate.show(true);
  else location.reload();
}

/* Geser kiri di halaman = kembali ke slide sebelumnya.
   Geser kiri/kanan di pemilih jenis kelamin = ganti Perempuan/Laki-laki. */
function onObTouchStart(e){
  if(e.touches.length !== 1){ obTouch = null; return; }
  const t = e.touches[0];
  obTouch = { x:t.clientX, y:t.clientY, target:e.target };
}
function onObTouchEnd(e){
  if(obBusy){ obTouch = null; return; }
  if(!obTouch || !e.changedTouches.length){ obTouch = null; return; }
  const t = e.changedTouches[0];
  const dx = t.clientX - obTouch.x, dy = t.clientY - obTouch.y;
  const target = obTouch.target;
  obTouch = null;
  if(Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
  const seg = target && target.closest ? target.closest('[data-seg="sex"]') : null;
  if(seg && !ob.result){
    obSkipTap = Date.now() + 400;
    obCapture();
    ob.data.sex = ob.data.sex === 'female' ? 'male' : 'female';
    ob.error = '';
    renderOb();
    return;
  }
  if(dx < 0) obBack();
}

/* Ambil isian tanpa validasi (dipakai saat pindah pilihan) */
function obCapture(){
  const g = id => { const el = document.getElementById(id); return el ? el.value : undefined; };
  if(ob.step === 1){
    const n = g('obName'); if(n !== undefined) ob.data.name = n.trim();
    const a = g('obAge'); if(a !== undefined && a !== '') ob.data.age = +a;
  }
  if(ob.step === 2){
    const h = g('obHeight'); if(h !== undefined && h !== '') ob.data.height = +h;
    const w = g('obWeight'); if(w !== undefined && w !== '') ob.data.weight = +w;
    const t = g('obTarget'); if(t !== undefined && t !== '') ob.data.targetWeight = +t;
  }
  if(ob.step === 4){
    const a = g('obActivity'); if(a !== undefined) ob.data.activity = a;
    const ss = g('obSleepStart'); if(ss !== undefined) ob.data.sleepStart = ss;
    const se = g('obSleepEnd'); if(se !== undefined) ob.data.sleepEnd = se;
  }
}

function obCollect(){
  if(ob.step === 1){
    const name = $('#obName') ? $('#obName').value.trim() : '';
    const age  = $('#obAge') && $('#obAge').value !== '' ? +$('#obAge').value : NaN;
    if(!name) return obFail('Nama panggilan belum diisi. Isi dulu, ya.', 'obName');
    if(isNaN(age)) return obFail('Umur belum diisi. Isi dulu, ya.', 'obAge');
    if(age < 12 || age > 90) return obFail('Umur harus antara 12 dan 90 tahun.', 'obAge');
    ob.data.name = name; ob.data.age = age;
  }
  if(ob.step === 2){
    const hs = $('#obHeight') ? $('#obHeight').value : '';
    const ws = $('#obWeight') ? $('#obWeight').value : '';
    const h = hs !== '' ? parseNumInput(hs) : NaN;
    const w = ws !== '' ? parseNumInput(ws) : NaN;
    const t = $('#obTarget') && $('#obTarget').value !== '' ? parseNumInput($('#obTarget').value) : 0;
    if(isNaN(h)) return obFail('Tinggi badan belum diisi. Isi dulu, ya.', 'obHeight');
    if(h < 130 || h > 220) return obFail('Tinggi badan harus antara 130 dan 220 cm.', 'obHeight');
    if(isNaN(w)) return obFail('Berat badan belum diisi. Isi dulu, ya.', 'obWeight');
    if(w < 30 || w > 250) return obFail('Berat badan harus antara 30 dan 250 kg.', 'obWeight');
    ob.data.height = h; ob.data.weight = w;
    ob.data.targetWeight = (t && t > 25 && t < 250) ? t : Engine.defaultTargetWeight({ weight:w, height:h });
  }
  if(ob.step === 3){
    ob.data.muslim = ob.data.muslim !== false;
  }
  if(ob.step === 4){
    ob.data.activity = $('#obActivity') ? $('#obActivity').value : 'light';
    ob.data.sleepStart = $('#obSleepStart') ? $('#obSleepStart').value : '23:00';
    ob.data.sleepEnd = $('#obSleepEnd') ? $('#obSleepEnd').value : '06:00';
  }
  return true;
}

/* Loading singkat saat pindah langkah; langkah terakhir memakai loading
   lebih panjang ("menyiapkan dashboard") sebelum layar hasil tampil. */
const OB_STEP_LOAD = {
  1: { title: 'Menyimpan profilmu…', sub: 'Menyiapkan langkah berikutnya.', ms: 700 },
  2: { title: 'Menyiapkan targetmu…', sub: 'BMI & target berat sudah diolah.', ms: 780 },
  3: { title: 'Menyesuaikan fitur…', ms: 850 },
  4: { title: 'Menghitung kebutuhan harian…', sub: 'Mengolah aktivitas & jam tidurmu.', ms: 850 },
};

function obNext(){
  if(obBusy) return;
  if(Date.now() < obReadyAt) return;   /* abaikan tap ganda dari layar sebelumnya */
  ob.error = '';
  if(!obCollect()) return;
  /* BMI wajib selesai dihitung dan terlihat dulu sebelum pindah langkah.
     Bila pengguna langsung menekan Lanjut, tunggu hasil BMI muncul lalu lanjut. */
  if(ob.step === 2){
    const box = document.getElementById('obBmi');
    if(box && !box.classList.contains('ok')){
      obBmiKick();
      obPendingNext = true;
      obBmiNextBtn('Menyiapkan BMI…');
      return;
    }
  }
  if(ob.step === OB_STEPS){ obResultBusy(); return; }
  const step = ob.step;
  const cfg = Object.assign({}, OB_STEP_LOAD[step] || { title:'Menyiapkan…', sub:'', ms: 750 });
  if(step === 3 && ob.data.muslim === false){
    cfg.sub = 'Fitur ibadah akan dinonaktifkan dan disembunyikan.';
  }
  obBusy = true;
  obLoadShow({ kicker: `Langkah ${step} dari ${OB_STEPS}`, title: cfg.title, sub: cfg.sub, ms: cfg.ms });
  clearTimeout(obTimer);
  obTimer = setTimeout(() => {
    obLoadHide();
    obBusy = false;
    ob.step++;
    renderOb();
  }, cfg.ms + 140);
}

function obResultBusy(){
  if(obBusy) return;
  obBusy = true;
  const stages = ob.data.muslim === false
    ? ['Mengolah data dirimu…', 'Menghitung kalori & makro…', 'Menonaktifkan fitur ibadah…', 'Menyiapkan dashboard & informasi…']
    : ['Mengolah data dirimu…', 'Menghitung kalori & makro…', 'Menyiapkan dashboard & informasi…'];
  const ms = 2300;
  obLoadShow({
    kicker: 'Sedang diproses',
    title: 'Kami sedang menyiapkan dashboardmu',
    sub: 'Mengolah data & informasi supaya semuanya siap.',
    stages,
    ms,
  });
  clearTimeout(obTimer);
  obTimer = setTimeout(() => {
    obLoadHide();
    obBusy = false;
    showObResult();
  }, ms + 220);
}

/* Layar hasil setelah langkah 4 */
function showObResult(){
  ob.result = true;
  ob.error = '';
  const d = ob.data;
  const p = {
    name: d.name, sex: d.sex, age: d.age, height: d.height, weight: d.weight,
    targetWeight: d.targetWeight, activity: d.activity, planId: d.planId,
    sleepStart: d.sleepStart || '23:00', sleepEnd: d.sleepEnd || '06:00',
  };
  const b  = Engine.bmr(p);
  const t  = Engine.tdee(p);
  const ct = Engine.calorieTarget(p);
  const base = ct.type === '52' ? ct.average : ct.target;
  const mt = Engine.macroTargets(p, base);
  const plan = Engine.planById(p.planId);
  const proj = Engine.projection(p, ct.type === '52' ? ct.deficitAvg : ct.deficit);
  const bmiV = Engine.bmi(p.weight, p.height);

  $('#app').hidden = true;
  $('#onboard').hidden = false;
  $('#onboard').innerHTML = `
    <div class="onboard-inner">
      <span class="ob-badge">Rencanamu siap</span>
      <h1 class="ob-title">Halo, ${esc(p.name)}.</h1>
      <p class="ob-desc">Ini angka awalmu. Semua bisa diubah nanti di menu <b>Atur</b>.</p>

      <div class="card">
        <div class="kv"><span class="kv-k">BMR (metabolisme dasar)</span><span class="kv-v">${num(b)} <small>kkal</small></span></div>
        <div class="kv"><span class="kv-k">TDEE (kebutuhan harian)</span><span class="kv-v">${num(t)} <small>kkal</small></span></div>
        <div class="kv"><span class="kv-k">Target kalori</span><span class="kv-v" style="color:var(--brand)">${num(base)} <small>kkal</small></span></div>
        <div class="kv"><span class="kv-k">BMI</span><span class="kv-v">${num(bmiV,1)} <small>${Engine.bmiClass(bmiV).label}</small></span></div>
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:10px">Makro harian</div>
        <div class="macros">
          <div class="macro-row"><div class="macro-name">Protein</div><div class="bar protein"><i style="width:100%"></i></div><div class="macro-val">${num(mt.proteinG)} g</div></div>
          <div class="macro-row"><div class="macro-name">Karbo</div><div class="bar carbs"><i style="width:100%"></i></div><div class="macro-val">${num(mt.carbG)} g</div></div>
          <div class="macro-row"><div class="macro-name">Lemak</div><div class="bar fat"><i style="width:100%"></i></div><div class="macro-val">${num(mt.fatG)} g</div></div>
          <div class="macro-row"><div class="macro-name">Serat</div><div class="bar fiber"><i style="width:100%"></i></div><div class="macro-val">${num(mt.fiberG)} g</div></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:8px">${esc(plan.name)}</div>
        <div style="font-size:13px;color:var(--ink-2);line-height:1.5">${esc(plan.desc)}</div>
        ${plan.fasting ? `<div class="note info" style="margin-top:10px">Jendela makan <b>${plan.fasting.start}–${plan.fasting.end}</b> (${plan.fasting.label}).</div>` : ''}
        ${proj && !proj.reached ? `<div class="note" style="margin-top:10px">Dengan pola ini, target <b>${num(p.targetWeight,1)} kg</b> diperkirakan tercapai sekitar <b>${fmtDateObj(proj.date)}</b> (±${num(proj.weeksLeft,1)} minggu).</div>` : ''}
      </div>

      ${d.muslim === false ? `<div class="note" style="margin-top:12px"><b>Fitur ibadah dinonaktifkan</b> sesuai pilihanmu — tab Ibadah, jadwal sholat, kiblat, Al-Qur'an, kalender Hijriah, dan pengingat sholat disembunyikan. Aktifkan lagi kapan saja di <b>Atur → Fitur ibadah</b>.</div>` : ''}

      <div class="ob-foot">
        <button class="btn ghost" data-ob="restart">Ulangi</button>
        <button class="btn" data-ob="finish">Mulai</button>
      </div>
      <div class="ob-dots">${Array.from({length:OB_STEPS},()=>'<i></i>').join('')}</div>
    </div>
  `;
  window.scrollTo(0,0);
  const onb = $('#onboard');
  if(onb) onb.scrollTop = 0;
  obPendingNext = false;
  obReadyAt = Date.now() + 450;
}

function obFinish(){
  if(obBusy) return;
  if(Date.now() < obReadyAt) return;
  obBusy = true;
  const guest = !!ob.guest;
  obLoadShow({
    kicker: 'Hampir selesai',
    title: 'Membuka dashboardmu…',
    sub: guest ? 'Menyiapkan mode jelajah untukmu.' : 'Menyiapkan semua informasi untukmu.',
    ms: 900,
  });
  clearTimeout(obTimer);
  obTimer = setTimeout(() => {
    obLoadHide();
    obBusy = false;
    obFinishNow();
  }, 1000);
}

function obFinishNow(){
  const d = ob.data;
  const isGuest = !!ob.guest;
  /* Mode jelajah: mulai dari penyimpanan sesi yang bersih (sessionStorage).
     Data lokal milik pengguna lain di perangkat ini tidak disentuh. */
  if(isGuest){
    Store.clearMemory();
    Store.setMode('guest');
    Store.wipe();
  }
  Store.setProfile({
    name: d.name, sex: d.sex, age: d.age, height: d.height, weight: d.weight,
    targetWeight: d.targetWeight, activity: d.activity, planId: d.planId,
    muslim: d.muslim !== false,
    sleepStart: d.sleepStart || '23:00', sleepEnd: d.sleepEnd || '06:00',
  });
  const prof = Store.getProfile();
  if(prof){
    if(isGuest) prof.guest = true;
    else delete prof.guest;
    Store.save();
  }
  $('#onboard').hidden = true;
  $('#app').hidden = false;
  ob.result = false;
  currentTab = 'hari';
  render(true);
  if(isGuest){
    toast('Profil sementara tersimpan. Data mode jelajah hilang saat tab ditutup.');
    return;
  }
  toast('Profil tersimpan. Selamat memulai!');
  /* Akun yang baru melengkapi data langsung dikirim ke server. */
  if(canSync()) doSync(false);
}

/* ======================================================================
   HALAMAN: HARI INI
   ====================================================================== */

/* ======================================================================
   WIDGET RINGKAS + PENGINGAT BACKUP
   Kartu padat gaya widget di beranda: empat angka yang paling sering
   dilihat, semuanya bisa diketuk untuk masuk ke tab terkait.
   ====================================================================== */

/* ======================================================================
   PITA MODE TAMU
   Muncul di beranda saat menjelajah tanpa akun. Menegaskan bahwa data
   hanya bertahan sampai tab ditutup.
   ====================================================================== */

function guestBar(){
  if(!Store.isGuest()) return '';
  return `
    <div class="guest-bar">
      <svg class="gb-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
      <span class="gb-t">Mode jelajah — data hilang saat tab ditutup.</span>
      <button class="gb-b" data-act="gate-account">Buat akun</button>
    </div>`;
}

function widgetCard(p, day, intake, bud, mt, wp){  const remain = Math.round(bud.budget - intake.kcal);
  const water = day.water || 0;
  const pr = prayerNow();
  const nx = pr && pr.next;

  const kalCls = remain < 0 ? 'hot' : '';
  const waterPct = wp.total ? clamp(water / wp.total, 0, 1) : 0;
  const proteinPct = mt.proteinG ? clamp(intake.protein / mt.proteinG, 0, 1) : 0;

  let prayV = '—', prayK = 'Sholat';
  if(nx){
    prayV = Prayer.fmt(nx.at);
    prayK = Prayer.LABEL[nx.key] + (nx.nextDay ? ' besok' : '');
  }
  /* Saat haid, jadwal sholat libur — widget menampilkan status libur. */
  if(isMuslim(p) && haidLiburToday()){
    prayV = 'Libur';
    prayK = 'Haid';
  }
  /* Profil non-Muslim tidak memakai jadwal sholat; widget ke-4 berisi
     progres target berat (lihat tombol di bawah). */

  return `<div class="wg">
    <div class="wg-head">
      <span class="wg-k">${Ic('rencana',14)} Ringkasan hari ini</span>
      <span class="wg-t">${esc(nowTime())}</span>
    </div>
    <div class="wg-grid">
      <button class="wg-cell ${kalCls}" data-act="go-makan" title="${remain < 0 ? 'Kalori melebihi target' : 'Sisa kalori hari ini'}">
        <span class="wg-cell-v">${num(Math.abs(remain))}</span>
        <span class="wg-cell-k">${remain < 0 ? 'Lebih kkal' : 'Sisa kkal'}</span>
      </button>
      <button class="wg-cell" data-act="water-add" data-add="250" title="Tambah 250 ml air">
        <span class="wg-cell-v">${num(water)}<small> ml</small></span>
        <span class="wg-cell-k">Air ${Math.round(waterPct*100)}%</span>
      </button>
      <button class="wg-cell" data-act="go-makan" title="Protein hari ini">
        <span class="wg-cell-v">${num(intake.protein)}<small> g</small></span>
        <span class="wg-cell-k">Prot ${Math.round(proteinPct*100)}%</span>
      </button>
      ${isMuslim(p)
        ? `<button class="wg-cell" data-act="go-ibadah" title="Sholat berikutnya">
        <span class="wg-cell-v">${esc(prayV)}</span>
        <span class="wg-cell-k">${esc(prayK)}</span>
      </button>`
        : `<button class="wg-cell" data-act="go-diet" title="Progres menuju target berat">
        <span class="wg-cell-v">${Math.round(targetProgress(p).pct)}<small>%</small></span>
        <span class="wg-cell-k">Progres target</span>
      </button>`}
    </div>
  </div>`;
}

/* Banner backup: muncul bila data sudah lama tidak diekspor.
   Sengaja tidak memblokir apa pun — hanya pengingat. */
function backupBanner(){
  const s = Store.getSettings();
  const today = Store.todayKey();
  if(s.backupSnoozeUntil && today <= s.backupSnoozeUntil) return '';

  const last = s.lastBackupAt ? new Date(s.lastBackupAt) : null;
  const prof = Store.getProfile();
  let ref = last || (prof && prof.createdAt ? new Date(prof.createdAt) : null);
  /* Profil lama (dibuat sebelum fitur ini ada) tidak punya createdAt.
     Pakai catatan hari paling awal sebagai perkiraan umur data. */
  if(!ref){
    const oldest = Object.keys(Store.state.days).sort()[0];
    if(oldest) ref = new Date(oldest + 'T12:00:00');
  }
  if(!ref) return '';

  const days = Math.floor((Date.now() - ref.getTime()) / 86400000);
  const limit = last ? 7 : 3;   /* belum pernah backup: beri waktu 3 hari */
  if(days < limit) return '';

  const msg = last
    ? `Sudah ${days} hari sejak backup terakhir.`
    : `Data ini belum pernah dibackup.`;

  return `<div class="bk-banner">
    <div class="bk-banner-main">
      <div class="bk-banner-t">${esc(msg)}</div>
      <div class="bk-banner-s">Data hanya ada di HP ini. iOS bisa menghapusnya bila lama tidak dibuka.</div>
    </div>
    <button class="btn sm" data-act="export">${Ic('unduh',16)} Backup</button>
    <button class="icon-btn" data-act="backup-snooze" aria-label="Ingatkan nanti" style="width:30px;height:30px;box-shadow:none;background:transparent;border:none;color:var(--amber)">${Glyph('close',14)}</button>
  </div>`;
}

/* ---------- Kartu ringkas Monetra di Beranda ---------- */
function monetraHomeCard(){
  if(!window.Monetra) return '';
  const s = Monetra.homeSummary();
  const rp = n => (n < 0 ? '-' : '') + 'Rp' + num(Math.abs(n));
  /* angka ringkas untuk kolom sempit di kartu beranda: 1,25 jt / 750 rb */
  const rpRingkas = n => {
    const v = Math.abs(n);
    if(v >= 1e9) return num(v / 1e9, 2) + ' M';
    if(v >= 1e6) return num(v / 1e6, 2) + ' jt';
    if(v >= 1e3) return num(v / 1e3) + ' rb';
    return rp(v);
  };
  const budgetTxt = s.budget > 0
    ? (s.left >= 0 ? 'Sisa ' + rpRingkas(s.left) : 'Lebih ' + rpRingkas(Math.abs(s.left)))
    : 'Belum diatur';
  const budgetFull = s.budget > 0
    ? (s.left >= 0 ? 'Sisa ' + rp(s.left) : 'Lebih ' + rp(Math.abs(s.left)))
    : 'Belum diatur';
  return `
    <div class="card mn-home" data-act="go-monetra">
      <div class="mn-home-top">
        <div class="avatar" style="background:var(--teal-soft)">${Ic('belanja',22)}</div>
        <div class="li-main">
          <div class="li-title">Monetra</div>
          <div class="li-sub">Catatan uang &amp; anggaran bulan ini</div>
        </div>
        <span class="row-arrow">${Glyph('chevron',18)}</span>
      </div>
      <div class="mn-home-stats">
        <div><span>Keluar hari ini</span><b>${rp(s.today)}</b></div>
        <div><span>Bulan ini</span><b>${rp(s.expense)}</b></div>
        <div><span>Anggaran</span><b class="${s.left != null && s.left < 0 ? 'over' : ''}" title="${esc(budgetFull)}">${budgetTxt}</b></div>
      </div>
      ${s.billsDue > 0 ? `<div class="note ${s.billsOverdue > 0 ? 'warn' : 'info'}" style="margin:10px 0 0;font-size:11.5px">
        ${s.billsOverdue > 0
          ? `<b>${s.billsOverdue} tagihan lewat jatuh tempo</b>`
          : `<b>${s.billsDue} tagihan jatuh tempo dekat</b>`} · total ${rp(s.billsDueAmount)}. Ketuk untuk membuka Monetra.
      </div>` : ''}
      <div class="btn-row">
        <button class="btn soft sm" data-act="mn-add-expense">${Glyph('plus',15)} Catat pengeluaran</button>
        <button class="btn ghost sm" data-act="go-monetra">Buka Monetra</button>
      </div>
    </div>`;
}

/* ---------- Menu bagian ringkas untuk tab selain Atur & Ibadah ----------
   Tombol ikon di atas, satu panel tampil. Pilihan bagian diingat di
   perangkat ini (localStorage; sessionStorage untuk mode jelajah) supaya
   tidak ikut sinkron/backup akun. */
const TABVIEW_KEY = 'syla.tabview';
function tabViewStore(){
  try { return Store.isGuest() ? sessionStorage : localStorage; } catch(_){ return localStorage; }
}
function tabViewGet(tab, ids, fallback){
  try {
    const raw = tabViewStore().getItem(TABVIEW_KEY);
    const st = raw ? JSON.parse(raw) : null;
    const v = st && typeof st === 'object' ? st[tab] : null;
    if(ids.indexOf(v) >= 0) return v;
  } catch(_){}
  if(fallback && ids.indexOf(fallback) >= 0) return fallback;
  return ids[0];
}
function tabViewSet(tab, id){
  try {
    const raw = tabViewStore().getItem(TABVIEW_KEY);
    let st = raw ? JSON.parse(raw) : {};
    if(!st || typeof st !== 'object') st = {};
    st[tab] = id;
    tabViewStore().setItem(TABVIEW_KEY, JSON.stringify(st));
  } catch(_){}
}
function secMenu(tab, secs, fallback){
  const items = (secs || []).filter(s => s && s.html);
  if(!items.length) return '';
  const ids = items.map(s => s.id);
  const cur = tabViewGet(tab, ids, fallback);
  const active = items.find(s => s.id === cur) || items[0];
  return `
    <nav class="ib-menu${items.length > 8 ? ' many' : ''}" role="tablist" aria-label="Menu bagian">
      ${items.map(s => `
        <button type="button" class="ib-menu-btn ${s.id === active.id ? 'active' : ''}" role="tab"
          aria-selected="${s.id === active.id ? 'true' : 'false'}"
          data-tab-sec="${s.id}" data-tab-owner="${esc(tab)}">
          <span class="ib-menu-ic">${Ic(s.icon, 18)}</span>
          <span class="ib-menu-tx">${esc(s.label)}</span>
        </button>`).join('')}
    </nav>
    <div class="ib-panel" role="tabpanel">
      ${active.html}
    </div>`;
}
window.secMenu = secMenu;

function viewHari(){
  const p = P();
  if(!p) return '';
  const key = Store.todayKey();
  const day = Store.getDayOrCreate(key);
  const { ct, plan } = targetInfo(p);
  const bud = dayBudget(p, day, ct);
  const intake = Engine.sumIntake(day.meals);
  const mt = Engine.macroTargets(p, bud.base);
  const wp = waterPlanFor(p, day.water || 0);
  const remaining = bud.budget - intake.kcal;
  const used = clamp(intake.kcal / bud.budget, 0, 1);
  const bmiV = Engine.bmi(p.weight, p.height);
  const bmiC = Engine.bmiClass(bmiV);
  const deficit = ct.type === '52' ? ct.deficitAvg : ct.deficit;
  const proj = Engine.projection(p, deficit);

  const fast = plan.fasting;
  const activeFast = Store.activeFast();
  let fastPill = '';
  let fastCard = '';
  if(activeFast){
    const elH = Store.fastHours(activeFast);
    const tg = activeFast.targetH || 16;
    const leftH = Math.max(0, tg - elH);
    const done = tg - elH <= 0;
    fastPill = `<span class="pill">${done ? Ic('centang',16) + ' Target puasa tercapai' : Ic('timer',16) + ' Puasa ' + num(elH,1) + ' jam · sisa ' + num(leftH,1) + ' jam'}</span>`;
  } else if(fast){
    const now = nowTime();
    const inWin = Engine.hoursBetween(fast.start, now) <= Engine.hoursBetween(fast.start, fast.end);
    fastPill = `<span class="pill">${inWin ? Ic('piring',16) + ' Jendela makan terbuka' : Ic('malam',16) + ' Sedang puasa'} · ${fast.start}–${fast.end}</span>`;
  }
  if(fast){
    const now = nowTime();
    const inWin = Engine.hoursBetween(fast.start, now) <= Engine.hoursBetween(fast.start, fast.end);
    const eatingH = Engine.hoursBetween(fast.start, fast.end);
    const elapsed = Engine.hoursBetween(fast.start, now);
    const winPct = clamp(elapsed / eatingH, 0, 1);
    fastCard = `
      <div class="card">
        <div class="card-head">
          <div class="card-title">${inWin ? 'Jendela makan' : 'Puasa'}</div>
          <span class="badge ${inWin?'green':'violet'}">${inWin ? 'Terbuka' : 'Berjalan'}</span>
        </div>
        <div class="kv"><span class="kv-k">Jendela makan</span><span class="kv-v">${fast.start} – ${fast.end}</span></div>
        <div class="kv"><span class="kv-k">Durasi makan</span><span class="kv-v">${num(eatingH,1)} jam</span></div>
        <div class="kv"><span class="kv-k">Durasi puasa</span><span class="kv-v">${num(24-eatingH,1)} jam</span></div>
        <div class="bar" style="margin-top:10px;background:var(--bg-2)"><i style="width:${(winPct*100).toFixed(1)}%;background:${inWin?'var(--brand)':'var(--violet)'}"></i></div>
        <div class="note ${inWin?'info':'warn'}" style="margin-top:12px">
          ${inWin
            ? 'Waktunya makan. Prioritaskan protein dan sayur agar kenyang sampai jendela berikutnya.'
            : 'Saat puasa: air, kopi/teh tanpa gula boleh. Hindari olahraga berat berlebihan bila belum terbiasa.'}
        </div>
      </div>`;
  } else if(ct.type === '52'){
    if(!activeFast) fastPill = `<span class="pill">${day.fastDay ? Ic('malam',16) + ' Hari puasa 5:2' : Ic('piring',16) + ' Hari makan normal'}</span>`;
    fastCard = `
      <div class="card">
        <div class="card-head">
          <div class="card-title">Puasa 5:2</div>
          <span class="badge ${day.fastDay?'amber':'green'}">${day.fastDay?'Hari puasa':'Hari normal'}</span>
        </div>
        <div class="kv"><span class="kv-k">Hari normal</span><span class="kv-v">${num(ct.normal)} kkal</span></div>
        <div class="kv"><span class="kv-k">Hari puasa</span><span class="kv-v">${num(ct.fast)} kkal</span></div>
        <button class="btn block soft sm" style="margin-top:12px" data-act="toggle-fastday">
          ${day.fastDay ? 'Jadikan hari normal' : 'Tandai hari ini hari puasa'}
        </button>
      </div>`;
  }

  const insights = buildInsights(p, day, intake, bud, mt, wp);

  const secs = [
    { id:'makan', label:'Makan', icon:'piring', html: `
      <div class="card">
        <div class="card-head">
          <div class="card-title">Makronutrien</div>
          <div class="card-sub">${num(intake.protein)}/${num(mt.proteinG)} g protein</div>
        </div>
        <div class="macros">
          ${macroRow('Protein', intake.protein, mt.proteinG, 'protein')}
          ${macroRow('Karbo',   intake.carb,    mt.carbG,    'carbs')}
          ${macroRow('Lemak',   intake.fat,     mt.fatG,     'fat')}
          ${macroRow('Serat',   intake.fiber,   mt.fiberG,   'fiber')}
        </div>
        ${ct.surplus ? `<div class="note info" style="margin-top:12px">Targetmu berada <b>di atas</b> kebutuhan harian (surplus ${num(ct.target - ct.maintenance)} kkal) karena target beratmu ingin dinaikkan. Fokus pada latihan beban + protein cukup.</div>` : ''}
        <div class="btn-row" style="margin-top:14px">
          <button class="btn sm soft" data-act="go-makan">${Ic('piring',16)} Makanan</button>
          <button class="btn sm ghost" data-act="add-weight">${Ic('timbangan',17)} Timbang</button>
        </div>
      </div>

      <div class="card card-tight">
        <div class="card-head" style="margin-bottom:8px">
          <div class="card-title">Catatan makan hari ini</div>
          <button class="btn sm ghost" data-act="go-makan" style="height:30px;padding:0 10px;font-size:12px">Semua</button>
        </div>
        ${day.meals.length ? `<div class="list">
          ${day.meals.slice(-4).reverse().map(m => `
            <div class="li">
              <div class="avatar" style="width:36px;height:36px;background:${mealTint(m)}">${Ic(mealIcon(m),22)}</div>
              <div class="li-main">
                <div class="li-title">${esc(m.name)}</div>
                <div class="li-sub">${num(m.grams)} g · ${esc(m.slot)} · ${esc(m.time||'')}</div>
              </div>
              <div class="li-kcal">${num(m.kcal)}</div>
            </div>`).join('')}
        </div>` : `<div class="empty" style="padding:14px">
          <div class="empty-t">Belum ada catatan</div>
          <div class="empty-s">Tambahkan makanan pertamamu lewat tombol di atas.</div>
        </div>`}
      </div>

      ${ct.surplus ? `<div class="note info">Mode <b>menaikkan berat</b>: target kalorimu sengaja di atas kebutuhan. Pilih olahraga beban agar kenaikan lebih banyak otot daripada lemak.</div>` : ''}
      ${ct.maintain ? `<div class="note info">Beratmu sudah di target. Fokus sekarang <b>menjaga</b>: kalori = kebutuhan harian, protein tetap tinggi, tetap bergerak.</div>` : ''}` },
    { id:'puasa', label:'Puasa', icon:'puasa', html: fastCard },
    { id:'air', label:'Air', icon:'gelas', html: `
      <div class="card card-tight">
        <div class="card-head" style="margin-bottom:8px">
          <div class="card-title">${Ic('gelas',18,'ib')} Air minum</div>
          <button class="btn sm ghost" data-act="water-ref" style="padding:4px 10px">Patokan</button>
        </div>
        <div class="water-big">
          <b>${num(day.water || 0)}</b><span>/ ${num(wp.total)} ml</span>
        </div>
        <div class="card-sub" style="margin-top:2px">
          ${Math.floor((day.water||0)/wp.glassMl)} dari ${wp.glasses} gelas · ${esc(waterModeLabel(wp.mode))}
        </div>
        <div class="bar fiber" style="margin-top:8px"><i style="width:${pctStr((day.water||0)/wp.total)};background:linear-gradient(90deg,#9aa8dc,#c6d0f0)"></i></div>
        <div class="btn-row" style="margin-top:10px">
          <button class="btn sm ghost" data-act="water-less">− 250</button>
          <button class="btn sm" data-act="water-add" data-add="250">+ 250 ml</button>
          <button class="btn sm ghost" data-act="water-reset">Reset</button>
        </div>
        ${wp.exAdd ? `<div class="field-hint" style="margin-top:8px">Termasuk +${num(wp.exAdd)} ml untuk olahraga hari ini.</div>` : ''}
      </div>` },
    { id:'agenda', label:'Agenda', icon:'jadwal', html: todayAgendaCard() },
    { id:'analisis', label:'Analisis', icon:'grafik', html: `
      <div class="card">
        <div class="card-head">
          <div class="card-title">Analisis &amp; saran</div>
          <span class="badge ${remaining >= 0 ? 'green' : 'red'}">${remaining >= 0 ? 'Sesuai jalur' : 'Melebihi'}</span>
        </div>
        <div class="insights">
          ${insights.map(i => `<div class="insight">
            <div class="insight-ic" style="background:${i.bg}">${Ic(i.icon,20)}</div>
            <div class="insight-main">
              <div class="insight-t">${i.title}</div>
              <div class="insight-s">${i.text}</div>
            </div>
          </div>`).join('')}
        </div>
      </div>` },
    { id:'tubuh', label:'Tubuh', icon:'timbangan', html: `
      ${mascotCard(p)}
      <div class="stats">
        <div class="stat">
          <div class="stat-k">Berat</div>
          <div class="stat-v">${num(p.weight,1)} <small>kg</small></div>
          <div class="stat-d">Target ${num(p.targetWeight,1)} kg</div>
        </div>
        <div class="stat">
          <div class="stat-k">Perkiraan target</div>
          <div class="stat-v" style="font-size:16px">${proj && !proj.reached ? fmtDateObj(proj.date) : 'Tercapai' + Ic('centang',17,'ib')}</div>
          <div class="stat-d">${proj && !proj.reached ? `±${num(proj.weeksLeft,1)} minggu lagi` : 'Pertahankan pola'}</div>
        </div>
      </div>` },
    { id:'uang', label:'Uang', icon:'belanja', html: monetraHomeCard() },
    { id:'ibadah', label:'Ibadah', icon:'lonceng', html: prayerRemindCard() },
    { id:'cuaca', label:'Cuaca', icon:'cerah', html: weatherCard() },
    { id:'siklus', label:'Siklus', icon:'darah', html: cycleSummaryCard() },
  ];

  return `
    <div class="hero">
      <div class="hero-top">
        <div class="ringbox">
          ${ringSVG(used, 106, 10, cssv('--brand', '#5b6fd6'), 'rgba(255,255,255,.8)')}
          <div class="ring-center">
            <div class="ring-num">${num(remaining < 0 ? Math.abs(remaining) : remaining)}</div>
            <div class="ring-unit">${remaining < 0 ? 'LEBIH' : 'SISA KAL'}</div>
          </div>
        </div>
        <div class="hero-meta">
          <div class="hero-label">Kalori hari ini</div>
          <div class="hero-big">${num(intake.kcal)} <small>/ ${num(bud.budget)} kkal</small></div>
          <div class="hero-row">
            <span>Masuk <b>${num(intake.kcal)}</b></span>
            <span>Bakar <b>${num(bud.burned)}</b></span>
          </div>
        </div>
      </div>
      <div class="hero-pills">
        <span class="pill">${esc(plan.name)}</span>
        ${fastPill}
        <span class="pill">BMI ${num(bmiV,1)} · ${bmiC.label}</span>
      </div>
    </div>

    ${guestBar()}
    ${backupBanner()}

    ${widgetCard(p, day, intake, bud, mt, wp)}

    ${secMenu('hari', secs, 'makan')}
  `;
}

/* Kartu maskot bergambar — ekspresi & kalimatnya dipilih dari data nyata
   (lihat js/mascot.js). Tampil di tab Hari Ini dan Diet.
   `scope` membatasi topik: 'diet' mematikan aturan sholat/amalan supaya
   maskot di menu Diet tidak membahas ibadah. */
function mascotCard(p, scope){
  /* Pilihan ekspresi manual disembunyikan dari Pengaturan; maskot selalu
     mengikuti suasana & data secara otomatis. */
  const r = Mascot.resolve(mascotCtx(p, scope));
  /* Perempuan memakai gambar maskot kawaii; laki-laki/netral memakai emoticon hybrid SVG. */
  const media = (window.Mascot && Mascot.media) ? Mascot.media(r.key, (p && p.sex) || '') : '';
  return `
    <div class="card mascot tone-${esc(r.tone)}">
      <div class="mascot-media">${media}</div>
      <div class="mascot-body">
        <div class="mascot-head">
          <div class="mascot-title">${esc(r.title)}</div>
        </div>
        <div class="mascot-text">${esc(r.text)}</div>
      </div>
    </div>`;
}

/* --------------------------------------------------------------------------
   Konteks maskot: semua angka yang dibaca aturan di mascot.js.
   Semua nilai diambil dari data yang benar-benar tersimpan.
   -------------------------------------------------------------------------- */
function mascotCtx(p, scope){
  const key = Store.todayKey();
  const day = Store.getDay(key) || { meals: [], activities: [], water: 0 };
  const { ct } = targetInfo(p);
  const bud = dayBudget(p, day, ct);
  const intake = Engine.sumIntake(day.meals || []);
  const mt = Engine.macroTargets(p, bud.base);
  const wp = waterPlanFor(p, day.water || 0);
  const prog = targetProgress(p);

  /* olahraga: menit hari ini vs rata-rata 7 hari sebelumnya */
  const exMin = (day.activities || []).reduce((a, b) => a + (+b.minutes || 0), 0);
  const prev = Store.lastNDays(8).slice(0, 7).map(k => {
    const d = Store.getDay(k);
    return d ? (d.activities || []).reduce((a, b) => a + (+b.minutes || 0), 0) : 0;
  });
  const exAvg = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;

  /* Mood dari catatan siklus hari ini. Profil laki-laki tidak memakai data
     siklus sama sekali — termasuk sisa catatan lama — supaya maskot tidak
     membahas haid/PMS yang tabnya memang disembunyikan. */
  const cycleOn = p.sex !== 'male';
  const cl = cycleOn ? Store.getCycleLog(key) : null;
  const cyc = cycleOn ? Cycle.now(Store.getCycles(), key) : null;

  /* ibadah — dimatikan total untuk profil non-Muslim supaya maskot tidak
     pernah menyinggung sholat, amalan, atau puasa sunnah. */
  const muslimOn = isMuslim(p);
  const ib = Store.getIbadah(key);
  const deedsDone = muslimOn ? Object.keys(ib.deeds || {}).length : 0;
  const prayersDone = muslimOn ? Object.keys(ib.prayers || {}).length : 0;
  const sunnahKeys = muslimOn ? Object.keys(ib.sunnah || {}) : [];
  const sunnahNames = sunnahKeys
    .map(id => (Hijri.SUNNAH_PRAYERS.find(s => s.id === id) || {}).t)
    .filter(Boolean)
    .join(', ');
  const pr = muslimOn ? prayerNow() : null;

  /* Timer puasa (IF) — dipakai aturan maskot agar di menu Diet kalimatnya
     menyebut angka nyata, bukan pujian kosong. */
  const af = Store.activeFast();
  const fastTargetH = af ? (af.targetH || 16) : 0;
  const fastElapsedH = af ? Store.fastHours(af) : 0;

  const d = new Date();
  return {
    scope: scope || null,
    hour: d.getHours(),
    dayNum: daysSinceStart(),
    seed: dayOfYear(),
    weight: p.weight,
    prog,
    intake: intake.kcal,
    budget: bud.budget,
    protein: intake.protein,
    proteinTarget: mt.proteinG,
    water: day.water || 0,
    waterTarget: wp.total,
    exMin,
    exAvg,
    mood: cl ? cl.mood : null,
    cycle: cyc ? {
      phase: cyc.phase,
      inPms: !!cyc.inPms,
      lateDays: cyc.lateDays || 0,
      dayNo: cyc.dayNo,
      daysToNext: cyc.daysToNext,
    } : null,
    prayer: (muslimOn && pr) ? {
      nextKey: pr.next ? pr.next.key : null,
      nextLabel: pr.next ? Prayer.LABEL[pr.next.key] : null,
      inMin: pr.next ? pr.next.inMin : null,
      nextDay: pr.next ? pr.next.nextDay : false,
      current: pr.current ? pr.current.key : null,
      done: ib.prayers || {},
      missed: pr.missed || null,
      /* Kalau kartu pengingat sudah tampil di atas, maskot tidak perlu
         mengulang kalimat yang sama — biar tidak dobel. */
      nearShown: prayerRemindVisible(),
    } : null,
    deedsDone,
    deedsTotal: muslimOn ? Hijri.DEEDS.length : 0,
    sunnahDone: sunnahKeys.length,
    sunnahNames,
    prayersDone,
    fastToday: muslimOn && !!ib.fast,
    streak: muslimOn ? Store.ibadahStreak() : 0,
    fast: af ? {
      active: true,
      elapsedH: fastElapsedH,
      targetH: fastTargetH,
      leftH: Math.max(0, fastTargetH - fastElapsedH),
      done: fastElapsedH >= fastTargetH,
    } : null,
  };
}


function ringSVG(fraction, size, stroke, color, track){
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = clamp(fraction, 0, 1);
  const off = c * (1 - f);
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${track || 'rgba(255,255,255,.2)'}" stroke-width="${stroke}"/>
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
      stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/>
  </svg>`;
}

function macroRow(label, val, target, cls){
  const f = target > 0 ? clamp(val / target, 0, 1) : 0;
  return `<div class="macro-row">
    <div class="macro-name">${label}</div>
    <div class="bar ${cls}"><i style="width:${(f*100).toFixed(1)}%"></i></div>
    <div class="macro-val">${num(val)} / ${num(target)} g</div>
  </div>`;
}

function waterModeLabel(mode){
  return mode === 'akg' ? 'AKG Kemenkes'
       : mode === 'efsa' ? 'EFSA'
       : mode === 'manual' ? 'Manual'
       : 'Berat badan';
}

function waterModeRow(mode, title, sub, cur){
  const on = mode === cur;
  return `<button class="li" data-act="water-mode" data-mode="${mode}" style="width:100%;text-align:left">
    <div class="avatar" style="width:34px;height:34px;background:${on ? 'var(--blue-soft)' : 'var(--bg-2)'}">${Ic('gelas',19)}</div>
    <div class="li-main">
      <div class="li-title">${esc(title)}${on ? ' <span class="badge blue">aktif</span>' : ''}</div>
      <div class="li-sub">${esc(sub)}</div>
    </div>
    ${on ? '<span class="row-tick">' + Glyph('check',18) + '</span>' : '<span class="row-arrow">' + Glyph('chevron',18) + '</span>'}
  </button>`;
}

function slotIcon(slot){
  return slot === 'Sarapan' ? 'pagi' : slot === 'Makan Siang' ? 'siang'
       : slot === 'Makan Malam' ? 'malam' : slot === 'Minuman' ? 'gelas' : 'kukis';
}

/* Ikon & latar warna mengikuti jenis makanan yang dicatat. */
function mealIcon(m){
  const f = Engine.foodById(m.foodId);
  return f ? Plate.icon(f) : slotIcon(m.slot || 'Camilan');
}

/* Aktivitas tersimpan sebagai nama; cocokkan balik ke daftar ACTIVITIES. */
function activityIcon(a){
  const list = window.ACTIVITIES || [];
  const found = list.find(x => x.n === a.name);
  return found ? found.icon : 'api';
}
function mealTint(m){
  const f = Engine.foodById(m.foodId);
  return f ? Plate.tone(f.c).tint : 'var(--brand-soft)';
}

function buildInsights(p, day, intake, bud, mt, wp){
  const out = [];
  const over = intake.kcal - bud.budget;

  if(intake.kcal === 0){
    out.push({ icon:'piring', bg:'var(--blue-soft)', title:'Belum ada makanan tercatat', text:'Catat makanan supaya analisis dan sisa kalori akurat.' });
  } else if(over > 50){
    out.push({ icon:'peringatan', bg:'var(--red-soft)', title:`Kelebihan ${num(over)} kkal`, text:'Tidak perlu panik. Jalan cepat 30–45 menit atau kurangi porsi makan berikutnya. Hindari puasa ekstrem sebagai balasan.' });
  } else if(bud.budget - intake.kcal > bud.budget * 0.35){
    out.push({ icon:'turun', bg:'var(--amber-soft)', title:'Sisa kalori masih banyak', text:`Sisa ${num(bud.budget - intake.kcal)} kkal. Makan terlalu sedikit bisa mengorbankan otot dan metabolisme. Tambahkan protein & serat.` });
  } else {
    out.push({ icon:'centang', bg:'var(--brand-soft)', title:'Kalori dalam jalur', text:`Sisa ${num(bud.budget - intake.kcal)} kkal hari ini. Pertahankan pola ini.` });
  }

  const pr = mt.proteinG > 0 ? intake.protein / mt.proteinG : 1;
  if(intake.kcal > 0 && pr < 0.7){
    out.push({ icon:'telur', bg:'var(--blue-soft)', title:'Protein kurang', text:`Baru ${num(intake.protein)} g dari target ${num(mt.proteinG)} g. Tambah telur, tempe, ayam, ikan, atau yogurt agar otot terjaga saat defisit.` });
  } else if(intake.kcal > 0 && pr >= 0.9){
    out.push({ icon:'otot', bg:'var(--brand-soft)', title:'Protein tercukupi', text:'Bagus — ini kunci menjaga massa otot selama defisit kalori.' });
  }

  if(intake.kcal > 0 && intake.fiber < mt.fiberG * 0.5){
    out.push({ icon:'sayur', bg:'var(--brand-soft)', title:'Serat rendah', text:`Serat ${num(intake.fiber)} g dari target ${num(mt.fiberG)} g. Sayur & buah membuat kenyang lebih lama dan gula darah stabil.` });
  }

  if((day.water || 0) < wp.total * 0.5){
    out.push({ icon:'gelas', bg:'var(--blue-soft)', title:'Air minum kurang', text:`Target ±${num(wp.total/1000,1)} L (${wp.glasses} gelas). Baru ${num(day.water||0)} ml. Kurang air sering terasa seperti lapar.` });
  }

  const w = Store.allWeights();
  if(w.length >= 2){
    const diff = w[w.length-1].weight - w[0].weight;
    if(diff <= -0.3) out.push({ icon:'target', bg:'var(--brand-soft)', title:`Turun ${num(Math.abs(diff),1)} kg`, text:'Tren positif. Fokus pada rata-rata mingguan, bukan naik-turun harian.' });
    else if(diff >= 0.3) out.push({ icon:'ulang', bg:'var(--amber-soft)', title:`Naik ${num(diff,1)} kg`, text:'Bisa karena air, garam, atau siklus haid. Lihat tren 7 hari, jangan bereaksi berlebihan pada satu angka.' });
  }

  return out.slice(0, 5);
}

/* ======================================================================
   HALAMAN: MAKAN
   ====================================================================== */

/* ---------- Kartu menu tersimpan di tab Makan ---------- */

function menuQuickCard(){
  const menus = Store.getMenus();
  if(!menus.length){
    return `<div class="card card-tight mn-empty-card">
      <div class="card-head" style="margin-bottom:6px">
        <div class="card-title">${Ic('bekal',18)} Menu tersimpan</div>
        <button class="btn sm soft" data-act="menu-new" style="height:30px;padding:0 11px;font-size:12px">${Glyph('plus',14)} Buat</button>
      </div>
      <div class="card-sub">Sarapan yang sama tiap hari tidak perlu dihitung ulang. Simpan bahannya sekali, lalu catat satu ketukan.</div>
    </div>`;
  }

  const top = menus.slice(0, 6);
  return `<div class="card card-tight">
    <div class="card-head" style="margin-bottom:10px">
      <div class="card-title">${Ic('bekal',18)} Menu tersimpan</div>
      <button class="btn sm ghost" data-act="menu-manage" style="height:30px;padding:0 10px;font-size:12px">Kelola</button>
    </div>
    <div class="mn-chips">
      ${top.map(m => {
        const t = menuTotals(m.items);
        return `<button class="mn-chip" data-menu-log="${m.id}" aria-label="Catat menu ${esc(m.name)}">
          <span class="mn-chip-n">${esc(m.name)}</span>
          <span class="mn-chip-s">${num(t.kcal)} kkal · ${m.items.length} bahan</span>
        </button>`;
      }).join('')}
      <button class="mn-chip mn-chip-new" data-act="menu-new" aria-label="Buat menu baru">
        <span class="mn-chip-n">${Glyph('plus',15)} Baru</span>
        <span class="mn-chip-s">Susun menu</span>
      </button>
    </div>
    <div class="field-hint" style="margin-top:9px">Ketuk menu untuk langsung mencatatnya di hari yang sedang dibuka.</div>
  </div>`;
}

/* Daftar semua menu untuk diubah/dihapus. */
function openMenuManage(){
  const menus = Store.getMenus();
  openSheet('Menu tersimpan',
    'Ketuk menu untuk mengubah bahannya.', `
    ${menus.length ? `<div class="mn-list">
      ${menus.map(m => {
        const t = menuTotals(m.items);
        return `<div class="mn-manage-row">
          <button class="mn-manage-main" data-menu-edit="${m.id}">
            <span class="mn-n">${esc(m.name)}</span>
            <span class="mn-s">${esc(m.slot)} · ${m.items.length} bahan · ${num(t.kcal)} kkal${m.uses ? ' · dipakai ' + m.uses + '×' : ''}</span>
          </button>
          <button class="mn-del" data-menu-del="${m.id}" aria-label="Hapus ${esc(m.name)}">${Glyph('close',13)}</button>
        </div>`;
      }).join('')}
    </div>` : `<div class="empty" style="padding:16px">
      <div class="empty-t">Belum ada menu</div>
      <div class="empty-s">Buat menu pertamamu dari bahan yang biasa kamu makan.</div>
    </div>`}
    <button class="btn block" style="margin-top:14px" data-act="menu-new">${Glyph('plus',16)} Buat menu baru</button>
  `);
}

function viewMakan(){
  const p = P();
  const key = mealDate;
  const day = Store.getDayOrCreate(key);
  const { ct } = targetInfo(p);
  const bud = dayBudget(p, day, ct);
  const intake = Engine.sumIntake(day.meals);
  const mt = Engine.macroTargets(p, ct.target);

  const last7 = Store.lastNDays(7).reverse();
  const chips = last7.map((k, i) => {
    const d = Store.parseKey(k);
    const label = i === 0 ? 'Hari ini' : HARI[d.getDay()] + ' ' + d.getDate();
    return `<button class="chip ${k === key ? 'on' : ''}" data-meal-date="${k}">${label}</button>`;
  }).join('');

  const groups = { 'Sarapan':[], 'Makan Siang':[], 'Makan Malam':[], 'Camilan':[], 'Minuman':[] };
  day.meals.forEach(m => { (groups[m.slot] = groups[m.slot] || []).push(m); });

  const mealList = Object.keys(groups).filter(g => groups[g].length).map(g => `
    <div class="section-label">${esc(g)}</div>
    <div class="card card-tight">
      <div class="list">
        ${groups[g].map(m => `
          <div class="li">
            <div class="avatar" style="width:36px;height:36px;background:${mealTint(m)}">${Ic(mealIcon(m),22)}</div>
            <div class="li-main">
              <div class="li-title">${esc(m.name)}</div>
              <div class="li-sub">${num(m.grams)} g · ${esc(m.time||'')} · P ${num(m.protein)} · K ${num(m.carb)} · L ${num(m.fat)}</div>
            </div>
            <div style="text-align:right">
              <div class="li-kcal">${num(m.kcal)}</div>
              <button class="icon-btn" style="width:26px;height:26px;margin-top:4px;box-shadow:none;background:var(--bg-2)" data-del-meal="${m.id}" aria-label="Hapus">${Glyph('close',13)}</button>
            </div>
          </div>`).join('')}
      </div>
    </div>
  `).join('');

  const acts = day.activities.length ? `
    <div class="section-label">Olahraga &amp; aktivitas</div>
    <div class="card card-tight">
      <div class="list">
        ${day.activities.map(a => `
          <div class="li">
            <div class="avatar amber" style="width:36px;height:36px">${Ic(activityIcon(a),22)}</div>
            <div class="li-main"><div class="li-title">${esc(a.name)}</div><div class="li-sub">${num(a.minutes)} menit</div></div>
            <div style="text-align:right">
              <div class="li-kcal" style="color:var(--amber)">−${num(a.kcal)}</div>
              <button class="icon-btn" style="width:26px;height:26px;margin-top:4px;box-shadow:none;background:var(--bg-2)" data-del-act="${a.id}" aria-label="Hapus">${Glyph('close',13)}</button>
            </div>
          </div>`).join('')}
      </div>
    </div>` : '';

  const kcalOver = Math.round(intake.kcal - bud.budget);
  const secs = [
    { id:'makanan', label:'Makanan', icon:'piring', html: `
      ${menuQuickCard()}
      ${day.meals.length ? mealList : `<div class="card"><div class="empty">
        <div class="empty-emoji">${Ic('piring',40)}</div>
        <div class="empty-t">Belum ada makanan di hari ini</div>
        <div class="empty-s">Tekan tombol <b>Tambah</b>, pilih bahan, lalu sesuaikan gramnya. Kalori dihitung otomatis.</div>
      </div></div>`}` },
    { id:'olahraga', label:'Olahraga', icon:'olahraga', html: `
      ${acts}
      <button class="btn block ghost" data-act="add-act" style="margin-top:4px">${Ic('olahraga',17)} Catat olahraga</button>` },
  ];

  return `
    <div class="chips" style="margin-bottom:14px">${chips}</div>

    <div class="card">
      <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px">
        <div>
          <div class="stat-k">Masuk · ${fmtShort(key)}</div>
          <div class="stat-v" style="font-size:26px">${num(intake.kcal)} <small>kkal</small></div>
          <div class="stat-d ${kcalOver > 0 ? 'over' : ''}">${kcalOver > 0
            ? `${Ic('peringatan',15)} Kalori berlebih ${num(kcalOver)} kkal dari target ${num(bud.budget)} kkal`
            : `Sisa ${num(bud.budget - intake.kcal)} dari ${num(bud.budget)} kkal`}</div>
        </div>
        <button class="btn sm" data-act="add-food">${Glyph('plus',16)} Tambah</button>
      </div>
      <div class="bar" style="margin-top:14px"><i style="width:${pctStr(intake.kcal/bud.budget)};background:${kcalOver > 0 ? 'linear-gradient(90deg,var(--red),#e58a8f)' : 'linear-gradient(90deg,var(--brand),var(--brand-2))'}"></i></div>
      ${kcalOver > 0 ? `<div class="note warn kcal-over" role="status" style="margin-top:12px">${Ic('peringatan',18)} <span><b>Kalori berlebih ${num(kcalOver)} kkal.</b> Kurangi porsi makan berikutnya atau jalan cepat 30–45 menit. Jangan lewati makan sebagai balasan.</span></div>` : ''}
      <div class="mini-bars">
        ${miniBar('Protein', intake.protein, mt.proteinG, '#8b9ad4')}
        ${miniBar('Karbo', intake.carb, mt.carbG, '#e0b45e')}
        ${miniBar('Lemak', intake.fat, mt.fatG, '#b98fd4')}
      </div>
    </div>

    ${secMenu('makan', secs, 'makanan')}
  `;
}

/* ---------- Sheet: tambah makanan (pilih → piring → gram) ---------- */

let foodPick = { step:1, cat:'karbo', q:'', items:[], active:0, fresh:-1, menuMode:false };

function openFoodPicker(){
  foodPick = { step:1, cat:'karbo', q:'', items:[], active:0, fresh:-1, menuMode:false };
  openSheet('Tambah makanan',
    'Ketuk satu atau beberapa makanan — semuanya tampil bertumpuk di piring. Atur gram tiap makanan, lalu tambahkan sekaligus.',
    '<div id="fpWrap"></div>');
  renderFoodPicker();
}

/* Pemilih makanan yang dipakai untuk menyusun menu: hasil pilihan tidak
   langsung masuk ke hari, tapi ditambahkan ke draf menu. */
function openFoodPickerForMenu(){
  foodPick = { step:1, cat:'karbo', q:'', items:[], active:0, fresh:-1, menuMode:true };
  openSheet('Tambah bahan menu',
    'Pilih bahan lalu atur gramnya. Kamu bisa memilih beberapa bahan sekaligus untuk masuk ke menu yang sedang disusun.',
    '<div id="fpWrap"></div>');
  renderFoodPicker();
}

function renderFoodPicker(){
  const wrap = $('#fpWrap');
  if(!wrap) return;
  if(foodPick.step === 'custom') renderCustomFoodEditor(wrap);
  else if(foodPick.step === 2) renderFoodPortion(wrap);
  else renderFoodChoose(wrap);
}

/* Makanan yang sedang ada di piring (pilihan yang masih valid). */
function fpItems(){
  foodPick.items = (foodPick.items || []).filter(it => it && Engine.foodById(it.foodId));
  return foodPick.items;
}

function fpTotal(){
  return fpItems().reduce((t, it) => {
    const f = Engine.foodById(it.foodId);
    const n = Engine.foodNutrition(f, it.grams);
    t.kcal += n.kcal; t.protein += n.protein; t.carb += n.carb; t.fat += n.fat;
    return t;
  }, { kcal:0, protein:0, carb:0, fat:0 });
}

/* Piring berisi semua makanan terpilih. `fresh` = index yang baru masuk
   (animasi jatuh), `active` = index yang sedang diatur porsinya. */
function fpPlate(fresh, active){
  const arr = fpItems().map(it => ({ food: Engine.foodById(it.foodId), grams: it.grams }));
  return Plate.stageHTML(arr, { fresh: fresh == null ? -1 : fresh, active: active == null ? -1 : active });
}

function cleanFoodName(name){
  return String(name || '').replace(/\s*\((m|mt)\)\s*$/i, '').trim();
}

function foodStateLabel(name){
  if(/\s*\(mt\)\s*$/i.test(name || '')) return 'mentah';
  if(/\s*\(m\)\s*$/i.test(name || '')) return 'matang';
  return '';
}

function renderFoodChoose(wrap){
  $('#sheet').classList.remove('compact');
  wrap.oninput = null;
  wrap.onchange = null;
  const now = nowTime();
  const h = parseInt(now.slice(0, 2), 10);
  const slot = h < 11 ? 'Sarapan' : h < 15 ? 'Makan Siang' : h < 19 ? 'Makan Malam' : 'Camilan';
  wrap.innerHTML = `
    <div class="plate-hero fp-hero">
      <div id="fpPlate">${fpPlate(foodPick.fresh, -1)}</div>
      <div class="plate-hint" id="fpHint"></div>
    </div>
    ${foodPick.menuMode ? '' : `
    <div class="fp-when" id="fpWhen">
      <label class="fp-when-k" for="mealTime">${Ic('jam',16)} Waktu makan</label>
      <input class="input" id="mealTime" type="time" value="${now}" aria-label="Jam makan">
      <select class="select" id="mealSlot" aria-label="Slot makan">
        ${['Sarapan','Makan Siang','Makan Malam','Camilan','Minuman'].map(s =>
          `<option ${s === slot ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
    </div>`}
    <div class="fp-search">
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>
      <input id="foodSearch" type="search" placeholder="Cari makanan: nasi, ayam, tempe…" aria-label="Cari makanan" autocomplete="off" value="${esc(foodPick.q)}">
    </div>
    <div class="chips" id="foodCats"></div>
    <div id="foodList"></div>
    <div class="fp-foot" id="fpFoot" hidden>
      <div class="fp-tray" id="fpTray"></div>
      <div id="fpSubmit"></div>
    </div>
  `;
  renderFoodCats();
  renderFoodList();
  updateFoodPickTray();
  const s = $('#foodSearch');
  if(s) s.addEventListener('input', e => {
    foodPick.q = e.target.value;
    renderFoodCats();
    renderFoodList();
  });
}

/* Perbarui piring, keranjang pilihan, dan tombol tambah tanpa menggambar
   ulang kolom pencarian (supaya fokus & keyboard tidak hilang). */
function updateFoodPickTray(){
  const items = fpItems();
  const hero = $('#fpPlate');
  if(hero) hero.innerHTML = fpPlate(foodPick.fresh, -1);
  foodPick.fresh = -1;

  const total = fpTotal();
  const hint = $('#fpHint');
  if(hint) hint.textContent = items.length
    ? `${items.length} makanan di piring · ${num(total.kcal)} kkal`
    : 'Ketuk makanan di bawah — pilih satu atau beberapa sekaligus';

  const foot = $('#fpFoot');
  if(foot) foot.hidden = !items.length;

  const tray = $('#fpTray');
  if(tray){
    tray.innerHTML = items.map((it, i) => {
      const f = Engine.foodById(it.foodId);
      const n = Engine.foodNutrition(f, it.grams);
      const t = Plate.tone(f.c);
      return `<div class="fp-chip" data-fp-item="${i}" role="button" tabindex="0" style="--tint:${t.tint};--tink:${t.dot}" title="Atur porsi ${esc(cleanFoodName(f.n))}">
        <span class="fp-chip-ic" aria-hidden="true">${Ic(Plate.icon(f), 20)}</span>
        <span class="fp-chip-tx"><b>${esc(cleanFoodName(f.n))}</b><small>${num(it.grams)} g · ${num(n.kcal)} kkal</small></span>
        <button type="button" class="fp-chip-del" data-fp-remove="${i}" aria-label="Hapus ${esc(cleanFoodName(f.n))} dari piring">${Glyph('close', 12)}</button>
      </div>`;
    }).join('');
  }

  const sub = $('#fpSubmit');
  if(sub){
    sub.innerHTML = `<button type="button" class="btn block" data-fp-submit="1">${
      foodPick.menuMode
        ? `${Glyph('plus', 16)} Tambahkan ${items.length} bahan ke menu`
        : `${Glyph('check', 16)} Tambahkan ${items.length} makanan · ${num(total.kcal)} kkal`
    }</button>`;
  }

  $$('#foodList [data-food]').forEach(b => {
    const on = items.some(it => it.foodId === b.dataset.food);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function renderFoodCats(){
  const el = $('#foodCats');
  if(!el) return;
  const plain = !foodPick.q.trim();
  const customN = (Store.getCustomFoods ? Store.getCustomFoods() : []).length;
  el.innerHTML = window.FOOD_CATS.map(c =>
    `<button class="chip c-${c.id} ${plain && c.id === foodPick.cat ? 'on' : ''}" data-cat="${c.id}">${Ic(c.icon,18)} ${c.name}</button>`
  ).join('') +
  `<button class="chip chip-custom ${plain && foodPick.cat === 'custom' ? 'on' : ''}" data-cat="custom">${Ic('restoran',18)} Custom${customN ? ' · ' + customN : ''}</button>` +
  `<button type="button" class="chip fp-custom-new" data-custom-new="1">${Glyph('plus',15)} Buat makanan custom</button>`;
}

function renderFoodList(){
  const el = $('#foodList');
  if(!el) return;
  const q = (foodPick.q || '').trim().toLowerCase();
  const custom = Store.getCustomFoods ? Store.getCustomFoods() : [];
  let items;
  if(q){
    items = custom.concat(window.FOODS).filter(f =>
      cleanFoodName(f.n).toLowerCase().includes(q) || String(f.n).toLowerCase().includes(q));
    // makanan custom & yang namanya diawali kata kunci tampil lebih dulu
    items.sort((a, b) => {
      if(!!a.custom !== !!b.custom) return a.custom ? -1 : 1;
      const an = a.n.toLowerCase(), bn = b.n.toLowerCase();
      return (an.indexOf(q) - bn.indexOf(q)) || (an.length - bn.length);
    });
  } else if(foodPick.cat === 'custom'){
    items = custom;
  } else {
    items = window.FOODS.filter(f => f.c === foodPick.cat);
  }

  if(!items.length){
    el.innerHTML = (foodPick.cat === 'custom' && !q) ? `<div class="empty fp-empty">
      <div class="empty-emoji">${Ic('restoran',40)}</div>
      <div class="empty-t">Belum ada makanan custom</div>
      <div class="empty-s">Buat resep sendiri seperti seblak, nasi campur, atau menu andalanmu. Isi bahannya, gizinya dihitung otomatis.</div>
      <button type="button" class="btn sm" data-custom-new="1" style="margin-top:14px">${Glyph('plus',16)} Buat makanan custom</button>
    </div>` : `<div class="empty">
      <div class="empty-emoji">${Ic('cari',40)}</div>
      <div class="empty-t">Tidak ditemukan</div>
      <div class="empty-s">Coba kata lain, misal "tahu", "ayam", atau "nasi".</div>
    </div>`;
    return;
  }

  el.innerHTML = `
    <div class="food-grid">
      ${items.map(f => {
        const t = Plate.tone(f.c);
        const on = foodPick.items.some(it => it.foodId === f.id);
        return `<button type="button" class="food-tile ${on ? 'on' : ''}" data-food="${f.id}" aria-pressed="${on}" style="--tint:${t.tint};--tink:${t.dot}">
          <span class="ft-emoji" aria-hidden="true">${Ic(Plate.icon(f),26)}</span>
          <span class="ft-body">
            <span class="ft-name">${esc(cleanFoodName(f.n))}${f.custom ? '<span class="ft-custom">Custom</span>' : ''}</span>
            <span class="ft-kcal">${num(f.k)} kkal · 100 g${f.custom && f.ingredients && f.ingredients.length ? ` · ${f.ingredients.length} bahan` : ''}</span>
          </span>
          <span class="ft-check" aria-hidden="true">${Glyph('check', 12)}</span>
        </button>`;
      }).join('')}
    </div>`;
}

/* Langkah 2: piring + gram + hitungan gizi untuk makanan yang aktif. */
function renderFoodPortion(wrap){
  const items = fpItems();
  const act = Math.max(0, Math.min(items.length - 1, foodPick.active || 0));
  foodPick.active = act;
  const it = items[act];
  const f = it && Engine.foodById(it.foodId);
  if(!f){ foodPick.step = 1; return renderFoodChoose(wrap); }
  $('#sheet').classList.add('compact');
  wrap.oninput = null;
  wrap.onchange = null;

  const g0 = Math.max(1, Math.round(it.grams || f.g || 100));
  const state = foodStateLabel(f.n);
  const unit = f.u ? `1 ${esc(f.u)} ≈ ${num(f.g)} g` : 'per 100 g';
  const quick = [f.g, 100, 150, 200, 250, 300]
    .filter((v, i, a) => v && a.indexOf(v) === i)
    .slice(0, 4);
  const total = fpTotal();
  const multi = items.length > 1;

  const switchRow = multi ? `
    <div class="fp-switch" role="tablist" aria-label="Makanan di piring">
      ${items.map((x, i) => {
        const ff = Engine.foodById(x.foodId);
        const tt = Plate.tone(ff.c);
        return `<button type="button" class="fp-sw ${i === act ? 'on' : ''}" data-fp-item="${i}" role="tab" aria-selected="${i === act}" style="--tint:${tt.tint};--tink:${tt.dot}">
          <span class="fp-sw-ic" aria-hidden="true">${Ic(Plate.icon(ff),18)}</span>
          <span class="fp-sw-tx"><b>${esc(cleanFoodName(ff.n))}</b><small>${num(x.grams)} g</small></span>
        </button>`;
      }).join('')}
    </div>` : '';

  const recipe = f.custom && f.ingredients && f.ingredients.length ? `
    <details class="cf-recipe">
      <summary>Lihat komposisi bahan · ${f.ingredients.length} bahan</summary>
      <div class="cf-recipe-list">
        ${f.ingredients.map(x => {
          const xk = (x.k || 0) * (x.grams || 0) / 100;
          return `<div class="cf-recipe-row"><span>${esc(x.name)}</span><small>${num(x.grams)} g · ${num(xk)} kkal</small></div>`;
        }).join('')}
      </div>
      <div class="cf-recipe-total">Total resep ${num(f.g)} g · <b>${num(f.ingredients.reduce((s, x) => s + (x.k || 0) * (x.grams || 0) / 100, 0))} kkal</b></div>
    </details>` : '';

  wrap.innerHTML = `
    <div class="portion-head">
      <button type="button" class="fp-back" data-fp-back="1" aria-label="Kembali ke pilihan makanan">${Glyph('chevron',18)}</button>
      <div class="portion-head-txt">
        <div class="portion-name">${esc(cleanFoodName(f.n))}${state ? `<span class="portion-state">${state}</span>` : ''}${f.custom ? '<span class="portion-state custom">Custom</span>' : ''}</div>
        <div class="portion-sub">${num(f.k)} kkal / 100 g · ${unit}</div>
      </div>
    </div>

    <div class="plate-hero">
      ${Plate.stageHTML(items.map(x => ({ food: Engine.foodById(x.foodId), grams: x.grams })), { active: act, fresh: act })}
    </div>

    ${switchRow}

    <div class="field">
      <label class="field-label" for="grams">Berat porsi${multi ? ' ' + esc(cleanFoodName(f.n)) : ''} (gram)</label>
      <div class="stepper">
        <button type="button" data-step="-1" aria-label="Kurangi">−</button>
        <input id="grams" type="number" inputmode="decimal" min="1" value="${g0}">
        <button type="button" data-step="1" aria-label="Tambah">+</button>
      </div>
      <div class="quick-grams">
        ${quick.map(v => `<button type="button" class="chip qg ${Math.round(v) === g0 ? 'on' : ''}" data-grams="${Math.round(v)}">${Math.round(v)} g</button>`).join('')}
      </div>
    </div>

    <div class="macro-minis" id="portionPreview"></div>
    ${multi ? `<div class="fp-total" id="fpTotal">Total piring: <b>${num(total.kcal)} kkal</b> <span>· ${items.length} makanan</span></div>` : ''}
    ${recipe}
    <div class="field-hint">Rumus: nilai gizi per 100 g × berat ÷ 100 — dihitung otomatis.</div>

    <div class="btn-row">
      <button type="button" class="btn ghost" data-fp-remove="${act}">Hapus dari piring</button>
      <button type="button" class="btn" data-fp-save="1">Simpan porsi</button>
    </div>
  `;

  const gi = $('#grams');
  const update = () => {
    const g = Math.max(1, Math.round(+gi.value || 1));
    it.grams = g;
    foodPick.items[act].grams = g;
    const n = Engine.foodNutrition(f, g);
    $('#portionPreview').innerHTML =
      macroMini('Kalori', num(n.kcal), 'kkal', 'kcal') +
      macroMini('Protein', num(n.protein, 1), 'g', 'protein') +
      macroMini('Karbo', num(n.carb, 1), 'g', 'carbs') +
      macroMini('Lemak', num(n.fat, 1), 'g', 'fat');
    Plate.setPortion($('#fpWrap .plate-stage'), g);
    $$('[data-grams]', $('#fpWrap')).forEach(b => b.classList.toggle('on', +b.dataset.grams === g));
    const sw = $('#fpWrap .fp-switch [data-fp-item="' + act + '"] small');
    if(sw) sw.textContent = num(g) + ' g';
    const tot = $('#fpTotal');
    if(tot) tot.innerHTML = `Total piring: <b>${num(fpTotal().kcal)} kkal</b> <span>· ${items.length} makanan</span>`;
  };
  update();
  gi.addEventListener('input', update);
  linkFieldLabels(wrap);
}

/* Langkah custom: form resep makanan buatan sendiri (nama + bahan + gram).
   Gizi dihitung dari bahan lalu dikonversi ke per 100 g. */
let cfDraft = null;

function newIngredientRow(){
  const f = (window.FOODS || [])[0];
  return { foodId: f ? f.id : '__manual', name:'', grams:50, k:0, p:0, ch:0, f:0 };
}

function cfIngInfo(it){
  if(it.foodId && it.foodId !== '__manual'){
    const f = Engine.foodById(it.foodId);
    if(f) return { name: cleanFoodName(f.n), k: +f.k || 0, p: +f.p || 0, ch: +f.ch || 0, f: +f.f || 0 };
  }
  return { name: String(it.name || '').trim(), k: +it.k || 0, p: +it.p || 0, ch: +it.ch || 0, f: +it.f || 0 };
}

function cfTotals(){
  let g = 0, k = 0, p = 0, ch = 0, f = 0;
  (cfDraft ? cfDraft.ingredients : []).forEach(it => {
    const info = cfIngInfo(it);
    const w = Math.max(0, +it.grams || 0);
    const x = w / 100;
    g += w; k += info.k * x; p += info.p * x; ch += info.ch * x; f += info.f * x;
  });
  const per = g > 0 ? 100 / g : 0;
  return { g, k, p, ch, f, k100: k * per, p100: p * per, ch100: ch * per, f100: f * per };
}

function cfSummaryHTML(){
  const T = cfTotals();
  return `<div class="cf-sum-main">
      <div><div class="cf-sum-k">Total resep</div><div class="cf-sum-v">${num(T.g)} g · ${num(T.k)} kkal</div></div>
      <div class="cf-sum-per"><b>${num(T.k100)} kkal</b><span>per 100 g</span></div>
    </div>
    <div class="cf-sum-macros">
      <span class="p">Protein ${num(T.p, 1)} g</span>
      <span class="c">Karbo ${num(T.ch, 1)} g</span>
      <span class="f">Lemak ${num(T.f, 1)} g</span>
    </div>`;
}

function cfFoodOptions(sel){
  const groups = window.FOOD_CATS.map(c => {
    const fs = window.FOODS.filter(f => f.c === c.id);
    if(!fs.length) return '';
    return `<optgroup label="${esc(c.name)}">${fs.map(f =>
      `<option value="${f.id}" ${f.id === sel ? 'selected' : ''}>${esc(cleanFoodName(f.n))}</option>`).join('')}</optgroup>`;
  }).join('');
  return groups + `<option value="__manual" ${sel === '__manual' ? 'selected' : ''}>Lainnya — isi gizi manual</option>`;
}

/* Baca isian form custom ke cfDraft (tanpa menggambar ulang). */
function cfCollect(){
  if(!cfDraft) return;
  const nm = $('#cfName'); if(nm) cfDraft.n = nm.value;
  const ct = $('#cfCat'); if(ct) cfDraft.c = ct.value;
  $$('#cfIngs [data-cf-ing]').forEach(row => {
    const i = +row.dataset.cfIng;
    const it = cfDraft.ingredients[i];
    if(!it) return;
    const sel = row.querySelector('[data-cf-field="food"]');
    const gr = row.querySelector('[data-cf-field="grams"]');
    if(sel) it.foodId = sel.value;
    if(gr) it.grams = +gr.value || 0;
    if(it.foodId === '__manual'){
      const get = k => row.querySelector('[data-cf-field="' + k + '"]');
      const mn = get('mname'), mk = get('mk'), mp = get('mp'), mc = get('mch'), mf = get('mf');
      if(mn) it.name = mn.value;
      if(mk) it.k = +mk.value || 0;
      if(mp) it.p = +mp.value || 0;
      if(mc) it.ch = +mc.value || 0;
      if(mf) it.f = +mf.value || 0;
    }
  });
}

function cfRefreshNumbers(wrap){
  if(!cfDraft) return;
  cfDraft.ingredients.forEach((it, i) => {
    const info = cfIngInfo(it);
    const g = Math.max(0, +it.grams || 0);
    const kEl = wrap.querySelector('[data-cf-kcal="' + i + '"]');
    if(kEl) kEl.textContent = num(info.k * g / 100) + ' kkal';
    const iEl = wrap.querySelector('[data-cf-info="' + i + '"]');
    if(iEl) iEl.textContent = (it.foodId === '__manual' && !info.name)
      ? 'Isi nama & gizi per 100 g'
      : `${info.name || '—'} · ${num(info.k)} kkal/100 g`;
  });
  const sum = $('#cfSum', wrap);
  if(sum) sum.innerHTML = cfSummaryHTML();
}

function openCustomEditor(id){
  const ex = id ? Store.getCustomFood(id) : null;
  cfDraft = ex ? {
    id: ex.id, n: ex.n, c: ex.c,
    ingredients: (ex.ingredients || []).map(it => {
      const copy = Object.assign({}, it);
      if(!copy.foodId){
        const k = cleanFoodName(it.name).toLowerCase();
        const mf = (window.FOODS || []).find(f => cleanFoodName(f.n).toLowerCase() === k);
        copy.foodId = mf ? mf.id : '__manual';
      }
      return copy;
    }),
  } : { id:null, n:'', c:'jadi', ingredients: [ newIngredientRow() ] };
  if(!cfDraft.ingredients.length) cfDraft.ingredients.push(newIngredientRow());
  foodPick.step = 'custom';
  renderFoodPicker();
  const sh = $('#sheet .sheet'); if(sh) sh.scrollTop = 0;
  const nm = $('#cfName'); if(nm) nm.focus({ preventScroll: true });
}

function renderCustomFoodEditor(wrap, keepScroll){
  $('#sheet').classList.remove('compact');
  const d = cfDraft;
  if(!d){ foodPick.step = 1; return renderFoodChoose(wrap); }
  const isNew = !d.id;
  const st = keepScroll ? (($('#sheet .sheet') || {}).scrollTop || 0) : 0;

  const rows = d.ingredients.map((it, i) => {
    const info = cfIngInfo(it);
    const g = Math.max(0, +it.grams || 0);
    const manual = it.foodId === '__manual';
    const infoTxt = (manual && !info.name) ? 'Isi nama & gizi per 100 g'
      : `${info.name || '—'} · ${num(info.k)} kkal/100 g`;
    return `<div class="cf-ing ${manual ? 'manual' : ''}" data-cf-ing="${i}">
      <div class="cf-ing-top">
        <span class="cf-ing-no">${i + 1}</span>
        <select class="select cf-ing-food" data-cf-field="food" aria-label="Bahan ${i + 1}">${cfFoodOptions(it.foodId)}</select>
        <div class="cf-ing-g">
          <input type="number" inputmode="decimal" min="0" step="1" value="${g}" data-cf-field="grams" aria-label="Gram bahan ${i + 1}" placeholder="0">
          <span>g</span>
        </div>
        <button type="button" class="mn-del" data-cf-ing-del="${i}" aria-label="Hapus bahan ${i + 1}" ${d.ingredients.length <= 1 ? 'disabled' : ''}>${Glyph('close', 13)}</button>
      </div>
      ${manual ? `<div class="cf-manual">
        <input class="input" type="text" maxlength="40" placeholder="Nama bahan (mis. bumbu seblak)" value="${esc(it.name || '')}" data-cf-field="mname" aria-label="Nama bahan ${i + 1}" autocomplete="off">
        <div class="cf-manual-grid">
          <label><span>kkal/100g</span><input class="input" type="number" inputmode="decimal" min="0" value="${+it.k || 0}" data-cf-field="mk" aria-label="Kalori per 100 gram"></label>
          <label><span>Protein</span><input class="input" type="number" inputmode="decimal" min="0" value="${+it.p || 0}" data-cf-field="mp" aria-label="Protein per 100 gram"></label>
          <label><span>Karbo</span><input class="input" type="number" inputmode="decimal" min="0" value="${+it.ch || 0}" data-cf-field="mch" aria-label="Karbo per 100 gram"></label>
          <label><span>Lemak</span><input class="input" type="number" inputmode="decimal" min="0" value="${+it.f || 0}" data-cf-field="mf" aria-label="Lemak per 100 gram"></label>
        </div>
      </div>` : ''}
      <div class="cf-ing-foot"><span data-cf-info="${i}">${esc(infoTxt)}</span><b data-cf-kcal="${i}">${num(info.k * g / 100)} kkal</b></div>
    </div>`;
  }).join('');

  wrap.innerHTML = `
    <div class="portion-head">
      <button type="button" class="fp-back" data-fp-back="1" aria-label="Kembali ke pilihan makanan">${Glyph('chevron',18)}</button>
      <div class="portion-head-txt">
        <div class="portion-name">${isNew ? 'Makanan custom baru' : 'Ubah makanan custom'}</div>
        <div class="portion-sub">Isi bahannya — kalori &amp; gizi dihitung otomatis dari bahan.</div>
      </div>
    </div>

    <div class="field">
      <label class="field-label" for="cfName">Nama makanan</label>
      <input class="input" id="cfName" type="text" maxlength="50" placeholder="mis. Seblak Bandung" value="${esc(d.n)}" autocomplete="off">
    </div>
    <div class="field">
      <label class="field-label" for="cfCat">Kategori</label>
      <select class="select" id="cfCat">
        ${window.FOOD_CATS.map(c => `<option value="${c.id}" ${c.id === d.c ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
      </select>
    </div>

    <div class="section-label">Bahan-bahan · ${d.ingredients.length}</div>
    <div class="cf-ings" id="cfIngs">${rows}</div>
    <button type="button" class="btn block ghost sm" data-cf-new-ing="1" style="margin-top:10px">${Glyph('plus',16)} Tambah bahan</button>

    <div class="cf-sum" id="cfSum">${cfSummaryHTML()}</div>
    <div class="field-hint">Gizi per 100 g dihitung dari total bahan dibagi berat total. Bahan yang tidak ada di daftar bisa diisi gizi manual (per 100 g).</div>

    <div class="btn-row" style="margin-top:12px">
      <button type="button" class="btn ghost" data-fp-back="1">Batal</button>
      <button type="button" class="btn" data-cf-save="1">${isNew ? 'Simpan makanan' : 'Simpan perubahan'}</button>
    </div>
    ${isNew ? '' : `<button type="button" class="btn block danger sm" style="margin-top:9px" data-cf-del="${d.id}">Hapus makanan custom</button>`}
  `;

  wrap.oninput = e => {
    const fld = e.target && e.target.dataset ? e.target.dataset.cfField : '';
    if(!fld || fld === 'food') return;
    if(fld === 'mname'){ const n = $('#cfName'); if(n) n.classList.remove('invalid'); }
    cfCollect();
    cfRefreshNumbers(wrap);
  };
  wrap.onchange = e => {
    const fld = e.target && e.target.dataset ? e.target.dataset.cfField : '';
    if(fld === 'food'){
      cfCollect();
      renderCustomFoodEditor(wrap, true);
    }
  };
  linkFieldLabels(wrap);
  const sh = $('#sheet .sheet');
  if(sh) sh.scrollTop = st;
}

function saveCustomFood(){
  cfCollect();
  const d = cfDraft;
  if(!d) return;
  const name = String(d.n || '').trim();
  if(!name){
    const el = $('#cfName');
    if(el){ el.classList.add('invalid'); el.focus(); }
    toast('Nama makanan belum diisi');
    return;
  }
  const ings = [];
  for(const it of d.ingredients){
    const info = cfIngInfo(it);
    const grams = Math.max(0, +it.grams || 0);
    if(!(grams > 0)) continue;
    if(it.foodId === '__manual' && !info.name){ toast('Nama bahan manual belum diisi'); return; }
    ings.push({ name: info.name, grams, k: info.k, p: info.p, ch: info.ch, f: info.f });
  }
  if(!ings.length){ toast('Tambahkan minimal satu bahan dengan berat lebih dari 0 g'); return; }

  const payload = { n: name, c: d.c, ingredients: ings };
  let saved;
  if(d.id){
    saved = Store.updateCustomFood(d.id, payload);
    if(!saved){ toast('Gagal menyimpan makanan custom'); return; }
    toast('Makanan custom diperbarui · ' + num(saved.k) + ' kkal/100 g');
  } else {
    saved = Store.addCustomFood(payload);
    if(!saved){ toast('Gagal menyimpan makanan custom'); return; }
    /* Makanan baru langsung ditaruh di piring. */
    if(!foodPick.items.some(x => x.foodId === saved.id)){
      foodPick.items.push({ foodId: saved.id, grams: Math.max(1, Math.round(saved.g || 100)) });
      foodPick.fresh = foodPick.items.length - 1;
    }
    toast(saved.n + ' disimpan · ' + num(saved.k) + ' kkal/100 g');
  }
  cfDraft = null;
  foodPick.step = 1;
  foodPick.q = '';
  foodPick.cat = 'custom';
  renderFoodPicker();
  const sh = $('#sheet .sheet'); if(sh) sh.scrollTop = 0;
}

function deleteCustomFood(id){
  if(!confirm('Hapus makanan custom ini? Pilihan di piring ikut dihapus.')) return;
  Store.deleteCustomFood(id);
  foodPick.items = foodPick.items.filter(x => x.foodId !== id);
  cfDraft = null;
  foodPick.active = 0;
  foodPick.fresh = -1;
  foodPick.step = 1;
  foodPick.q = '';
  foodPick.cat = 'custom';
  renderFoodPicker();
  const sh = $('#sheet .sheet'); if(sh) sh.scrollTop = 0;
  toast('Makanan custom dihapus');
}

function macroMini(label, v, unit, cls){
  return `<div class="macro-mini ${cls}">
    <div class="mm-k">${label}</div>
    <div class="mm-v">${v}<small>${unit}</small></div>
  </div>`;
}

/* Bar tipis protein/karbo/lemak untuk kartu ringkasan di Makan. */
function miniBar(label, val, target, color){
  const f = target > 0 ? clamp(val / target, 0, 1) : 0;
  return `<div class="mini-bar">
    <span class="mb-k">${label}</span>
    <span class="mb-track"><i style="width:${(f*100).toFixed(1)}%;background:${color}"></i></span>
    <span class="mb-v">${num(val)}/${num(target)}g</span>
  </div>`;
}

/* Ketuk makanan → masuk ke piring (boleh beberapa). Ketuk lagi makanan yang
   sudah di piring → buka pengaturan gramnya. */
function toggleFood(foodId){
  const f = Engine.foodById(foodId);
  if(!f) return;
  const i = foodPick.items.findIndex(x => x.foodId === foodId);
  if(i >= 0){ openFoodPortion(i); return; }
  if(foodPick.items.length >= 12){ toast('Maksimal 12 makanan dalam satu piring'); return; }
  foodPick.items.push({ foodId: f.id, grams: Math.max(1, Math.round(f.g || 100)) });
  foodPick.fresh = foodPick.items.length - 1;
  updateFoodPickTray();
}

function openFoodPortion(i){
  if(!foodPick.items[i]) return;
  foodPick.active = i;
  foodPick.step = 2;
  renderFoodPicker();
  const sh = $('#sheet .sheet');
  if(sh) sh.scrollTop = 0;
}

function removePickItem(i){
  if(!foodPick.items[i]) return;
  foodPick.items.splice(i, 1);
  foodPick.active = Math.max(0, Math.min(foodPick.active || 0, foodPick.items.length - 1));
  foodPick.fresh = -1;
  if(foodPick.step === 2){
    foodPick.step = 1;
    renderFoodPicker();
    const sh = $('#sheet .sheet'); if(sh) sh.scrollTop = 0;
  } else {
    updateFoodPickTray();
  }
}


/* ---------- Menu tersimpan (favorit) ---------- */

let menuDraft = null;

function menuTotals(items){
  const t = { kcal:0, protein:0, carb:0, fat:0 };
  (items || []).forEach(it => {
    const f = Engine.foodById(it.foodId);
    if(!f) return;
    const n = Engine.foodNutrition(f, it.grams);
    t.kcal += n.kcal; t.protein += n.protein; t.carb += n.carb; t.fat += n.fat;
  });
  return t;
}

function menuDraftFromStore(id){
  const m = Store.getMenus().find(x => x.id === id);
  if(!m) return { id:null, name:'', slot:'Sarapan', items:[] };
  return { id: m.id, name: m.name, slot: m.slot, items: m.items.map(x => ({ foodId:x.foodId, grams:x.grams })) };
}

/* Simpan isian nama/jam yang sedang diketik sebelum sheet digambar ulang. */
function menuDraftSync(){
  if(!menuDraft) return;
  const n = $('#menuName');
  if(n) menuDraft.name = n.value;
  const s = $('#menuSlot');
  if(s) menuDraft.slot = s.value;
}

function openMenuEditor(id){
  menuDraft = id ? menuDraftFromStore(id) : { id:null, name:'', slot:'Sarapan', items:[] };
  renderMenuSheet();
}

function renderMenuSheet(){
  const d = menuDraft;
  const t = menuTotals(d.items);
  const isNew = !d.id;

  const rows = d.items.map((it, i) => {
    const f = Engine.foodById(it.foodId);
    if(!f) return '';
    const n = Engine.foodNutrition(f, it.grams);
    return `<div class="mn-row">
      <span class="mn-ic">${Ic(Plate.icon(f),24)}</span>
      <span class="mn-main">
        <span class="mn-n">${esc(cleanFoodName(f.n))}</span>
        <span class="mn-s">${num(it.grams)} g · ${num(n.kcal)} kkal</span>
      </span>
      <button class="mn-del" data-menu-del-item="${i}" aria-label="Hapus ${esc(cleanFoodName(f.n))}">${Glyph('close',13)}</button>
    </div>`;
  }).join('');

  openSheet(isNew ? 'Menu baru' : 'Ubah menu',
    'Kumpulkan bahan dan gramnya sekali. Setelah tersimpan, menu bisa dicatat dengan satu ketukan.', `
    <div class="field">
      <label class="field-label" for="menuName">Nama menu</label>
      <input class="input" id="menuName" type="text" maxlength="48" value="${esc(d.name)}" placeholder="mis. Sarapan biasa">
    </div>
    <div class="field">
      <label class="field-label" for="menuSlot">Waktu makan</label>
      <select class="select" id="menuSlot">
        ${Store.MENU_SLOTS.map(s => `<option ${s === d.slot ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
    </div>

    <div class="section-label" style="margin-top:4px">Bahan${d.items.length ? ` · ${d.items.length}` : ''}</div>
    ${d.items.length ? `<div class="mn-list">${rows}</div>` : `<div class="empty" style="padding:16px">
      <div class="empty-t">Belum ada bahan</div>
      <div class="empty-s">Tambahkan bahan satu per satu, gramnya bisa diatur.</div>
    </div>`}

    ${d.items.length ? `<div class="mn-total">
      <span>Total</span>
      <b>${num(t.kcal)} kkal</b>
      <span class="mn-total-m">P ${num(t.protein,1)} · K ${num(t.carb,1)} · L ${num(t.fat,1)}</span>
    </div>` : ''}

    <button class="btn block ghost sm" style="margin-top:12px" data-act="menu-add-item">${Glyph('plus',16)} Tambah bahan</button>

    <div class="btn-row" style="margin-top:12px">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-menu-save="1" ${d.items.length ? '' : 'disabled'}>${isNew ? 'Simpan menu' : 'Simpan perubahan'}</button>
    </div>
    ${isNew ? '' : `
      <button class="btn block soft sm" style="margin-top:9px" data-menu-log="${d.id}">${Ic('piring',17)} Catat menu ini sekarang</button>
      <button class="btn block danger sm" style="margin-top:9px" data-menu-del="${d.id}">Hapus menu</button>`}
  `);
}

function saveMenuSheet(){
  menuDraftSync();
  if(!menuDraft || !menuDraft.items.length){ toast('Tambahkan minimal satu bahan'); return; }
  const name = String(menuDraft.name || '').trim();
  if(!name){ toast('Nama menu belum diisi'); return; }
  if(menuDraft.id){
    const r = Store.updateMenu(menuDraft.id, { name, slot: menuDraft.slot, items: menuDraft.items });
    if(!r){ toast('Menu tidak ditemukan'); return; }
    toast('Menu diperbarui');
  } else {
    Store.addMenu({ name, slot: menuDraft.slot, items: menuDraft.items });
    toast('Menu tersimpan');
  }
  menuDraft = null;
  closeSheet();
  render();
}

/* Catat seluruh isi menu ke hari yang sedang dibuka di tab Makan. */
function logMenu(id){
  const m = Store.getMenus().find(x => x.id === id);
  if(!m) return;
  const time = nowTime();
  let kcal = 0;
  const missing = [];
  Store.updateDay(mealDate, d => {
    m.items.forEach(it => {
      const f = Engine.foodById(it.foodId);
      if(!f){ missing.push(it.foodId); return; }
      const n = Engine.foodNutrition(f, it.grams);
      kcal += n.kcal;
      d.meals.push({
        id: 'm' + Date.now() + Math.random().toString(36).slice(2,6),
        foodId: f.id, name: f.n, grams: it.grams, time, slot: m.slot,
        kcal: n.kcal, protein: n.protein, carb: n.carb, fat: n.fat, fiber: n.fiber,
      });
    });
  });
  Store.touchMenu(m.id);
  closeSheet();
  render();
  toast(`${m.name} dicatat · ${num(kcal)} kkal${missing.length ? ' · ' + missing.length + ' bahan dilewati' : ''}`);
}

/* ---------- Sheet: olahraga ---------- */

function openActivity(){
  openSheet('Catat olahraga', 'Kalori terbakar dihitung dengan MET × berat × durasi.', `
    <div class="field">
      <label class="field-label">Jenis aktivitas</label>
      <div class="select-icon">
        <span class="select-icon-ic" id="actIcon">${Ic(window.ACTIVITIES[0].icon,24)}</span>
        <select class="select" id="actId">
          ${window.ACTIVITIES.map(a => `<option value="${a.id}">${esc(a.n)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="field">
      <label class="field-label">Durasi (menit)</label>
      <div class="stepper">
        <button type="button" data-astep="-5">−</button>
        <input id="actMin" type="number" inputmode="numeric" value="30">
        <button type="button" data-astep="5">+</button>
      </div>
    </div>
    <div class="card card-tight" id="actPreview" style="margin-bottom:14px"></div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-add-act="1">Simpan</button>
    </div>
  `);
  const sel = $('#actId');
  const min = $('#actMin');
  const update = () => {
    const a = window.ACTIVITIES.find(x => x.id === sel.value);
    const p = P();
    const kcal = Engine.burnKcal(a.met, p.weight, Math.max(1, +min.value || 0));
    $('#actIcon').innerHTML = Ic(a.icon, 24);
    $('#actPreview').innerHTML = `<div class="kv"><span class="kv-k">Perkiraan terbakar</span><span class="kv-v" style="color:var(--amber)">${num(kcal)} kkal</span></div>`;
  };
  update();
  sel.addEventListener('change', update);
  min.addEventListener('input', update);
  $$('[data-astep]', $('#sheetBody')).forEach(b => b.addEventListener('click', () => {
    min.value = Math.max(1, (+min.value || 0) + (+b.dataset.astep)); update();
  }));
}

/* ---------- Sheet: timbang ---------- */

function openWeight(){
  const p = P();
  const idle = '<span class="ob-bmi-idle-t">Isi berat badan — BMI dan kategorinya akan muncul di sini.</span>';
  openSheet('Catat berat badan', 'Timbang di waktu yang sama tiap hari (pagi setelah toilet) untuk data yang konsisten.', `
    <div class="field">
      <label class="field-label">Berat (kg)</label>
      <div class="input-suffix">
        <input class="input" id="weightInput" type="number" inputmode="decimal" step="0.1" value="${p.weight}">
        <span>kg</span>
      </div>
      <div class="field-hint">Hari ini: ${fmtLong(Store.todayKey())}</div>
    </div>
    <div class="ob-bmi idle" id="weightBmi" aria-live="polite">${idle}</div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-save-weight="1">Simpan</button>
    </div>
  `);
  const inp = $('#weightInput');
  const box = $('#weightBmi');
  const update = () => {
    if(!inp || !box) return;
    const raw = String(inp.value || '').trim();
    const w = parseNumInput(raw);
    const h = +p.height;
    if(raw === '' || !isFinite(w) || w < 25 || w > 250 || !isFinite(h) || h <= 0){
      box.className = 'ob-bmi idle';
      box.innerHTML = idle;
      return;
    }
    const bmiV = Engine.bmi(w, h), cls = Engine.bmiClass(bmiV);
    const obese = cls.id === 'obes1' || cls.id === 'obes2';
    box.className = 'ob-bmi ok' + (obese ? ' is-obese' : '');
    box.innerHTML = `
      <div class="ob-bmi-val"><b>${num(bmiV,1)}</b><span>BMI</span></div>
      <div class="ob-bmi-info">
        <b>${esc(cls.label)}</b>
        <span>Tinggi ${num(h,0)} cm · berat ${num(w,1)} kg.${obese ? ' Termasuk obesitas — sebaiknya konsultasi ke tenaga kesehatan.' : ''}</span>
      </div>`;
  };
  if(inp){
    update();
    inp.addEventListener('input', update);
    inp.addEventListener('change', update);
  }
}

/* ======================================================================
   HALAMAN: DIET
   Satu menu untuk semua hal diet: ringkasan berat & defisit, timer dan
   jendela puasa, tren berat, proyeksi, laporan, serta riwayat.
   ====================================================================== */

function viewDiet(){
  const p = P();
  const key = Store.todayKey();
  const day = Store.getDayOrCreate(key);
  const plan = Engine.planById(p.planId);
  const fast = plan.fasting;
  const st = Store.fastStats();
  const active = Store.activeFast();
  const now = nowTime();

  const { ct } = targetInfo(p);
  const bmiV = Engine.bmi(p.weight, p.height);
  const bmiC = Engine.bmiClass(bmiV);

  const weights = Store.allWeights();
  const recent = weights.filter(w => (Date.now() - Store.parseKey(w.key).getTime()) <= 35*86400000);
  const startW = p.startWeight || (weights[0] ? weights[0].weight : p.weight);
  const delta = p.weight - startW;

  const deficit = ct.type === '52' ? ct.deficitAvg : ct.deficit;
  const proj = Engine.projection(p, deficit);

  const last7 = Store.lastNDays(7).map(k => Store.getDay(k) || { meals:[], activities:[] });
  const rep7 = Engine.weeklyReport(last7, p);

  const last30 = Store.lastNDays(30).map(k => Store.getDay(k) || { meals:[], activities:[] });
  const rep30 = Engine.weeklyReport(last30, p);

  /* kumulatif 30 hari + sepanjang waktu */
  const cum30 = Engine.cumulative(last30, p);
  const allDays = Object.keys(Store.state.days).sort().map(k => Store.getDay(k));
  const cumAll = Engine.cumulative(allDays, p);

  const times = day.meals.map(m => m.time).filter(Boolean);
  const detected = Engine.detectPattern(times, fast);

  const secs = [
    { id:'ringkasan', label:'Ringkas', icon:'profil', html: `
      ${mascotCard(p, 'diet')}

      <div class="stats">
        <div class="stat">
          <div class="stat-k">Berat sekarang</div>
          <div class="stat-v">${num(p.weight,1)} <small>kg</small></div>
          <div class="stat-d">${delta === 0 ? 'stabil' : (delta < 0 ? Glyph('down',12) : Glyph('up',12)) + ' ' + num(Math.abs(delta),1) + ' kg'} dari awal</div>
        </div>
        <div class="stat">
          <div class="stat-k">BMI</div>
          <div class="stat-v">${num(bmiV,1)}</div>
          <div class="stat-d"><span class="badge ${bmiC.tone}">${bmiC.label}</span></div>
        </div>
        <div class="stat">
          <div class="stat-k">Sisa ke target</div>
          <div class="stat-v">${num(Math.max(0, p.weight - p.targetWeight),1)} <small>kg</small></div>
          <div class="stat-d">Target ${num(p.targetWeight,1)} kg</div>
        </div>
        <div class="stat">
          <div class="stat-k">Defisit 7 hari</div>
          <div class="stat-v">${rep7 ? num(rep7.avgDeficit) : '—'} <small>kkal</small></div>
          <div class="stat-d">${rep7 ? 'rata-rata harian' : 'belum cukup data'}</div>
        </div>
      </div>

      <div class="card sum-card">
        <div class="sum-k">Total kalori dihemat</div>
        <div class="sum-v">${num(cumAll.totalDeficit)} <span>kkal</span></div>
        <div class="sum-sub">
          dari ${cumAll.recorded} hari tercatat · setara ±${num(Math.abs(cumAll.fatKg),2)} kg lemak
        </div>
        <div class="sum-row">
          <span>Rata-rata <b>${num(cumAll.avgDeficit)}</b> kkal/hari</span>
          <span>30 hari: <b>${num(cum30.totalDeficit)}</b> kkal</span>
        </div>
        <div class="note info" style="margin-top:14px;font-size:12px">
          ${cumAll.totalDeficit >= 0
            ? 'Angka ini kumulatif selisih kalori masuk vs kebutuhan. Bukan berat turun — air & otot juga memengaruhi timbangan.'
            : 'Kamu sedang surplus kalori (di atas kebutuhan), sesuai mode menaikkan berat.'}
        </div>
      </div>` },
    { id:'puasa', label:'Puasa', icon:'puasa', html: `
      ${fastTimerCard(p, fast, st, active)}

      ${fastWindowCard(fast, now, plan, day)}

      ${fastStatsCard(st)}

      <div class="card">
        <div class="card-title" style="margin-bottom:6px">Deteksi pola hari ini</div>
        <div class="card-sub" style="margin-bottom:10px">Dihitung dari jam makan yang kamu catat.</div>
        ${detected ? `
          <div class="kv"><span class="kv-k">Makan pertama</span><span class="kv-v">${detected.first}</span></div>
          <div class="kv"><span class="kv-k">Makan terakhir</span><span class="kv-v">${detected.last}</span></div>
          <div class="kv"><span class="kv-k">Jendela makan</span><span class="kv-v">${num(detected.eatingH,1)} jam</span></div>
          <div class="kv"><span class="kv-k">Durasi puasa</span><span class="kv-v">${num(detected.fastH,1)} jam</span></div>
          <div class="kv"><span class="kv-k">Kesimpulan</span><span class="kv-v" style="color:var(--brand)">${esc(detected.label)}</span></div>
          ${detNote(detected, fast)}
        ` : `<div class="empty" style="padding:14px"><div class="empty-s">Catat minimal 2 makanan dengan jam berbeda untuk mendeteksi pola puasa.</div></div>`}
      </div>` },
    { id:'berat', label:'Berat', icon:'timbangan', html: `
      <div class="card">
        <div class="card-head">
          <div class="card-title">Tren berat badan</div>
          <button class="btn sm soft" data-act="add-weight">${Ic('timbangan',17)} Timbang</button>
        </div>
        <div class="chart-wrap" id="chart">${weightChart(recent, p)}</div>
        <div class="chart-legend">
          <span><i style="background:var(--brand)"></i>Berat</span>
          <span><i style="background:var(--ink-3);opacity:.5"></i>Target ${num(p.targetWeight,1)} kg</span>
        </div>
        ${recent.length < 2 ? `<div class="note info" style="margin-top:10px">Catat berat minimal 2 hari berbeda untuk melihat tren dan proyeksi yang lebih akurat.</div>` : ''}
      </div>

      <div class="card">
        <div class="card-head">
          <div class="card-title">Proyeksi target</div>
          <span class="badge blue">Berdasarkan rencana</span>
        </div>
        ${proj && !proj.reached ? `
          <div class="kv"><span class="kv-k">Perkiraan tanggal tercapai</span><span class="kv-v">${fmtDateObj(proj.date)}</span></div>
          <div class="kv"><span class="kv-k">Sisa waktu</span><span class="kv-v">${num(proj.weeksLeft,1)} minggu</span></div>
          <div class="kv"><span class="kv-k">Laju ${proj.direction < 0 ? 'turun' : 'naik'}</span><span class="kv-v">${num(proj.ratePerWeek,2)} kg/minggu</span></div>
          <div class="kv"><span class="kv-k">Sisa berat</span><span class="kv-v">${num(proj.remaining,1)} kg</span></div>
        ` : `<div class="note">Target <b>${num(p.targetWeight,1)} kg</b> sudah tercapai. Fokus berikutnya menjaga berat & massa otot.</div>`}
        <div class="note info" style="margin-top:10px">Proyeksi bergerak sesuai defisit & berat terbaru. Angka ini estimasi, bukan jaminan.</div>
      </div>

      <div class="section-label">Riwayat berat</div>
      <div class="card card-tight">
        ${weights.length ? `<div class="list">
          ${weights.slice().reverse().slice(0,16).map((w, i, arr) => {
            const prev = arr[i+1];
            const diff = prev ? w.weight - prev.weight : 0;
            return `<div class="li">
              <div class="avatar" style="width:34px;height:34px;background:${diff < 0 ? 'var(--brand-soft)' : diff > 0 ? 'var(--amber-soft)' : 'var(--bg-2)'}">${Ic(diff < 0 ? 'turun' : diff > 0 ? 'naik' : 'timbangan',20)}</div>
              <div class="li-main"><div class="li-title">${num(w.weight,1)} kg</div><div class="li-sub">${fmtShort(w.key)}</div></div>
              ${prev ? `<div class="li-kcal" style="font-size:12.5px;color:${diff <= 0 ? 'var(--brand)' : 'var(--amber)'}">${diff > 0 ? '+' : ''}${num(diff,1)}</div>` : ''}
            </div>`;
          }).join('')}
        </div>` : `<div class="empty" style="padding:14px"><div class="empty-s">Belum ada riwayat berat.</div></div>`}
      </div>` },
    { id:'laporan', label:'Laporan', icon:'grafik', html: `
      <div class="card">
        <div class="card-title" style="margin-bottom:10px">Laporan 7 hari terakhir</div>
        ${rep7 ? `
          <div class="kv"><span class="kv-k">Hari tercatat</span><span class="kv-v">${rep7.days} / 7</span></div>
          <div class="kv"><span class="kv-k">Rata-rata kalori</span><span class="kv-v">${num(rep7.avgKcal)} kkal</span></div>
          <div class="kv"><span class="kv-k">Rata-rata defisit</span><span class="kv-v" style="color:var(--brand)">${num(rep7.avgDeficit)} kkal</span></div>
          <div class="kv"><span class="kv-k">Estimasi perubahan</span><span class="kv-v">${rep7.expectedChangeKg < 0 ? Glyph('down',12) : rep7.expectedChangeKg > 0 ? Glyph('up',12) : '='} ${num(Math.abs(rep7.expectedChangeKg),2)} kg</span></div>
          <div class="kv"><span class="kv-k">Protein tercukupi</span><span class="kv-v">${rep7.proteinHit}/${rep7.days} hari</span></div>
        ` : `<div class="empty" style="padding:14px"><div class="empty-s">Belum ada data mingguan. Mulai catat makanan 3–7 hari.</div></div>`}
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:10px">Laporan 30 hari terakhir</div>
        ${rep30 ? `
          <div class="kv"><span class="kv-k">Hari tercatat</span><span class="kv-v">${rep30.days} / 30</span></div>
          <div class="kv"><span class="kv-k">Rata-rata kalori</span><span class="kv-v">${num(rep30.avgKcal)} kkal</span></div>
          <div class="kv"><span class="kv-k">Rata-rata defisit</span><span class="kv-v" style="color:var(--brand)">${num(rep30.avgDeficit)} kkal</span></div>
          <div class="kv"><span class="kv-k">Estimasi perubahan</span><span class="kv-v">${rep30.expectedChangeKg <= 0 ? Glyph('down',12) : Glyph('up',12)} ${num(Math.abs(rep30.expectedChangeKg),2)} kg</span></div>
          <div class="kv"><span class="kv-k">Kebiasaan protein</span><span class="kv-v">${rep30.proteinRate}% hari</span></div>
          <div class="kv"><span class="kv-k">Konsistensi mencatat</span><span class="kv-v">${rep30.consistency}%</span></div>
        ` : `<div class="empty" style="padding:14px"><div class="empty-s">Laporan 30 hari akan muncul setelah data terkumpul.</div></div>`}
      </div>` },
    { id:'kebiasaan', label:'Kebiasaan', icon:'checklist', html: habitHeatmapCard() },
    { id:'rencana', label:'Rencana', icon:'rencana', html: `
      <div class="card">
        <div class="card-head">
          <div class="card-title">Rencana aktif</div>
          <button class="btn sm ghost" data-act="go-atur">${Ic('ubah',15)} Ubah</button>
        </div>
        <div style="font-size:16px;font-weight:700;letter-spacing:-.3px">${esc(plan.name)}</div>
        <div style="font-size:12.5px;color:var(--ink-3);margin:2px 0 8px">${esc(plan.tag)}</div>
        <p style="font-size:12.5px;color:var(--ink-2);line-height:1.5">${esc(plan.desc)}</p>
        <div class="note" style="margin-top:10px"><b style="color:var(--brand)">Plus</b> ${plan.pro.map(esc).join(' · ')}<br><b style="color:var(--amber)">Catatan</b> ${plan.con.map(esc).join(' · ')}</div>
      </div>` },
  ];

  return `
    ${secMenu('diet', secs, 'ringkasan')}
    <div style="height:6px"></div>
  `;
}

/* ======================================================================
   HEATMAP KEBIASAAN
   Kalender kotak 12 minggu terakhir. Satu kebiasaan dipilih lewat chip,
   supaya tidak menumpuk empat grafik sekaligus.
   ====================================================================== */

let hmKind = 'air';   /* 'air' | 'protein' | 'gerak' */

function hmLevel(v, target){
  if(!v) return 0;
  const f = target > 0 ? v / target : 0;
  if(f < 0.4) return 1;
  if(f < 0.7) return 2;
  if(f < 1)   return 3;
  return 4;
}

function habitHeatmapCard(){
  const p = P();
  const key = Store.todayKey();
  const day = Store.getDayOrCreate(key);
  const { ct } = targetInfo(p);
  const mt = Engine.macroTargets(p, ct.target);
  const wp = waterPlanFor(p, 0);

  const KINDS = {
    air:     { label:'Air minum', unit:'ml', icon:'air' },
    protein: { label:'Protein',   unit:'g',  icon:'otot' },
    gerak:   { label:'Olahraga',  unit:'mnt',icon:'olahraga' },
  };
  const kind = KINDS[hmKind] ? hmKind : 'air';

  /* 12 minggu ke belakang, mulai Senin, supaya kotak tersusun rapi. */
  const WEEKS = 12;
  const today = Store.parseKey(key);
  const dow = (today.getDay() + 6) % 7;            /* Senin = 0 */
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow - (WEEKS - 1) * 7);

  const cells = [];
  for(let i = 0; i < WEEKS * 7; i++){
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const k = Store.dateKey(d);
    if(k > key){ cells.push({ k, blank:true }); continue; }

    const dd = Store.getDay(k) || {};
    let v = 0, target = 1;
    if(kind === 'air'){ v = dd.water || 0; target = wp.total || 2000; }
    else if(kind === 'protein'){
      v = Engine.sumIntake(dd.meals || []).protein;
      target = mt.proteinG || 1;
    } else if(kind === 'gerak'){
      v = (dd.activities || []).reduce((a,b) => a + (b.minutes || 0), 0);
      target = 30;
    }
    cells.push({ k, v, lv: hmLevel(v, target), today: k === key });
  }

  /* Rata-rata 7 hari terakhir untuk kalimat ringkas. */
  const last7 = Store.lastNDays(7);
  let sum = 0, n = 0;
  last7.forEach(k => {
    const dd = Store.getDay(k) || {};
    if(kind === 'air'){ sum += dd.water || 0; n++; }
    else if(kind === 'protein'){ sum += Engine.sumIntake(dd.meals || []).protein; n++; }
    else if(kind === 'gerak'){ sum += (dd.activities || []).reduce((a,b) => a + (b.minutes||0), 0); n++; }
  });
  const avg = n ? sum / n : 0;

  const target7 = kind === 'air' ? wp.total
    : kind === 'protein' ? mt.proteinG
    : 30;

  return `<div class="card">
    <div class="card-head">
      <div class="card-title">Kebiasaan 12 minggu</div>
      <span class="badge blue">rata-rata ${num(avg, 0)} ${KINDS[kind].unit}/hari</span>
    </div>
    <div class="chips" style="margin:0 0 12px;padding:0">
      ${Object.keys(KINDS).map(k => `<button class="chip ${k === kind ? 'on' : ''}" data-hm="${k}">${Ic(KINDS[k].icon,16)} ${KINDS[k].label}</button>`).join('')}
    </div>
    <div class="hm-wrap">
      <div class="hm-grid">
        ${['S','S','R','K','J','S','M'].map((d, i) =>
          `<span class="hm-dow" style="grid-column:1;grid-row:${i+1}">${d}</span>`).join('')}
        ${cells.map((c, i) => {
          const col = Math.floor(i / 7) + 2;
          const row = (i % 7) + 1;
          return c.blank
            ? `<span class="hm-cell blank" style="grid-column:${col};grid-row:${row}"></span>`
            : `<span class="hm-cell lv${c.lv}${c.today ? ' today' : ''}" style="grid-column:${col};grid-row:${row}" title="${fmtShort(c.k)}: ${num(c.v, kind === 'protein' ? 1 : 0)} ${KINDS[kind].unit}"></span>`;
        }).join('')}
      </div>
    </div>
    <div class="hm-legend">
      <span>jarang</span>
      <span class="hm-cell"></span>
      <span class="hm-cell lv1"></span>
      <span class="hm-cell lv2"></span>
      <span class="hm-cell lv3"></span>
      <span class="hm-cell lv4"></span>
      <span>rutin</span>
    </div>
    <div class="field-hint" style="margin-top:9px">
      Target harian: ${num(target7, kind === 'protein' ? 0 : 0)} ${KINDS[kind].unit}.
      Kotak gelap = hari yang mendekati atau melewati target.
    </div>
  </div>`;
}

/* ---------- Kartu timer puasa ---------- */

function fastTimerCard(p, planFast, st, active){
  const defTarget = planFast ? Math.round(24 - Engine.hoursBetween(planFast.start, planFast.end)) : 16;

  if(active){
    const elapsedH = Store.fastHours(active);
    const targetH = active.targetH || defTarget;
    const leftH = targetH - elapsedH;
    const pct = clamp(elapsedH / targetH, 0, 1);
    const done = leftH <= 0;
    const elapsed = msToParts(elapsedH * 3600000);
    const left = msToParts(Math.abs(leftH) * 3600000);

    return `
      <div class="card timer-card ${done ? 'done' : ''}">
        <div class="card-head">
          <div class="card-title">${done ? 'Target puasa tercapai' : 'Sedang berpuasa'}</div>
          <span class="badge ${done ? 'green' : 'violet'}">${done ? 'Selesai target' : 'Timer berjalan'}</span>
        </div>

        <div class="timer-ring">
          ${ringSVG(pct, 168, 11, done ? cssv('--violet', '#b47fc4') : cssv('--brand', '#5b6fd6'))}
          <div class="timer-center">
            <div class="timer-big" id="fastCountdown">${elapsed.h}:${elapsed.m}:${elapsed.s}</div>
            <div class="timer-sub">${done ? 'lewat target' : 'sisa'} <b id="fastLeft">${left.h}:${left.m}:${left.s}</b></div>
          </div>
        </div>

        <div class="timer-meta">
          <div class="timer-meta-item">
            <span>Mulai</span><b>${esc(timeOfIso(active.startAt))}</b>
          </div>
          <div class="timer-meta-item">
            <span>Selesai (target)</span><b id="fastEta">${esc(timeOfIso(new Date(new Date(active.startAt).getTime() + targetH*3600000).toISOString()))}</b>
          </div>
          <div class="timer-meta-item">
            <span>Target</span><b>${num(targetH,1)} jam</b>
          </div>
        </div>

        <div class="bar" style="margin-top:4px;background:var(--bg-2)">
          <i style="width:${(pct*100).toFixed(1)}%;background:${done ? 'var(--brand)' : 'var(--violet)'}"></i>
        </div>

        <div class="btn-row" style="margin-top:14px">
          <button class="btn soft" data-act="fast-end">${Ic('stop',16)} Selesai puasa</button>
        </div>
        <button class="btn block ghost sm" style="margin-top:8px" data-act="fast-edit">${Ic('ubah',15)} Ubah target / jam mulai</button>
      </div>`;
  }

  /* belum ada sesi berjalan */
  const tOptions = [12, 14, 16, 18, 20, 24];
  const selTarget = +(Store.getSettings().fastTargetH || defTarget);

  return `
    <div class="card timer-card idle">
      <div class="card-head">
        <div class="card-title">Timer puasa</div>
        <span class="badge blue">Belum berjalan</span>
      </div>
      <p style="font-size:13px;color:var(--ink-2);line-height:1.5;margin-bottom:4px">
        Mulai timer saat kamu berhenti makan. Aplikasi menghitung hitung mundur sampai target,
        lalu menyimpan total durasi puasa yang sudah kamu jalani.
      </p>

      <div class="section-label" style="margin-top:12px">Target puasa</div>
      <div class="chips" id="fastTargetChips" style="margin:0 -18px 0;padding:0 18px">
        ${tOptions.map(h => `<button type="button" class="chip ${selTarget === h ? 'on' : ''}" data-fast-target="${h}">${h} jam</button>`).join('')}
        <button type="button" class="chip ${!tOptions.includes(selTarget) ? 'on' : ''}" data-fast-target="custom">Lain…</button>
      </div>
      <div class="input-suffix" id="fastCustomWrap" style="${tOptions.includes(selTarget) ? 'display:none' : ''};margin-top:10px">
        <input class="input" id="fastCustomH" type="number" inputmode="decimal" step="0.5" min="1" max="48" value="${numInput(selTarget,1)}">
        <span>jam</span>
      </div>
      <div class="field-hint" style="margin-top:8px">Rekomendasi IF 16:8 = puasa 16 jam. Puasa >24 jam sebaiknya dengan pengawasan.</div>

      <button class="btn block" style="margin-top:14px" data-act="fast-start">${Glyph('play',15)} Mulai puasa sekarang</button>
      ${st.active ? '' : `<button class="btn block ghost sm" style="margin-top:8px" data-act="fast-manual">Catat sesi lampau…</button>`}
    </div>`;
}

/* ---------- Kartu jendela makan ---------- */

function fastWindowCard(planFast, now, plan, day){
  if(!planFast){
    if(plan.fasting52){
      const p = P();
      const ct = Engine.calorieTarget(p);
      return `
        <div class="card">
          <div class="card-head">
            <div class="card-title">Puasa 5:2</div>
            <span class="badge amber">2 hari puasa / minggu</span>
          </div>
          <div class="kv"><span class="kv-k">Hari normal</span><span class="kv-v">${num(ct.normal)} kkal</span></div>
          <div class="kv"><span class="kv-k">Hari puasa</span><span class="kv-v">${num(ct.fast)} kkal</span></div>
          <div class="kv"><span class="kv-k">Rata-rata harian</span><span class="kv-v">${num(ct.average)} kkal</span></div>
          <div class="kv"><span class="kv-k">Hari ini</span><span class="kv-v">${day.fastDay ? 'Hari puasa' : 'Hari normal'}</span></div>
          <button class="btn block soft sm" style="margin-top:12px" data-act="toggle-fastday">
            ${day.fastDay ? 'Jadikan hari normal' : 'Tandai hari ini hari puasa'}
          </button>
        </div>`;
    }
    return `
      <div class="card">
        <div class="card-head"><div class="card-title">Pola makan bebas</div><span class="badge blue">Tanpa puasa</span></div>
        <p style="font-size:13px;color:var(--ink-2);line-height:1.5">
          Rencana <b>${esc(plan.name)}</b> tidak memakai jendela puasa. Kamu tetap bisa memakai timer puasa
          di atas untuk sesi sesekali.
        </p>
      </div>`;
  }

  const eatingH = Engine.hoursBetween(planFast.start, planFast.end);
  const elapsed = Engine.hoursBetween(planFast.start, now);
  const inWin = elapsed <= eatingH;
  const frac = clamp(elapsed / eatingH, 0, 1);
  const remainInWin = Math.max(0, eatingH - elapsed);
  const remainFast = Math.max(0, 24 - eatingH - (elapsed - eatingH));

  return `
    <div class="card">
      <div class="card-head">
        <div class="card-title">${inWin ? 'Jendela makan terbuka' : 'Di luar jendela makan'}</div>
        <span class="badge ${inWin ? 'green' : 'violet'}">${num(eatingH,0)} jam makan</span>
      </div>
      <div class="kv"><span class="kv-k">Jendela makan</span><span class="kv-v">${planFast.start} – ${planFast.end}</span></div>
      <div class="kv"><span class="kv-k">Durasi puasa rencana</span><span class="kv-v">${num(24 - eatingH,1)} jam</span></div>
      <div class="bar" style="margin-top:10px;background:var(--bg-2)">
        <i style="width:${(frac*100).toFixed(1)}%;background:${inWin ? 'var(--brand)' : 'var(--violet)'}"></i>
      </div>
      <div class="note ${inWin ? 'info' : 'warn'}" style="margin-top:12px">
        ${inWin
          ? `Jendela makan tersisa ±${num(remainInWin,1)} jam. Prioritaskan protein & serat.`
          : `Perkiraan ±${num(remainFast,1)} jam lagi sampai jendela makan berikutnya. Air, teh/kopi tanpa gula tetap boleh.`}
      </div>
    </div>`;
}

/* ---------- Kartu total durasi puasa ---------- */

function fastStatsCard(st){
  const list = Store.getFasts().filter(f => f.endAt).slice(0, 8);
  return `
    <div class="card">
      <div class="card-head">
        <div class="card-title">Total puasa</div>
        <span class="badge green">${st.sessions} sesi</span>
      </div>

      <div class="stat-3">
        <div class="mini-stat">
          <div class="mini-k">Total</div>
          <div class="mini-v">${num(st.totalH,1)}<small>jam</small></div>
        </div>
        <div class="mini-stat">
          <div class="mini-k">Rata-rata</div>
          <div class="mini-v">${num(st.avgH,1)}<small>jam</small></div>
        </div>
        <div class="mini-stat">
          <div class="mini-k">Terlama</div>
          <div class="mini-v">${num(st.longestH,1)}<small>jam</small></div>
        </div>
      </div>

      <div class="kv" style="margin-top:6px"><span class="kv-k">7 hari terakhir</span><span class="kv-v">${num(st.weekH,1)} jam</span></div>
      <div class="kv"><span class="kv-k">Berturut-turut</span><span class="kv-v">${st.streak} hari ${Ic('api',17)}</span></div>

      <div class="section-label" style="margin-top:12px">Riwayat sesi</div>
      ${list.length ? `<div class="list">
        ${list.map(f => {
          const h = Store.fastHours(f);
          const ok = h >= (f.targetH || 16) - 0.01;
          return `<div class="li" data-fast-open="${f.id}" style="cursor:pointer">
            <div class="avatar" style="width:34px;height:34px;background:${ok ? 'var(--brand-soft)' : 'var(--violet-soft)'}">${Ic(ok ? 'centang' : 'malam',19)}</div>
            <div class="li-main">
              <div class="li-title">${num(h,1)} jam</div>
              <div class="li-sub">${fmtShort(Store.dateKey(new Date(f.startAt)))} · ${esc(timeOfIso(f.startAt))}–${esc(timeOfIso(f.endAt))} · target ${num(f.targetH || 16,0)} j</div>
            </div>
            <div class="li-kcal" style="color:${ok ? 'var(--brand)' : 'var(--ink-3)'}">${ok ? 'tercapai' : 'kurang'}</div>
          </div>`;
        }).join('')}
      </div>` : `<div class="empty" style="padding:14px"><div class="empty-s">Belum ada sesi puasa yang selesai. Mulai timer di atas.</div></div>`}
    </div>`;
}

function msToParts(ms){
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = n => String(n).padStart(2, '0');
  return { h: pad(h), m: pad(m), s: pad(s) };
}

/* Ticker detik untuk kartu timer puasa. Dibersihkan setiap pindah tab. */
let fastTicker = null;
function startFastTicker(){
  stopFastTicker();
  fastTicker = setInterval(() => {
    const f = Store.activeFast();
    if(!f || currentTab !== 'diet'){ stopFastTicker(); return; }
    const el = $('#fastCountdown');
    const left = $('#fastLeft');
    if(!el){ stopFastTicker(); return; }

    const elapsedH = Store.fastHours(f);
    const targetH = f.targetH || 16;
    const e = msToParts(elapsedH * 3600000);
    const l = msToParts(Math.abs(targetH - elapsedH) * 3600000);
    el.textContent = e.h + ':' + e.m + ':' + e.s;
    if(left) left.textContent = l.h + ':' + l.m + ':' + l.s;

    /* progres bar ikut bergerak tanpa perlu render ulang */
    const bar = $('.timer-card .bar > i');
    if(bar) bar.style.width = (clamp(elapsedH / targetH, 0, 1) * 100).toFixed(1) + '%';

    /* baru melewati target: render sekali supaya kartu berubah jadi "tercapai" */
    const card = $('.timer-card');
    if(card && !card.classList.contains('done') && elapsedH >= targetH){
      render();
    }
  }, 1000);
}
function stopFastTicker(){
  if(fastTicker){ clearInterval(fastTicker); fastTicker = null; }
}

/* Sheet: ubah sesi puasa berjalan */
function openFastEdit(){
  const f = Store.activeFast();
  if(!f){ toast('Tidak ada sesi berjalan'); return; }
  const d = new Date(f.startAt);
  const hm = String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');

  openSheet('Ubah sesi puasa', 'Geser jam mulai atau target bila kamu lupa menekan tombol tepat waktu.', `
    <div class="field">
      <label class="field-label">Mulai puasa</label>
      <input class="input" id="fastEditStart" type="time" value="${hm}">
    </div>
    <div class="field">
      <label class="field-label">Target puasa</label>
      <div class="input-suffix">
        <input class="input" id="fastEditTarget" type="number" inputmode="decimal" step="0.5" min="1" max="48" value="${numInput(f.targetH || 16,1)}">
        <span>jam</span>
      </div>
    </div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-save-fast="${f.id}">Simpan</button>
    </div>
  `);
}

/* Sheet: catat sesi puasa lampau (mis. lupa tekan tombol) */
function openFastManual(){
  const now = new Date();
  const endHm = String(now.getHours()).padStart(2,'0') + ':' + String(now.getMinutes()).padStart(2,'0');
  const start = new Date(now.getTime() - 16*3600000);
  const startHm = String(start.getHours()).padStart(2,'0') + ':' + String(start.getMinutes()).padStart(2,'0');

  openSheet('Catat sesi lampau', 'Isi jam mulai & selesai. Sesi langsung masuk ke total durasi puasa.', `
    <div class="field">
      <label class="field-label">Mulai</label>
      <input class="input" id="fastManualStart" type="time" value="${startHm}">
    </div>
    <div class="field">
      <label class="field-label">Selesai</label>
      <input class="input" id="fastManualEnd" type="time" value="${endHm}">
    </div>
    <div class="field">
      <label class="field-label">Target</label>
      <div class="input-suffix">
        <input class="input" id="fastManualTarget" type="number" inputmode="decimal" step="0.5" min="1" max="48" value="16">
        <span>jam</span>
      </div>
    </div>
    <div class="field-hint">Bila jam selesai lebih kecil dari jam mulai, sesi dianggap melewati tengah malam.</div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-save-fast-manual="1">Simpan sesi</button>
    </div>
  `);
}

/* Sheet: penjelasan & pilihan patokan air minum */
function openWaterRef(){
  const p = P();
  const plan = waterPlanFor(p, 0);
  const mode = plan.mode;

  openSheet('Patokan air minum', 'Angka target dihitung dari pilihan patokan di bawah, ditambah aktivitas, olahraga, dan cuaca.', `
    <div class="opt-list">
      <button class="opt" data-act="water-mode" data-mode="bb">
        <div class="opt-main">
          <div class="opt-title">Berat badan (${plan.perKg} ml/kg) ${mode === 'bb' ? '· aktif' : ''}</div>
          <div class="opt-sub">${num(plan.byWeight)} ml untuk ${num(plan.weight,0)} kg</div>
        </div>
        <span class="opt-arrow">${Glyph('chevron',20)}</span>
      </button>
      <button class="opt" data-act="water-mode" data-mode="akg">
        <div class="opt-main">
          <div class="opt-title">AKG Kemenkes ${mode === 'akg' ? '· aktif' : ''}</div>
          <div class="opt-sub">Total ${num(plan.akgTotal/1000,1)} L cairan · ±75% dari minuman = ${num(plan.akgDrink)} ml</div>
        </div>
        <span class="opt-arrow">${Glyph('chevron',20)}</span>
      </button>
      <button class="opt" data-act="water-mode" data-mode="efsa">
        <div class="opt-main">
          <div class="opt-title">EFSA (air minum) ${mode === 'efsa' ? '· aktif' : ''}</div>
          <div class="opt-sub">${num(plan.efsaDrink)} ml air minum per hari</div>
        </div>
        <span class="opt-arrow">${Glyph('chevron',20)}</span>
      </button>
    </div>

    <div class="card card-tight" style="margin-bottom:12px">
      <div class="card-title" style="margin-bottom:8px">Rincian targetmu</div>
      <div class="kv"><span class="kv-k">Patokan dasar</span><span class="kv-v">${num(plan.base)} ml</span></div>
      <div class="kv"><span class="kv-k">Penyesuaian aktivitas</span><span class="kv-v">+${num(plan.actAdd)} ml</span></div>
      <div class="kv"><span class="kv-k">Olahraga hari ini</span><span class="kv-v">+${num(plan.exAdd)} ml</span></div>
      <div class="kv"><span class="kv-k">Cuaca panas</span><span class="kv-v">${plan.hotAdd ? '+' + num(plan.hotAdd) + ' ml' : 'tidak aktif'}</span></div>
      <div class="kv"><span class="kv-k">Total target</span><span class="kv-v" style="color:var(--blue)">${num(plan.total)} ml · ${plan.glasses} gelas</span></div>
    </div>

    <div class="note info">
      <b>Rujukan:</b> AKG Kemenkes 2019, EFSA 2010 (air minum 2,0 L perempuan / 2,5 L laki-laki),
      dan formula praktis 30–35 ml/kg. Kebutuhan naik saat olahraga (±550 ml/jam) atau cuaca panas.
    </div>

    <div class="note" style="margin-top:10px">
      Patokan praktis: warna urin kuning muda berarti cairan cukup. Penderita gangguan
      jantung atau ginjal, serta ibu hamil/menyusui, sebaiknya mengikuti anjuran dokter.
    </div>
  `);
}

function todayExerciseMin(){
  const key = Store.todayKey();
  const d = Store.getDay(key);
  if(!d) return 0;
  return (d.activities || []).reduce((a, b) => a + (+b.minutes || 0), 0);
}

/* Opsi air minum yang konsisten di semua tempat.
   `hot` = tombol "cuaca panas / banyak keringat" di tab Atur. */
function waterPlanFor(profile, drankMl){
  return Engine.waterPlan(profile, {
    drankMl: +drankMl || 0,
    exerciseMin: todayExerciseMin(),
    hot: !!Store.getSettings().waterHot,
  });
}

/* ---------- Simpan perubahan sesi puasa ---------- */

function saveFastEdit(id){
  const f = Store.getFasts().find(x => x.id === id);
  if(!f){ closeSheet(); return; }

  const hm = ($('#fastEditStart') && $('#fastEditStart').value) || '';
  const targetH = Math.max(1, Math.min(48, +($('#fastEditTarget') && $('#fastEditTarget').value) || f.targetH));

  let startAt = new Date(f.startAt);
  if(/^\d{2}:\d{2}$/.test(hm)){
    const [h, m] = hm.split(':').map(Number);
    const base = new Date(f.startAt);
    const cand = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0, 0);
    /* Kalau hasilnya di masa depan, geser ke hari sebelumnya. */
    if(cand.getTime() > Date.now()) cand.setDate(cand.getDate() - 1);
    startAt = cand;
  }

  Store.updateFast(id, { startAt: startAt.toISOString(), targetH });
  closeSheet();
  startFastTicker();
  render();
  toast('Sesi puasa diperbarui');
}

function saveFastManualSession(){
  const sHm = ($('#fastManualStart') && $('#fastManualStart').value) || '';
  const eHm = ($('#fastManualEnd') && $('#fastManualEnd').value) || '';
  const targetH = Math.max(1, Math.min(48, +($('#fastManualTarget') && $('#fastManualTarget').value) || 16));

  if(!/^\d{2}:\d{2}$/.test(sHm) || !/^\d{2}:\d{2}$/.test(eHm)){
    toast('Jam belum lengkap'); return;
  }

  const now = new Date();
  const [sh, sm] = sHm.split(':').map(Number);
  const [eh, em] = eHm.split(':').map(Number);

  let start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sh, sm, 0, 0);
  let end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), eh, em, 0, 0);

  /* Selesai lebih kecil dari mulai = lewat tengah malam. */
  if(end <= start) end.setDate(end.getDate() + 1);
  /* Kalau selesai masih di masa depan, anggap sesi kemarin malam. */
  if(end.getTime() > now.getTime() + 60000){
    start.setDate(start.getDate() - 1);
    end.setDate(end.getDate() - 1);
  }

  const hours = (end - start) / 3600000;
  if(hours < 0.5 || hours > 48){ toast('Durasi tidak masuk akal (0,5–48 jam)'); return; }

  Store.startFast(targetH);
  const active = Store.activeFast();
  Store.updateFast(active.id, { startAt: start.toISOString(), endAt: end.toISOString(), targetH });
  closeSheet();
  render();
  toast('Sesi ' + num(hours,1) + ' jam tercatat');
}

/* ---------- Detail satu sesi puasa ---------- */

function openFastDetail(id){
  const f = Store.getFasts().find(x => x.id === id);
  if(!f){ toast('Sesi tidak ditemukan'); return; }
  const h = Store.fastHours(f);
  const targetH = f.targetH || 16;
  const ok = h >= targetH - 0.01;

  openSheet('Detail sesi puasa', fmtLong(Store.dateKey(new Date(f.startAt))), `
    <div class="card card-tight" style="margin-bottom:12px">
      <div class="kv"><span class="kv-k">Durasi</span><span class="kv-v" style="color:${ok ? 'var(--brand)' : 'var(--violet)'}">${num(h,1)} jam</span></div>
      <div class="kv"><span class="kv-k">Target</span><span class="kv-v">${num(targetH,1)} jam</span></div>
      <div class="kv"><span class="kv-k">Mulai</span><span class="kv-v">${esc(timeOfIso(f.startAt))}</span></div>
      <div class="kv"><span class="kv-k">Selesai</span><span class="kv-v">${f.endAt ? esc(timeOfIso(f.endAt)) : '—'}</span></div>
      <div class="kv"><span class="kv-k">Status</span><span class="kv-v" style="color:${ok ? 'var(--brand)' : 'var(--ink-3)'}">${ok ? 'Target tercapai' : 'Di bawah target'}</span></div>
    </div>
    ${f.note ? `<div class="note info" style="margin-bottom:12px">${esc(f.note)}</div>` : ''}
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Tutup</button>
      <button class="btn danger" data-fast-del="${f.id}">Hapus sesi</button>
    </div>
  `);
}

function timeOfIso(iso){
  const d = new Date(iso);
  return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
}
function detNote(det, planFast){
  if(!planFast) {
    if(det.fastH >= 12) return `<div class="note info" style="margin-top:10px">Kamu menjalani puasa alami ≥12 jam. Itu bagus untuk pencernaan.</div>`;
    return `<div class="note warn" style="margin-top:10px">Jendela makanmu lebar. Bila target defisit sulit tercapai, pertimbangkan memperpendek jendela makan.</div>`;
  }
  const target = Engine.hoursBetween(planFast.start, planFast.end);
  const diff = det.eatingH - target;
  if(Math.abs(diff) <= 1) return `<div class="note info" style="margin-top:10px">Pola makanmu <b>sesuai</b> dengan rencana (${num(target,1)} jam). Konsisten!</div>`;
  if(diff > 0) return `<div class="note warn" style="margin-top:10px">Jendela makanmu <b>${num(Math.abs(diff),1)} jam lebih lebar</b> dari rencana. Coba majukan makan terakhir atau mundurkan yang pertama.</div>`;
  return `<div class="note info" style="margin-top:10px">Jendela makanmu <b>lebih ketat</b> dari rencana. Pastikan kalori & protein tetap cukup.</div>`;
}

function weightChart(points, p){
  if(!points.length){
    return `<div style="height:100%;display:grid;place-items:center;color:var(--ink-3);font-size:12.5px">Belum ada data berat</div>`;
  }
  const W = 320, H = 168, padL = 10, padR = 10, padT = 16, padB = 26;
  const vals = points.map(x => x.weight);
  let min = Math.min.apply(null, vals);
  let max = Math.max.apply(null, vals);

  /* Skala mengikuti data berat saja. Target hanya digambar bila dekat,
     supaya tren tidak gepeng ketika target masih jauh. */
  const dataSpan = max - min;
  const targetNear = p.targetWeight >= min - Math.max(2, dataSpan * 1.2)
                  && p.targetWeight <= max + Math.max(2, dataSpan * 1.2);
  if(targetNear){ min = Math.min(min, p.targetWeight); max = Math.max(max, p.targetWeight); }

  const padding = Math.max(0.4, (max - min) * 0.18);
  min -= padding; max += padding;
  const range = max - min;

  const innerW = W - padL - padR, innerH = H - padT - padB;
  const stepX = points.length > 1 ? innerW / (points.length - 1) : 0;
  const yOf = v => padT + innerH - ((clamp(v, min, max) - min) / range) * innerH;
  const coords = points.map((pt, i) => ({ x: padL + i * stepX, y: yOf(pt.weight) }));
  const line = coords.map((c, i) => (i === 0 ? 'M' : 'L') + c.x.toFixed(1) + ' ' + c.y.toFixed(1)).join(' ');
  const area = line + ' L' + coords[coords.length-1].x.toFixed(1) + ' ' + (H - padB) + ' L' + coords[0].x.toFixed(1) + ' ' + (H - padB) + ' Z';

  const first = points[0].weight, last = points[points.length-1].weight;
  const diff = last - first;
  const trendColor = diff < -0.05 ? '#63a35c' : diff > 0.05 ? '#d98a5a' : '#7f8fc4';
  const targetY = yOf(p.targetWeight);

  /* Garis bantu horizontal (atas & bawah) */
  const gridY = [0, 0.5, 1].map(f => padT + innerH * f);

  return `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="wg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${trendColor}" stop-opacity=".22"/>
          <stop offset="100%" stop-color="${trendColor}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${gridY.map(y => `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W-padR}" y2="${y.toFixed(1)}" stroke="${cssv('--line', '#e6e9f2')}" stroke-width="1"/>`).join('')}
      ${targetNear ? `
        <line x1="${padL}" y1="${targetY.toFixed(1)}" x2="${W-padR}" y2="${targetY.toFixed(1)}"
          stroke="${cssv('--blue', '#7f8fc4')}" stroke-opacity=".6" stroke-width="1.2" stroke-dasharray="5 4"/>
        <text x="${W-padR}" y="${(targetY - 4).toFixed(1)}" font-size="9" fill="${cssv('--blue', '#7f8fc4')}" text-anchor="end" font-family="Nunito,sans-serif">target ${num(p.targetWeight,1)}</text>
      ` : ''}
      ${coords.length > 1 ? `<path d="${area}" fill="url(#wg)"/>` : ''}
      ${coords.length > 1 ? `<path d="${line}" fill="none" stroke="${trendColor}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${coords.map((c, i) => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${i === coords.length-1 ? 4.5 : 2.8}" fill="#ffffff" stroke="${trendColor}" stroke-width="2"/>`).join('')}
      <text x="${padL}" y="${H-8}" font-size="10" fill="${cssv('--ink-3', '#8b93a6')}" font-family="Nunito,sans-serif">${num(first,1)} kg</text>
      <text x="${W-padR}" y="${H-8}" font-size="10" font-weight="700" fill="${trendColor}" text-anchor="end" font-family="Nunito,sans-serif">${num(last,1)} kg</text>
    </svg>`;
}

/* ======================================================================
   HALAMAN: ATUR
   ====================================================================== */

/* ======================================================================
   KARTU AKUN (tab Atur)
   Menjelaskan status penyimpanan: tamu, lokal, atau akun tersinkron.
   ====================================================================== */

function accountSummary(){
  const guest = Store.isGuest();
  const user = (window.Cloud && Cloud.user && Cloud.user()) || null;
  const loggedIn = !!(window.Cloud && Cloud.loggedIn());
  const p = Store.getProfile() || {};
  if(guest) return { sub: 'Mode jelajah · tanpa akun', initial: '?' };
  if(loggedIn && user){
    return {
      sub: String(user.email || user.name || 'Sudah masuk akun'),
      initial: String(user.name || user.email || '?').trim().charAt(0).toUpperCase(),
    };
  }
  return {
    sub: 'Data di perangkat ini saja · belum masuk akun',
    initial: String(p.name || 'K').charAt(0).toUpperCase(),
  };
}

function accountBody(){
  const guest = Store.isGuest();
  const user = (window.Cloud && Cloud.user && Cloud.user()) || null;
  const loggedIn = !!(window.Cloud && Cloud.loggedIn());
  const ph = profilePhoto();
  const avaImg = ph ? `<img src="${esc(ph)}" alt="Foto profil">` : '';

  if(guest){
    return `
      <div class="acc-row">
        <div class="acc-ava">${avaImg || '?'}</div>
        <div class="acc-main">
          <div class="acc-name">Mode jelajah</div>
          <div class="acc-sub">Tanpa akun · data hilang saat tab ditutup</div>
        </div>
      </div>
      <div class="note warn" style="margin-bottom:12px">
        Semua catatanmu sekarang hanya bertahan selama tab ini terbuka.
        Buat akun untuk menyimpan permanen dan menyinkronkan ke perangkat lain.
      </div>
      <button class="btn block soft sm" data-act="gate-account">Buat akun / Masuk</button>`;
  }

  if(loggedIn && user){
    const syncAt = Cloud.syncedAt();
    const syncTxt = syncAt
      ? new Date(syncAt).toLocaleString('id-ID', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })
      : 'belum pernah';
    const initial = String(user.name || user.email || '?').trim().charAt(0).toUpperCase();

    return `
      <div class="acc-row">
        <div class="acc-ava">${avaImg || esc(initial)}</div>
        <div class="acc-main">
          <div class="acc-name">${esc(user.name || 'Pengguna')}</div>
          <div class="acc-sub">${esc(user.email || '')}</div>
        </div>
        ${user.role === 'admin' ? '<span class="badge violet">admin</span>' : ''}
      </div>
      <div class="kv"><span class="kv-k">Sinkron terakhir</span><span class="kv-v">${esc(syncTxt)}</span></div>
      <div class="kv"><span class="kv-k">Penyimpanan</span><span class="kv-v">HP + server</span></div>
      <button class="btn block soft sm" style="margin-top:12px" data-act="sync-now">
        ${Ic('ulang',18)} Sinkronkan sekarang
      </button>
      ${user.role === 'admin'
        ? '<button class="btn block ghost sm" style="margin-top:8px" data-act="open-admin">Buka panel admin</button>'
        : ''}
      <button class="btn block ghost sm" style="margin-top:8px" data-act="logout">Keluar dari akun</button>`;
  }

  return `
    <div class="acc-row">
      <div class="acc-ava">${avaImg || esc(accountSummary().initial)}</div>
      <div class="acc-main">
        <div class="acc-name">Data di perangkat ini saja</div>
        <div class="acc-sub">Belum masuk akun · tidak tersinkron</div>
      </div>
    </div>
    <div class="note info" style="margin-bottom:12px">
      Datamu aman di HP ini, tapi tidak ikut kalau ganti perangkat.
      Akun menyimpan salinan di server.
    </div>
    <button class="btn block soft sm" data-act="gate-account">Masuk / Buat akun</button>`;
}

function accountCard(){
  return `<div class="section-label">Akun</div><div class="card">${accountBody()}</div>`;
}

/* ---------- Tab Pengaturan: daftar baris dengan dropdown (accordion) ---------- */

/* id section yang sedang terbuka; null = semua tertutup. Disimpan di memori
   supaya tetap terbuka saat layar digambar ulang (mis. setelah simpan preferensi). */
let aturOpen = null;
/* Pilihan rencana diet yang belum disimpan. Baru diterapkan ke profil setelah
   pengguna menekan "Simpan perubahan", supaya salah ketuk tidak langsung mengubah
   target kalori & jadwal makan. */
let planDraft = null;

function planFactsHTML(p){
  const facts = [];
  if(p.fasting52){
    facts.push(['5 hari makan normal · 2 hari puasa ±500–600 kkal', 'hi']);
    facts.push(['Rata-rata defisit ±300–400 kkal/hari', '']);
    facts.push(['Estimasi turun ±0,3–0,4 kg/minggu', '']);
  } else {
    facts.push(['Defisit ' + num(p.deficit) + ' kkal/hari', 'hi']);
    if(p.fasting && p.fasting.start && p.fasting.end){
      facts.push(['Jendela makan ' + p.fasting.start + '–' + p.fasting.end, 'hi']);
      facts.push(['Puasa ' + String(p.fasting.label || '').replace(' jam puasa', ' jam'), '']);
    }
    const kg = Math.round((p.deficit || 0) * 7 / 7700 * 10) / 10;
    facts.push(['Estimasi turun ±' + num(kg, 1) + ' kg/minggu', '']);
  }
  facts.push(['Protein ' + p.proteinPerKg.toFixed(1).replace('.', ',') + ' g/kg · Karbo ' + p.carbPct + '% · Lemak ' + p.fatPct + '%', '']);
  return facts.map(([t, cls]) => `<span class="plan-fact${cls ? ' ' + cls : ''}">${esc(t)}</span>`).join('');
}

/* Kartu rencana diet yang sama dipakai di onboarding (mode 'ob') dan
   Pengaturan (mode 'atur'). Di Pengaturan, mengetuk kartu hanya memilih;
   perubahan disimpan lewat tombol "Simpan perubahan" di bawah daftar. */
function planCardHTML(p, o){
  o = o || {};
  const isOb = o.mode === 'ob';
  const showSelected = !!o.selected;
  const showPickedBadge = showSelected && (isOb || !o.active);
  const tone = p.fasting ? 'violet' : (p.fasting52 ? 'amber' : 'green');
  const attr = isOb
    ? `data-plan="${esc(p.id)}"`
    : `data-act="pick-plan" data-plan-id="${esc(p.id)}"`;
  return `
    <button type="button" class="plan-pick${showSelected ? ' sel' : ''}${o.active ? ' cur' : ''}" ${attr} aria-pressed="${showSelected}">
      <span class="plan-top">
        <span class="plan-ico">${Ic(p.icon || 'salad', 22)}</span>
        <span class="plan-namewrap">
          <span class="plan-name">${esc(p.name)}</span>
          <span class="plan-tags">
            <span class="badge ${tone}">${esc(p.tag || '')}</span>
            ${o.active ? '<span class="badge green">Aktif</span>' : ''}
            ${showPickedBadge ? '<span class="badge violet">Dipilih</span>' : ''}
          </span>
        </span>
        <span class="plan-radio${showSelected ? ' on' : ''}" aria-hidden="true">${showSelected ? Glyph('check', 15) : ''}</span>
      </span>
      <span class="plan-desc">${esc(p.desc)}</span>
      <span class="plan-facts">${planFactsHTML(p)}</span>
      ${p.cocok ? `<span class="plan-cocok"><b>Cocok untuk:</b> ${esc(p.cocok)}</span>` : ''}
      ${o.full ? `
        <span class="plan-pc">
          <span class="plan-pc-col pro">
            <span class="plan-pc-h">Kelebihan</span>
            ${(p.pro || []).map(x => `<span class="plan-pc-item">${esc(x)}</span>`).join('')}
          </span>
          <span class="plan-pc-col con">
            <span class="plan-pc-h">Perlu diperhatikan</span>
            ${(p.con || []).map(x => `<span class="plan-pc-item">${esc(x)}</span>`).join('')}
          </span>
        </span>` : ''}
    </button>`;
}

function aturAcc(id, icon, tone, title, sub, body){
  const open = aturOpen === id;
  return `
    <div class="acc-item${open ? ' open' : ''}">
      <button type="button" class="li acc-head" data-act="atur-toggle" data-sec="${id}" aria-expanded="${open}">
        <div class="avatar" style="width:38px;height:38px;background:${tone}">${Ic(icon,22)}</div>
        <div class="li-main">
          <div class="li-title">${title}</div>
          <div class="li-sub">${sub}</div>
        </div>
        <span class="row-arrow acc-chev">${Glyph('chevron',18)}</span>
      </button>
      ${open ? `<div class="acc-body">${body}</div>` : ''}
    </div>`;
}

function viewAtur(){
  const p = P();  const prof = Store.getProfile();
  const { ct, plan } = targetInfo(p);
  const base = ct.type === '52' ? ct.average : ct.target;
  const mt = Engine.macroTargets(p, base);
  const b = Engine.bmr(p), t = Engine.tdee(p);
  const bmiV = Engine.bmi(p.weight, p.height);
  const wp = waterPlanFor(p, 0);
  const fs = Store.fastStats();
  const hotOn = !!Store.getSettings().waterHot;
  const acc = accountSummary();
  const muslimOn = isMuslim(prof);
  const profPh = profilePhoto(prof);

  const curPlan = window.DIET_PLANS.find(x => x.id === prof.planId) || window.DIET_PLANS[0];
  const pickId = planDraft || curPlan.id;
  const pickPlan = window.DIET_PLANS.find(x => x.id === pickId) || curPlan;
  const planDirty = pickId !== curPlan.id;
  const appVer = appVersion();
  const alreadyInstalled = appInstalled();
  const lockCfg = getLockCfg();
  const lockOn = !!lockCfg;

  const bodyRencana = `
    <div class="note info" style="margin-bottom:10px"><b>Ketuk kartu untuk memilih.</b> Rencana baru berlaku setelah kamu menekan <b>Simpan perubahan</b>, jadi salah ketuk tidak langsung mengubah target kalori &amp; jadwal makan.</div>
    <div class="plan-list">
      ${window.DIET_PLANS.map(x => planCardHTML(x, {
        selected: pickId === x.id,
        active: x.id === curPlan.id,
        full: true,
        mode: 'atur',
      })).join('')}
    </div>
    <div class="plan-savebar">
      <div class="plan-saveinfo">
        ${planDirty
          ? `Pilihan baru: <b>${esc(pickPlan.name)}</b><span>Belum disimpan — tekan Simpan perubahan.</span>`
          : `Rencana aktif: <b>${esc(curPlan.name)}</b><span>Pilih kartu lain bila ingin mengganti.</span>`}
      </div>
      <div class="plan-saveacts">
        ${planDirty ? '<button type="button" class="btn ghost sm" data-act="cancel-plan">Batalkan</button>' : ''}
        <button type="button" class="btn sm" data-act="save-plan" ${planDirty ? '' : 'disabled'}>Simpan perubahan</button>
      </div>
    </div>`;

  const bodyPreferensi = `
    <div class="field">
      <label class="field-label" for="setActivity">Tingkat aktivitas</label>
      <select class="select" id="setActivity">
        ${Object.keys(Engine.ACTIVITY_LABEL).map(k => `<option value="${k}" ${prof.activity === k ? 'selected' : ''}>${Engine.ACTIVITY_LABEL[k]}</option>`).join('')}
      </select>
    </div>
    <div class="field" style="margin-bottom:0">
      <label class="field-label" for="setTarget">Target berat</label>
      <div class="input-suffix">
        <input class="input" id="setTarget" type="number" inputmode="decimal" step="0.1" value="${p.targetWeight}">
        <span>kg</span>
      </div>
    </div>
    <button class="btn block soft sm" style="margin-top:14px" data-act="save-prefs">Simpan preferensi</button>`;

  const bodyIbadah = `
    <div class="note ${muslimOn ? 'info' : ''}" style="margin-bottom:12px">
      ${muslimOn
        ? 'Fitur ibadah Islam sedang <b>aktif</b>: jadwal sholat, arah kiblat, Al-Qur\'an, kalender Hijriah, checklist amalan, dan pengingat sholat.'
        : 'Fitur ibadah Islam sedang <b>dinonaktifkan</b> dan disembunyikan dari seluruh tampilan — tab Ibadah, pengingat sholat, jadwal sholat, kiblat, Al-Qur\'an, kalender Hijriah, dan saran maskot yang bernuansa ibadah.'}
    </div>
    <div class="field" style="margin-bottom:0">
      <label class="field-label">Apakah kamu seorang Muslim?</label>
      <div class="seg" data-seg="muslim-set">
        <button type="button" data-act="set-muslim" data-val="1" class="${muslimOn ? 'on' : ''}">Ya, Muslim</button>
        <button type="button" data-act="set-muslim" data-val="0" class="${muslimOn ? '' : 'on'}">Bukan Muslim</button>
      </div>
      <div class="field-hint">Bukan bermaksud apa-apa — ini hanya supaya fitur yang tidak kamu butuhkan tidak mengganggu tampilan. Kalau bukan Muslim, fitur ibadah dinonaktifkan dan dihilangkan dari aplikasi. Bisa diubah kapan saja di sini.</div>
    </div>`;

  const bodyAir = `
    <div class="card-sub" style="margin-bottom:10px">Pilih patokan. Target akhir tetap menyesuaikan aktivitas &amp; olahraga harian.</div>
    <div class="list">
      ${waterModeRow('bb', 'Berat badan', `${wp.perKg} ml/kg · ${num(wp.byWeight)} ml`, wp.mode)}
      ${waterModeRow('akg', 'AKG Kemenkes 2019', `Total ${num(wp.akgTotal/1000,1)} L cairan · ±${num(wp.akgDrink)} ml minum`, wp.mode)}
      ${waterModeRow('efsa', 'EFSA 2010', `${num(wp.efsaDrink)} ml air minum/hari`, wp.mode)}
      ${waterModeRow('manual', 'Manual', `${num(wp.base)} ml (atur sendiri)`, wp.mode)}
    </div>
    ${wp.mode === 'manual' ? `
      <div class="field" style="margin-top:12px">
        <label class="field-label" for="setWaterManual">Target manual</label>
        <div class="input-suffix">
          <input class="input" id="setWaterManual" type="number" inputmode="numeric" step="50" min="800" max="5000" value="${numInput(p.waterManual || 2000)}">
          <span>ml</span>
        </div>
        <button class="btn block soft sm" style="margin-top:10px" data-act="save-water-manual">Simpan target</button>
      </div>` : ''}
    <div class="kv" style="margin-top:12px"><span class="kv-k">Target hari ini</span><span class="kv-v" style="color:var(--blue)">${num(wp.total)} ml · ${wp.glasses} gelas</span></div>
    <div class="kv"><span class="kv-k">Penyesuaian</span><span class="kv-v">aktivitas +${num(wp.actAdd)} · olahraga +${num(wp.exAdd)}${wp.hotAdd ? ' · panas +'+num(wp.hotAdd) : ''}</span></div>
    <div class="routine-toggle" style="padding:0;margin-top:12px">
      <div>
        <div style="font-size:13px;font-weight:600">Cuaca panas / banyak keringat</div>
        <div style="font-size:11.5px;color:var(--ink-3)">Menambah target ±400 ml</div>
      </div>
      <button class="switch ${hotOn ? 'on' : ''}" data-act="water-hot" aria-pressed="${hotOn}" aria-label="Aktifkan tambahan air cuaca panas"><i></i></button>
    </div>
    <button class="btn block ghost sm" style="margin-top:12px" data-act="water-ref">Lihat rincian &amp; rujukan</button>`;

  const bodyPuasa = `
    <div class="kv"><span class="kv-k">Total sesi</span><span class="kv-v">${fs.sessions} sesi</span></div>
    <div class="kv"><span class="kv-k">Total durasi</span><span class="kv-v">${num(fs.totalH,1)} jam</span></div>
    <div class="kv"><span class="kv-k">Rata-rata</span><span class="kv-v">${num(fs.avgH,1)} jam</span></div>
    <div class="kv"><span class="kv-k">Terlama</span><span class="kv-v">${num(fs.longestH,1)} jam</span></div>
    <div class="kv"><span class="kv-k">7 hari terakhir</span><span class="kv-v">${num(fs.weekH,1)} jam</span></div>
    <div class="kv"><span class="kv-k">Streak</span><span class="kv-v">${fs.streak} hari</span></div>
    <div class="note info" style="margin-top:10px">Semua sesi bisa dilihat &amp; dihapus di tab <b>Diet</b>.</div>`;

  const bodyData = `
    <p style="font-size:12.5px;color:var(--ink-2);line-height:1.5;margin-bottom:12px">
      Data hanya tersimpan di HP ini. iOS bisa menghapus data situs yang lama tidak dibuka — <b>backup rutin</b> agar aman.
    </p>
    <button class="btn block ghost sm" data-act="export" style="margin-bottom:8px">${Ic('unduh',19)} Ekspor data (JSON)</button>
    <button class="btn block ghost sm" data-act="import" style="margin-bottom:8px">${Ic('unggah',19)} Impor dari file</button>
    <button class="btn block ghost sm" data-act="export-ics" style="margin-bottom:8px">${Ic('jadwal',19)} Ekspor agenda ke Kalender (.ics)</button>
    <button class="btn block ghost sm" data-act="report-open" style="margin-bottom:8px">${Ic('rencana',19)} Laporan bulanan — cetak / PDF</button>
    <button class="btn block danger sm" data-act="reset">${Ic('hapus',19)} Hapus semua data</button>
    <input type="file" id="importFile" accept="application/json,.json" hidden>`;

  const bodyTentang = `
    <div class="kv"><span class="kv-k">Versi aplikasi</span><span class="kv-v">${appVer ? 'v' + esc(appVer) : '—'}</span></div>
    <div class="kv"><span class="kv-k">Mode offline</span><span class="kv-v">Ya</span></div>
    <div class="kv"><span class="kv-k">Database makanan</span><span class="kv-v">${window.FOODS.length} item</span></div>
    <div class="kv"><span class="kv-k">Rencana diet</span><span class="kv-v">${window.DIET_PLANS.length} varian</span></div>
    <div class="kv"><span class="kv-k">Rutinitas aktif</span><span class="kv-v">${Store.getRoutines().filter(r => r.active).length} rutin</span></div>
    ${alreadyInstalled
      ? '<div class="note info" style="margin-top:12px">SYLA sudah terpasang di layar utama perangkat ini.</div>'
      : `<button class="btn block soft sm" style="margin-top:12px" data-act="app-install">${Ic('unduh',18)} Pasang aplikasi ke layar utama</button>`}
    <button class="btn block ghost sm" style="margin-top:8px" data-act="app-update">${Ic('ulang',18)} Cek pembaruan</button>
    <div class="field-hint" style="margin-top:8px">Aplikasi juga memperbarui diri otomatis saat internet aktif. Tombol di atas untuk memeriksa sekarang.</div>
    <div class="note warn" style="margin-top:12px">
      Alat bantu, bukan pengganti nasihat medis. Hentikan diet &amp; konsultasi bila pusing berat, rambut rontok, atau haid berhenti.
    </div>`;

  const bodyKeamanan = lockOn ? `
    <div class="kv"><span class="kv-k">Kunci PIN</span><span class="kv-v" style="color:var(--teal)">Aktif</span></div>
    <div class="kv"><span class="kv-k">Kunci otomatis</span><span class="kv-v">${esc(lockTimeoutLabel(lockCfg.timeout))}</span></div>
    <div class="btn-row" style="margin-top:12px">
      <button class="btn sm" data-act="lock-now">${Ic('kunci',16)} Kunci sekarang</button>
      <button class="btn sm ghost" data-act="lock-change">${Ic('ubah',15)} Ubah PIN</button>
      <button class="btn sm ghost" data-act="lock-timeout">${Ic('timer',15)} Waktu kunci</button>
    </div>
    <button class="btn block ghost sm" style="margin-top:8px;color:var(--red)" data-act="lock-disable">Matikan kunci PIN</button>
    <div class="field-hint" style="margin-top:10px">PIN hanya berlaku di perangkat ini dan tidak ikut sinkron ke akun. Saat aplikasi dibuka ulang, PIN selalu diminta.</div>` : `
    <p style="font-size:12.5px;color:var(--ink-2);line-height:1.6;margin-bottom:12px">
      Kunci aplikasi dengan PIN 4–6 angka supaya catatan pribadi (keuangan, siklus, jurnal) tidak bisa dibuka orang lain yang memegang HP-mu.
    </p>
    <button class="btn block soft sm" data-act="lock-setup">${Ic('kunci',18)} Aktifkan kunci PIN</button>
    <div class="field-hint" style="margin-top:10px">PIN hanya tersimpan di perangkat ini dan tidak ikut sinkron ke akun. Kamu akan mendapat kode pemulihan satu kali saat mengaktifkannya.</div>`;

  const themeVal = (() => { try { return Store.getTheme() || 'light'; } catch(_){ return 'light'; } })();
  const themeLabel = themeVal === 'dark' ? 'Gelap · nyaman di malam hari'
    : themeVal === 'auto' ? 'Ikut sistem HP'
    : 'Terang (default)';
  const bodyTampilan = `
    <div class="seg-row" role="radiogroup" aria-label="Tema tampilan">
      <button type="button" class="seg${themeVal === 'light' ? ' on' : ''}" data-act="set-theme" data-theme="light" aria-pressed="${themeVal === 'light'}">Terang</button>
      <button type="button" class="seg${themeVal === 'dark' ? ' on' : ''}" data-act="set-theme" data-theme="dark" aria-pressed="${themeVal === 'dark'}">Gelap</button>
      <button type="button" class="seg${themeVal === 'auto' ? ' on' : ''}" data-act="set-theme" data-theme="auto" aria-pressed="${themeVal === 'auto'}">Ikut sistem</button>
    </div>
    <div class="field-hint" style="margin-top:12px">Gelap nyaman di malam hari &amp; lebih hemat baterai (layar OLED). "Ikut sistem" otomatis menyesuaikan tema HP-mu.</div>`;

  return `
    <div class="card">
      <div style="display:flex;align-items:center;gap:14px;margin-bottom:6px">
        <div class="avatar profile-ava" style="width:56px;height:56px">${profPh
          ? `<img src="${esc(profPh)}" alt="Foto profil">`
          : Ic(prof.sex === 'male' ? 'pria' : prof.sex === 'female' ? 'wanita' : 'profil',42)}</div>
        <div style="flex:1;min-width:0">
          <div style="font-size:18px;font-weight:700;letter-spacing:-.4px">${esc(prof.name)}</div>
          <div style="font-size:12.5px;color:var(--ink-3)">${prof.age} th · ${num(prof.height,0)} cm · ${num(p.weight,1)} kg</div>
        </div>
        <button class="btn sm ghost" data-act="edit-profile">${Ic('ubah',15)} Ubah</button>
      </div>
      <div class="kv"><span class="kv-k">BMR (Mifflin–St Jeor)</span><span class="kv-v">${num(b)} <small>kkal</small></span></div>
      <div class="kv"><span class="kv-k">TDEE (aktivitas)</span><span class="kv-v">${num(t)} <small>kkal</small></span></div>
      <div class="kv"><span class="kv-k">Target kalori</span><span class="kv-v" style="color:var(--brand)">${num(base)} <small>kkal</small></span></div>
      <div class="kv"><span class="kv-k">BMI</span><span class="kv-v">${num(bmiV,1)} <small>${Engine.bmiClass(bmiV).label}</small></span></div>
      <div class="kv"><span class="kv-k">Makro</span><span class="kv-v">P ${num(mt.proteinG)} · K ${num(mt.carbG)} · L ${num(mt.fatG)}</span></div>
      <div class="kv"><span class="kv-k">Tidur</span><span class="kv-v">${esc(prof.sleepStart||'23:00')} – ${esc(prof.sleepEnd||'06:00')}</span></div>
      ${ct.surplus ? `<div class="kv"><span class="kv-k">Mode</span><span class="kv-v" style="color:var(--blue)">Menaikkan berat (surplus ${num(ct.target - ct.maintenance)} kkal)</span></div>` : ct.maintain ? `<div class="kv"><span class="kv-k">Mode</span><span class="kv-v" style="color:var(--brand)">Menjaga berat</span></div>` : `<div class="kv"><span class="kv-k">Defisit harian</span><span class="kv-v" style="color:var(--brand)">${num(ct.deficit)} kkal</span></div>`}
    </div>

    <div class="section-label">Pengaturan</div>
    <div class="card card-tight acc-list">
      ${aturAcc('tampilan', 'cermin', 'var(--violet-soft)', 'Tampilan', themeLabel, bodyTampilan)}
      ${aturAcc('rencana', 'rencana', 'var(--brand-soft)', 'Rencana diet', `${esc(plan.name)} · ${plan.fasting ? (plan.fasting.label || 'puasa') : plan.fasting52 ? 'puasa 5:2' : 'defisit ' + num(plan.deficit) + ' kkal'}`, bodyRencana)}
      ${aturAcc('preferensi', 'target', 'var(--blue-soft)', 'Preferensi', `${esc(Engine.ACTIVITY_LABEL[prof.activity])} · target ${num(p.targetWeight,1)} kg`, bodyPreferensi)}
      ${aturAcc('ibadah', 'catatan', 'var(--teal-soft)', 'Fitur ibadah', muslimOn ? 'Aktif · jadwal sholat, kiblat, Al-Qur\'an' : 'Nonaktif · fitur Islam disembunyikan', bodyIbadah)}
      ${aturAcc('air', 'air', 'var(--blue-soft)', 'Target air minum', `${num(wp.total)} ml · ${wp.glasses} gelas`, bodyAir)}
      ${aturAcc('puasa', 'puasa', 'var(--amber-soft, var(--brand-soft))', 'Ringkasan puasa', `${fs.sessions} sesi · ${num(fs.totalH,1)} jam`, bodyPuasa)}
      ${aturAcc('akun', 'profil', 'var(--brand-soft)', 'Akun', esc(acc.sub), accountBody())}
      ${aturAcc('keamanan', 'kunci', 'var(--violet-soft)', 'Keamanan', lockOn ? 'PIN aktif · kunci otomatis ' + esc(lockTimeoutLabel(lockCfg.timeout)) : 'Kunci aplikasi dengan PIN', bodyKeamanan)}
      ${aturAcc('data', 'unduh', 'var(--blue-soft)', 'Data &amp; cadangan', 'Ekspor, impor, kalender, hapus data', bodyData)}
      ${aturAcc('tentang', 'catatan', 'var(--bg-2)', 'Tentang', appVer ? 'Versi v' + esc(appVer) + ' · pasang & cek pembaruan' : 'Pasang aplikasi & cek pembaruan', bodyTentang)}
    </div>

    ${muslimOn ? `
    <div class="section-label">Ibadah</div>
    <div class="card card-tight">
      <div class="list">
        <button class="li" data-act="prayer-settings" style="width:100%;text-align:left">
          <div class="avatar" style="width:38px;height:38px;background:var(--teal-soft)">${Ic('jam',22)}</div>
          <div class="li-main">
            <div class="li-title">Jadwal sholat</div>
            <div class="li-sub">${esc(Places.placeName(prayerCfg().city))} · ${esc(Prayer.METHODS[prayerCfg().method].label)}</div>
          </div>
          <span class="row-arrow">${Glyph('chevron',18)}</span>
        </button>
      </div>
      <div class="field-hint">Jadwal sholat memakai koordinat kotamu dan dihitung di HP — tanpa internet. Aplikasi ini tanpa iklan.</div>
    </div>` : ''}

    <div class="section-label">Masukan</div>
    <div class="card card-tight">
      <div class="list">
        <button class="li" data-act="open-feedback" style="width:100%;text-align:left">
          <div class="avatar" style="width:38px;height:38px;background:var(--blue-soft)">${Ic('catatan',22)}</div>
          <div class="li-main">
            <div class="li-title">Kritik &amp; saran</div>
            <div class="li-sub">Masukanmu dibaca langsung oleh developer</div>
          </div>
          <span class="row-arrow">${Glyph('chevron',18)}</span>
        </button>
        <button class="li" data-act="open-myfeedback" style="width:100%;text-align:left">
          <div class="avatar" style="width:38px;height:38px;background:var(--teal-soft)">${Ic('centang',22)}</div>
          <div class="li-main">
            <div class="li-title">Masukan saya</div>
            <div class="li-sub">Lihat status &amp; balasan</div>
          </div>
          <span class="row-arrow">${Glyph('chevron',18)}</span>
        </button>
        <button class="li" data-act="app-update" style="width:100%;text-align:left">
          <div class="avatar" style="width:38px;height:38px;background:var(--blue-soft)">${Ic('ulang',22)}</div>
          <div class="li-main">
            <div class="li-title">Cek pembaruan aplikasi</div>
            <div class="li-sub">${appVer ? 'Versi terpasang: v' + esc(appVer) : 'Periksa versi terbaru'}</div>
          </div>
          <span class="row-arrow">${Glyph('chevron',18)}</span>
        </button>
      </div>
    </div>

    <p style="text-align:center;font-size:11.5px;color:var(--ink-3);line-height:1.6;margin:18px 0 6px">
      Semua data tersimpan lokal di HP-mu.<br>Tanpa akun, tanpa server, bisa dipakai offline.
    </p>
  `;
}

/* ======================================================================
   HALAMAN: JADWAL
   ====================================================================== */

let calMonth = null;        /* { y, m } bulan yang ditampilkan */
let calSel = null;          /* tanggal terpilih 'YYYY-MM-DD' */
let schedMore = false;
let overdueMore = false;    /* daftar "Belum selesai" ditampilkan penuh? */

function calMonthInit(){
  const d = Store.parseKey(calSel || Store.todayKey());
  return { y: d.getFullYear(), m: d.getMonth() };
}
function calCells(y, m){
  const first = new Date(y, m, 1);
  const dow = (first.getDay() + 6) % 7;      /* Senin = 0 */
  const start = new Date(y, m, 1 - dow);
  const cells = [];
  for(let i=0;i<42;i++){
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate()+i);
    cells.push({ key: Store.dateKey(d), day: d.getDate(), inMonth: d.getMonth() === m });
  }
  if(cells.slice(35).every(c => !c.inMonth)) cells.length = 35;
  return cells;
}
function cellMeta(key){
  const today = Store.todayKey();
  const ts = key < today ? (Store.state.tasks[key] || []) : Store.previewTasks(key);
  const done = ts.filter(t => t.done).length;
  const d = Store.getDay(key);
  return {
    n: ts.length, done,
    meals: (d && d.meals) ? d.meals.length : 0,
    weight: !!(d && d.weight),
    fast: !!(d && d.fasting),
  };
}
function schedSummary(key){
  const list = tasksFor(key);
  const conv = Sched.conflicts(list);
  const win = { from: (P() && P().sleepEnd) || '06:00', to: (P() && P().sleepStart) || '23:00' };
  const slots = Sched.freeSlots(list, win.from, win.to, 15);
  return { list, conv, win, slots };
}

function taskRow(t, key){
  const c = catMeta(t.cat);
  const clash = Sched.conflicts(tasksFor(key)).some(x => x.a.id === t.id || x.b.id === t.id);
  const overdue = !t.done && t.start && key < Store.todayKey();
  return `
    <div class="agenda ${t.done ? 'done' : ''}" data-task-open="${t.id}" data-task-key="${key}">
      <div class="agenda-time">
        ${t.start
          ? `<b>${t.start}</b><span>${Sched.fromMin(Sched.toMin(t.start) + t.dur)}</span>`
          : `<b class="notime">—</b><span>tanpa jam</span>`}
      </div>
      <div class="agenda-rail"><i></i></div>
      <div class="agenda-main">
        <div class="agenda-title">${esc(t.title)}</div>
        <div class="agenda-sub">
          <span>${Ic(c.icon,15)} ${Sched.fmtDur(t.dur)}</span>
          ${t.reminder != null ? `<span>·</span><span class="remind">${Ic('lonceng',13)} ${t.reminder === 0 ? 'tepat waktu' : t.reminder + ' mnt'}</span>` : ''}
          ${t.routineId ? '<span>·</span><span class="tag-routine">rutin</span>' : ''}
          ${clash ? '<span>·</span><span class="tag-clash">bentrok</span>' : ''}
          ${overdue ? '<span>·</span><span class="tag-clash">terlewat</span>' : ''}
        </div>
        ${t.note ? `<div class="agenda-note">${esc(t.note)}</div>` : ''}
      </div>
      <button class="check ${t.done ? 'on' : ''}" data-task-done="${t.id}" data-task-key="${key}" aria-label="${t.done ? 'Tandai belum selesai' : 'Tandai selesai'}"></button>
    </div>`;
}

/* ---------- Kartu notifikasi agenda ---------- */
function taskNotifyCard(){
  if(!window.Notify) return '';
  const on = !!Store.getSettings().notifyTasks;
  const st = Notify.status();
  return `
    <div class="card card-tight">
      <div class="card-head" style="margin-bottom:2px">
        <div class="card-title">${Ic('lonceng',16)} Notifikasi agenda</div>
        <button class="switch ${on && st.ok ? 'on' : ''}" data-act="task-notify" aria-pressed="${on && st.ok}" aria-label="Aktifkan notifikasi agenda"><i></i></button>
      </div>
      <div class="card-sub" style="margin-top:6px">
        ${st.ok
          ? (on
              ? 'Aktif — agenda berjam yang belum selesai diingatkan sesuai pengingatnya (mis. 10 menit sebelum). Muncul selama aplikasi terbuka.'
              : 'Mati — ketuk sakelar untuk mengingatkan agenda hari ini yang punya pengingat.')
          : esc(st.text)}
      </div>
    </div>`;
}

/* Ganti status sakelar notifikasi agenda + minta izin bila belum. */
function toggleTaskNotify(){
  const cur = !!Store.getSettings().notifyTasks;
  if(!cur){
    const st = Notify.status();
    if(!st.ok){
      toast(st.text);
      if(st.code === 'prompt'){
        Notify.request().then(res => {
          if(res === 'granted'){
            Store.setSetting('notifyTasks', true);
            render();
            toast('Notifikasi agenda aktif');
          } else {
            toast('Izin notifikasi tidak diberikan');
          }
        });
      }
      return;
    }
    Store.setSetting('notifyTasks', true);
  } else {
    Store.setSetting('notifyTasks', false);
    Notify.clear('task|');
  }
  render();
  toast(!cur ? 'Notifikasi agenda aktif' : 'Notifikasi agenda dimatikan');
}

/* Jadwalkan pengingat agenda hari ini yang punya jam & pengingat.
   Dijalankan tiap render; hanya agenda dalam 6 jam ke depan yang muat
   di timer Notify.scheduleAt. */
function scheduleTaskNotify(){
  if(!window.Notify) return;
  Notify.clear('task|');
  const s = Store.getSettings();
  if(!s.notifyTasks) return;
  if(Notify.permission() !== 'granted') return;
  const key = Store.todayKey();
  const now = minutesNow();
  tasksFor(key).forEach(t => {
    if(t.done || !t.start || t.reminder == null) return;
    const stMin = Sched.toMin(t.start);
    if(stMin == null) return;
    const rem = Math.max(0, +t.reminder || 0);
    const ms = (stMin - rem - now) * 60000;
    if(ms < 0 || ms > 6 * 3600000) return;
    const body = rem > 0
      ? 'Mulai ' + t.start + ' · ' + rem + ' menit lagi. ' + (t.note || '')
      : 'Mulai sekarang pukul ' + t.start + '. ' + (t.note || '');
    Notify.scheduleAt('task|' + key + '|' + t.id + '|' + rem, ms, 'Agenda: ' + t.title, body.trim(), 'task-' + t.id);
  });
}

/* ---------- Tugas terlambat (14 hari terakhir) ---------- */

function overdueList(){
  const out = [];
  for(let i = 1; i <= 14; i++){
    const d = new Date();
    d.setDate(d.getDate() - i);
    const k = Store.dateKey(d);
    Store.sortTasks(Store.state.tasks[k] || []).forEach(t => {
      if(!t.done) out.push({ key:k, task:t });
    });
  }
  return out;
}

function overdueCard(){
  const list = overdueList();
  if(!list.length) return '';
  const shown = overdueMore ? list : list.slice(0, 5);
  return `
    <div class="card">
      <div class="card-head" style="margin-bottom:4px">
        <div>
          <div class="card-title">${Ic('peringatan',16)} Belum selesai</div>
          <div class="card-sub">Tugas tertinggal dari 14 hari terakhir</div>
        </div>
        <span class="ov-tag">${list.length} tugas</span>
      </div>
      <div>
        ${shown.map(({ key, task }) => {
          const c = catMeta(task.cat);
          return `<div class="ov-item">
            <button class="check" data-task-done="${task.id}" data-task-key="${key}" aria-label="Tandai ${esc(task.title)} selesai"></button>
            <div class="ov-main" data-task-open="${task.id}" data-task-key="${key}" style="cursor:pointer">
              <div class="ov-title">${esc(task.title)}</div>
              <div class="ov-sub">${Ic(c.icon,13)} ${dayDiffLabel(key)} · ${fmtShort(key)}${task.start ? ' · ' + task.start : ''}${task.start ? '' : ' · tanpa jam'}</div>
            </div>
          </div>`;
        }).join('')}
      </div>
      ${list.length > 5 ? `<button class="btn block ghost sm" style="margin-top:8px" data-act="overdue-more">
        ${overdueMore ? 'Ringkas daftar' : 'Lihat ' + (list.length - 5) + ' tugas lagi'}
      </button>` : ''}
      <div class="field-hint" style="margin-top:8px">Tugas yang sudah terlambat tidak pindah sendiri. Ketuk untuk membuka & mengganti tanggalnya, atau centang bila sudah dikerjakan.</div>
    </div>`;
}

/* ---------- Statistik penyelesaian tugas (7 hari terakhir) ---------- */

function taskStatsData(){
  const days = Store.lastNDays(14);
  const fold = ks => ks.map(k => {
    const list = Store.state.tasks[k] || [];
    return { key:k, total:list.length, done:list.filter(t => t.done).length };
  });
  const cur = fold(days.slice(7));
  const prev = fold(days.slice(0, 7));
  const ct = cur.reduce((a, b) => a + b.total, 0);
  const cd = cur.reduce((a, b) => a + b.done, 0);
  const pt = prev.reduce((a, b) => a + b.total, 0);
  const pd = prev.reduce((a, b) => a + b.done, 0);
  return {
    cur, ct, cd, prevTotal: pt, prevDone: pd,
    rate: ct ? Math.round(cd / ct * 100) : 0,
    prevRate: pt ? Math.round(pd / pt * 100) : null,
  };
}

function taskStatsCard(){
  const s = taskStatsData();
  if(!s.ct) return '';
  const maxTotal = Math.max(1, ...s.cur.map(c => c.total));
  const delta = s.prevRate == null ? null : s.rate - s.prevRate;
  const bars = s.cur.map(c => {
    const d = Store.parseKey(c.key);
    const h = c.total ? Math.max(8, Math.round(c.total / maxTotal * 46)) : 3;
    return `<div class="ts-col ${c.total && c.done === c.total ? 'done' : ''}" title="${fmtShort(c.key)}: ${c.done}/${c.total} selesai">
      <i style="height:${h}px"></i>
      <b>${c.done}</b>
      <span>${HARI[d.getDay()]}</span>
    </div>`;
  }).join('');
  const deltaTxt = delta == null ? '—' : ((delta >= 0 ? '+' : '−') + Math.abs(delta) + '%');
  return `
    <div class="card">
      <div class="card-head" style="margin-bottom:10px">
        <div>
          <div class="card-title">${Ic('grafik',16)} Penyelesaian tugas</div>
          <div class="card-sub">7 hari terakhir${s.prevTotal ? ' · minggu sebelumnya ' + s.prevRate + '%' : ''}</div>
        </div>
      </div>
      <div class="ts-grid">
        <div class="ts-cell"><b>${s.ct}</b><span>Tugas</span></div>
        <div class="ts-cell"><b>${s.cd}</b><span>Selesai</span></div>
        <div class="ts-cell"><b>${s.rate}%</b><span>Tingkat</span></div>
        <div class="ts-cell"><b>${deltaTxt}</b><span>vs minggu lalu</span></div>
      </div>
      <div class="ts-bars">${bars}</div>
      <div class="field-hint" style="margin-top:10px">Angka di bawah batang = tugas selesai hari itu; tinggi batang = jumlah tugas. Batang hijau berarti semua tugas hari itu selesai.</div>
    </div>`;
}

/* ---------- Daftar belanja ---------- */

const SHOP_CATS = [
  { id:'bahan',     name:'Bahan masak',    icon:'sayur' },
  { id:'dapur',     name:'Perlengkapan',   icon:'piring' },
  { id:'sehat',     name:'Kesehatan',      icon:'air' },
  { id:'perawatan', name:'Perawatan diri', icon:'skincare' },
  { id:'lain',      name:'Lainnya',        icon:'pin' },
];
function shopCat(id){
  return SHOP_CATS.find(c => c.id === id) || SHOP_CATS[SHOP_CATS.length - 1];
}

function shoppingRow(s){
  const c = shopCat(s.cat);
  return `
    <div class="shop-row ${s.checked ? 'done' : ''}">
      <button class="shop-check ${s.checked ? 'on' : ''}" data-sho-check="${s.id}" aria-label="${s.checked ? 'Tandai belum dibeli' : 'Tandai sudah dibeli'}: ${esc(s.name)}"></button>
      <div class="shop-main" data-sho-open="${s.id}" style="cursor:pointer">
        <div class="shop-title">${esc(s.name)}</div>
        <div class="shop-sub">${s.qty ? esc(s.qty) : '1 item'}${s.note ? ' · ' + esc(s.note) : ''}</div>
        <span class="shop-tag">${Ic(c.icon,12)} ${esc(c.name)}</span>
      </div>
      <button class="icon-btn" data-sho-del="${s.id}" aria-label="Hapus ${esc(s.name)} dari daftar belanja" style="width:32px;height:32px;box-shadow:none;background:transparent;border:none;color:var(--ink-3)">${Glyph('close',15)}</button>
    </div>`;
}

function shoppingCard(){
  const { open, done } = Store.getShopping();
  const total = open.length + done.length;
  return `
    <div class="card">
      <div class="card-head" style="margin-bottom:2px">
        <div>
          <div class="card-title">${Ic('belanja',16)} Daftar belanja</div>
          <div class="card-sub">${total ? done.length + ' dari ' + total + ' sudah dibeli' : 'Bahan & keperluan yang mau dibeli'}</div>
        </div>
        <button class="btn sm soft" data-act="sho-add">${Glyph('plus',14)} Item</button>
      </div>
      ${total ? `
        <div class="shop-list">
          ${open.length ? open.map(shoppingRow).join('') : `<div class="shop-empty"><div class="e">Semua sudah dibeli ${Ic('centang',14)}</div></div>`}
        </div>
        ${done.length ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 0 2px">
            <div class="section-label" style="margin:0">Sudah dibeli · ${done.length}</div>
            <button class="btn sm ghost" data-act="sho-clear-done" style="height:28px;padding:0 10px;font-size:11px">Bersihkan</button>
          </div>
          <div class="shop-list">${done.map(shoppingRow).join('')}</div>
        ` : ''}
      ` : `
        <div class="shop-empty">
          ${Ic('belanja',34)}
          <div class="e">Belum ada item. Tambahkan bahan yang mau dibeli.</div>
        </div>
      `}
    </div>`;
}

let shopCtx = { id:null };

function openShoppingSheet(id){
  const item = id ? Store.getShopping().all.find(s => s.id === id) : null;
  shopCtx = { id: id || null };
  const cat = item ? item.cat : 'bahan';
  openSheet(item ? 'Ubah item belanja' : 'Tambah item belanja',
    'Daftar belanja berlaku untuk semua hari — centang begitu sudah dibeli.', `
    <div class="field">
      <label class="field-label">Nama barang</label>
      <input class="input" id="shoName" maxlength="64" placeholder="mis. Telur, sabun cuci piring" value="${esc(item ? item.name : '')}" autocomplete="off">
    </div>
    <div class="field">
      <label class="field-label">Kategori</label>
      <div class="chips" id="shoCats" style="margin:0 -18px;padding:2px 18px 5px">
        ${SHOP_CATS.map(c => `<button type="button" class="chip ${cat === c.id ? 'on' : ''}" data-sho-cat="${c.id}">${Ic(c.icon,17)} ${esc(c.name)}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Jumlah <span style="font-weight:600;color:var(--ink-3)">(opsional)</span></label>
      <input class="input" id="shoQty" maxlength="20" placeholder="mis. 1 kg, 2 bungkus" value="${esc(item ? item.qty : '')}" autocomplete="off">
    </div>
    <div class="field">
      <label class="field-label">Catatan <span style="font-weight:600;color:var(--ink-3)">(opsional)</span></label>
      <input class="input" id="shoNote" maxlength="200" placeholder="mis. merek X, yang lagi diskon" value="${esc(item ? item.note : '')}" autocomplete="off">
    </div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-save-sho="${item ? item.id : ''}">Simpan</button>
    </div>
    ${item ? `<button class="btn block danger sm" style="margin-top:9px" data-del-sho="${item.id}">Hapus item ini</button>` : ''}
  `);
}

function saveShoppingSheet(id){
  const nameEl = $('#shoName');
  const name = nameEl ? nameEl.value.trim() : '';
  if(!name){ toast('Nama barang belum diisi'); if(nameEl) nameEl.focus(); return; }
  const catEl = $('#shoCats .chip.on');
  const payload = {
    name,
    cat: catEl ? catEl.dataset.shoCat : 'lain',
    qty: (($('#shoQty') && $('#shoQty').value) || '').trim(),
    note: (($('#shoNote') && $('#shoNote').value) || '').trim(),
  };
  if(id){
    const r = Store.updateShoppingItem(id, payload);
    if(!r){ toast('Item tidak ditemukan'); return; }
    toast('Item belanja diperbarui');
  } else {
    Store.addShoppingItem(payload);
    toast(name + ' masuk daftar belanja');
  }
  closeSheet();
  render();
}

/* ---------- Garis waktu harian (blok warna per kategori) ---------- */

function tlWin(){
  const p = P() || {};
  let from = Sched.toMin(p.sleepEnd);
  let to = Sched.toMin(p.sleepStart);
  if(from == null) from = 6 * 60;
  if(to == null) to = 22 * 60;
  if(to === from) to = 1440;            /* jendela aneh: pakai sehari penuh */
  return { from, to };
}

/* Potongan tugas di dalam jendela bangun. Jendela bisa melewati tengah
   malam (mis. 22:00–06:00), jadi tugas dini hari digeser +24 jam. */
function tlSegs(key){
  const { from, to } = tlWin();
  const winEnd = to > from ? to : to + 1440;
  const winLen = winEnd - from;
  const segs = [];
  tasksFor(key).forEach(t => {
    if(!t.start) return;
    let s = Sched.toMin(t.start);
    if(s == null) return;
    const dur = Math.max(5, t.dur || 30);
    if(s < from) s += 1440;
    const e = s + dur;
    if(s >= winEnd) return;
    const cs = Math.max(from, s), ce = Math.min(winEnd, e);
    if(ce - cs <= 0) return;
    segs.push({
      t, start: cs, end: ce,
      left: (cs - from) / winLen * 100,
      width: Math.max(1.4, (ce - cs) / winLen * 100),
    });
  });
  return { segs, from, to, winEnd, winLen };
}

function tlColor(cat){
  const m = { blue:'tl-c-blue', violet:'tl-c-violet', amber:'tl-c-amber', green:'tl-c-green' };
  return m[catMeta(cat).color] || 'tl-c-blue';
}

function dayTimelineCard(key){
  if(!key) return '';
  const win = tlSegs(key);
  const { segs, from, winEnd, winLen } = win;
  if(!segs.length) return '';
  const list = segs.slice().sort((a, b) => a.start - b.start);

  /* Penanda "sekarang" hanya untuk tanggal hari ini dan bila masih di dalam jendela. */
  let nowMark = '';
  if(key === Store.todayKey()){
    let n = minutesNow();
    if(n < from) n += 1440;
    if(n >= from && n <= winEnd){
      nowMark = `<span class="tl-now" style="left:${clamp((n - from) / winLen * 100, 0, 100).toFixed(2)}%"></span>`;
    }
  }

  const rows = list.map(s => `
    <div class="tl-row ${s.t.done ? 'done' : ''}" data-task-open="${s.t.id}" data-task-key="${key}" style="cursor:pointer">
      <span class="tl-rbar ${tlColor(s.t.cat)}"></span>
      <span class="tl-rtime">${Sched.fromMin(s.start)}–${Sched.fromMin(s.end)}</span>
      <span class="tl-rtitle">${esc(s.t.title)}</span>
      <span class="tl-rdur">${Sched.fmtDur(s.end - s.start)}</span>
    </div>`).join('');

  return `
    <div class="card">
      <div class="card-head" style="margin-bottom:2px">
        <div>
          <div class="card-title">${Ic('jam',16)} ${key === Store.todayKey() ? 'Garis waktu hari ini' : 'Garis waktu ' + fmtShort(key)}</div>
          <div class="card-sub">Jam bangun ${Sched.fromMin(from)} sampai jam tidur ${Sched.fromMin(winEnd)}</div>
        </div>
      </div>
      <div class="tl-wrap">
        <div class="tl-times"><span>${Sched.fromMin(from)}</span><span>${Sched.fromMin((from + winEnd) / 2)}</span><span>${Sched.fromMin(winEnd)}</span></div>
        <div class="tl-track">
          ${segs.map(s => `<span class="tl-seg ${tlColor(s.t.cat)} ${s.t.done ? 'done' : ''}" style="left:${s.left.toFixed(2)}%;width:${s.width.toFixed(2)}%" title="${esc(s.t.title)} — ${Sched.fromMin(s.start)}–${Sched.fromMin(s.end)}"><b>${s.width >= 8 ? esc(s.t.title) : ''}</b></span>`).join('')}
          ${nowMark}
        </div>
      </div>
      <div class="tl-rows">${rows}</div>
      <div class="field-hint" style="margin-top:9px">Warna blok mengikuti kategori tugas. Ketuk baris untuk membuka atau mengubah agenda.</div>
    </div>`;
}

/* ---------- Kartu pengingat cepat (tab Jadwal) ----------
   Ubin kegiatan sehari-hari (mandi, olahraga, belanja, …).
   Sekali ketuk langsung membuka formulir agenda yang sudah terisi. */
function quickReminderCard(){
  const list = window.QUICK_REMINDERS || [];
  if(!list.length) return '';
  return `
    <div class="card quick-card">
      <div class="card-head" style="margin-bottom:2px">
        <div>
          <div class="card-title">Pengingat cepat</div>
          <div class="card-sub">Ketuk, isian agenda langsung terisi</div>
        </div>
      </div>
      <div class="quick-grid">
        ${list.map((q, i) => `
          <button type="button" class="quick-tile tone-${esc(q.tone || 'brand')}" data-act="quick-task" data-qi="${i}" aria-label="Tambah pengingat ${esc(q.title)}">
            <span class="quick-ic">${Ic(q.icon || 'pin', 27)}</span>
            <span class="quick-t">${esc(q.title)}</span>
            <span class="quick-s">${q.dur} mnt</span>
          </button>`).join('')}
      </div>
    </div>

    <div style="height:6px"></div>
  `;
}

function viewJadwal(){
  const p = P();
  if(!calMonth) calMonth = calMonthInit();
  if(!calSel) calSel = Store.todayKey();
  const cells = calCells(calMonth.y, calMonth.m);
  const { list, conv, slots } = schedSummary(calSel);
  const today = Store.todayKey();

  const doneCount = list.filter(t => t.done).length;
  const totalMin = list.reduce((a,t) => a + (t.dur||0), 0);
  const shown = schedMore ? list : list.slice(0, 5);

  const isThisMonth = calMonth.y === new Date().getFullYear() && calMonth.m === new Date().getMonth();

  const secs = [
    { id:'agenda', label:'Agenda', icon:'checklist', html: `
      ${dayTimelineCard(calSel)}

      <div class="card">
        <div class="card-head" style="margin-bottom:8px">
          <div>
            <div class="card-title">${dayDiffLabel(calSel)}</div>
            <div class="card-sub">${fmtLong(calSel)}</div>
          </div>
          <button class="btn sm" data-act="add-task">${Glyph('plus',16)} Tugas</button>
        </div>

        ${list.length ? `
          <div class="agenda-sum">
            <span><b>${doneCount}</b>/${list.length} selesai</span>
            <span>·</span>
            <span>total ${Sched.fmtDur(totalMin)}</span>
          </div>` : ''}

        ${conv.length ? `<div class="note warn" style="margin:10px 0 4px;display:flex;gap:7px;align-items:flex-start">
          ${Ic('peringatan',19)} <span><b>${conv.length} jadwal bertabrakan.</b> Geser salah satunya supaya tidak dobel waktu.</span>
        </div>` : ''}

        <div class="agenda-list">
          ${shown.length ? shown.map(t => taskRow(t, calSel)).join('') : `<div class="empty" style="padding:20px 14px">
            <div class="empty-emoji">${Ic('jadwal',40)}</div>
            <div class="empty-t">Belum ada agenda</div>
            <div class="empty-s">Tambahkan tugas, atau aktifkan rutinitas harianmu di bawah.</div>
          </div>`}
        </div>

        ${list.length > 5 ? `<button class="btn block ghost sm" style="margin-top:8px" data-act="sched-more">
          ${schedMore ? 'Ringkas daftar' : 'Lihat semua ' + list.length + ' agenda'}
        </button>` : ''}

        <div class="btn-row" style="margin-top:12px">
          <button class="btn sm soft" data-act="check-slot">${Glyph('check',16)} Cek senggang</button>
          <button class="btn sm ghost" data-act="export-ics">${Ic('jadwal',17)} Ke Kalender</button>
        </div>
      </div>

      ${overdueCard()}` },
    { id:'ingat', label:'Ingat', icon:'lonceng', html: `${quickReminderCard()}${taskNotifyCard()}` },
    { id:'senggang', label:'Senggang', icon:'timer', html: `
      <div class="card">
        <div class="card-head" style="margin-bottom:6px">
          <div class="card-title">Waktu senggang</div>
          <div class="card-sub">di luar jam tidur</div>
        </div>
        ${slots.length ? `
          <div class="slots">
            ${slots.slice(0, 5).map(s => `<div class="slot">
              <div class="slot-time">${s.start} – ${s.end}</div>
              <div class="slot-dur">${Sched.fmtDur(s.minutes)}</div>
            </div>`).join('')}
          </div>
          <div class="field-hint" style="margin-top:8px">Total kosong ${Sched.fmtDur(slots.reduce((a,s) => a + s.minutes, 0))} di antara jam bangun dan jam tidur.</div>
        ` : `<div class="note warn" style="margin-top:0">Tidak ada slot ≥15 menit. Hari ini penuh — pertimbangkan memindahkan agenda.</div>`}
      </div>` },
    { id:'rutinitas', label:'Rutin', icon:'ulang', html: `
      <div class="card card-tight">
        <div class="card-head" style="margin-bottom:6px">
          <div class="card-title">Rutinitas otomatis</div>
          <button class="btn sm ghost" data-act="manage-routines" style="height:30px;padding:0 10px;font-size:12px">Kelola</button>
        </div>
        <div class="card-sub" style="margin-bottom:4px">Muncul otomatis di hari yang dipilih — cuci baju, olahraga, beres-beres.</div>
        <div class="routine-chips">
          ${Store.getRoutines().filter(r => r.active).map(r => `
            <span class="pill plain">${Ic(catMeta(r.cat).icon,16)} ${esc(r.title)} · ${r.days.length === 7 ? 'tiap hari' : r.days.map(d => HARI[d]).join('·')}</span>
          `).join('') || '<span class="card-sub">Belum ada rutinitas aktif.</span>'}
        </div>
        <button class="btn block ghost sm" style="margin-top:12px" data-act="manage-routines">${Ic('checklist',17)} Atur rutinitas</button>
      </div>` },
    { id:'belanja', label:'Belanja', icon:'belanja', html: shoppingCard() },
    { id:'angka', label:'Angka', icon:'grafik', html: taskStatsCard() },
  ];

  return `
    <div class="card cal">
      <div class="cal-head">
        <button class="icon-btn" data-cal-nav="-1" aria-label="Bulan sebelumnya">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <div class="cal-title">
          ${BULAN[calMonth.m]} ${calMonth.y}
          ${isThisMonth ? '' : '<button class="cal-today" data-cal-today="1">Hari ini</button>'}
        </div>
        <button class="icon-btn" data-cal-nav="1" aria-label="Bulan berikutnya">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </button>
      </div>
      <div class="cal-dow">${['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="cal-grid">
        ${cells.map(c => {
          const m = cellMeta(c.key);
          const cls = [
            'cal-cell',
            c.inMonth ? '' : 'out',
            c.key === today ? 'today' : '',
            c.key === calSel ? 'sel' : '',
          ].filter(Boolean).join(' ');
          return `<button class="${cls}" data-cal-day="${c.key}" aria-label="${fmtShort(c.key)}${m.n ? ', ' + m.n + ' agenda' : ''}" ${c.key === calSel ? 'aria-current="date"' : ''}>
            <span class="cal-num">${c.day}</span>
            <span class="cal-dots">
              ${m.n ? `<i class="d-task ${m.done === m.n ? 'done' : ''}"></i>` : ''}
              ${m.meals ? '<i class="d-meal"></i>' : ''}
              ${m.weight ? '<i class="d-weight"></i>' : ''}
              ${m.fast ? '<i class="d-fast"></i>' : ''}
            </span>
          </button>`;
        }).join('')}
      </div>
      <div class="cal-legend">
        <span><i class="d-task"></i>agenda</span>
        <span><i class="d-meal"></i>makan</span>
        <span><i class="d-weight"></i>berat</span>
        <span><i class="d-fast"></i>puasa</span>
      </div>
    </div>

    ${secMenu('jadwal', secs, 'agenda')}

    <div style="height:6px"></div>
  `;
}

/* ---------- Sheet: tambah / ubah tugas ---------- */

let taskCtx = { key:null, id:null };

function openTaskSheet(key, id, preset){
  const existing = id ? (Store.state.tasks[key] || []).find(t => t.id === id) : null;
  const seed = preset
    ? { title:preset.title || '', start:'', dur:preset.dur || 30,
        cat:preset.cat || 'lain', reminder:(preset.reminder === undefined ? 10 : preset.reminder),
        note:preset.note || '' }
    : null;
  const t = existing || seed || { title:'', start:'', dur:30, cat:'lain', reminder:10, note:'' };
  taskCtx = { key: key, id: id || null };

  const now = nowTime();
  const startVal = existing ? (t.start || '') : now;

  openSheet(existing ? 'Ubah agenda' : 'Tambah agenda',
    'Untuk <b>' + fmtLong(key) + '</b>. Isi jam supaya bisa dicek bentrok & masuk Kalender iPhone.', `
    <div class="field">
      <label class="field-label">Nama kegiatan</label>
      <input class="input" id="taskTitle" placeholder="Contoh: Olahraga pagi" value="${esc(t.title)}" autocomplete="off">
    </div>

    <div class="field">
      <label class="field-label">Isi cepat</label>
      <div class="chips" id="taskPresets" style="margin:0 -18px;padding:0 18px">
        ${(window.TASK_PRESETS || []).map((p, i) => `<button type="button" class="chip" data-preset="${i}">${Ic(p.icon || 'pin',17)} ${esc(p.title)}</button>`).join('')}
      </div>
    </div>

    <div class="field">
      <label class="field-label">Kategori</label>
      <div class="chips" id="taskCats" style="margin:0 -18px;padding:0 18px">
        ${window.TASK_CATS.map(c => `<button type="button" class="chip ${t.cat === c.id ? 'on' : ''}" data-task-cat="${c.id}">${Ic(c.icon,17)} ${esc(c.name)}</button>`).join('')}
      </div>
    </div>

    <div class="field">
      <label class="field-label">${Ic('jam',15)} Jam mulai (opsional)</label>
      <div class="input-group">
        <input class="input" id="taskStart" type="time" value="${esc(startVal)}">
        <button class="btn ghost sm" id="taskNoTime" style="flex:0 0 auto;white-space:nowrap">Tanpa jam</button>
      </div>
      <div class="field-hint">Tanpa jam = to-do biasa (tidak dicek bentrok, tidak diekspor ke Kalender).</div>
    </div>

    <div class="field">
      <label class="field-label">Estimasi durasi</label>
      <div class="input-suffix">
        <input class="input" id="taskDur" type="number" inputmode="numeric" value="${t.dur || 30}">
        <span>menit</span>
      </div>
      <div class="chips" id="taskDurChips" style="margin:8px -18px 0;padding:0 18px">
        ${[10,15,20,30,45,60,90].map(v => `<button type="button" class="chip" data-dur="${v}">${v} mnt</button>`).join('')}
      </div>
    </div>

    <div class="field">
      <label class="field-label">${Ic('lonceng',15)} Pengingat</label>
      <select class="select" id="taskRem">
        ${window.REMINDER_OPTIONS.map(o => `<option value="${o.v == null ? 'none' : o.v}" ${String(t.reminder) === String(o.v) ? 'selected' : ''}>${o.label}</option>`).join('')}
      </select>
    </div>

    <div class="field">
      <label class="field-label">Catatan (opsional)</label>
      <input class="input" id="taskNote" value="${esc(t.note)}" placeholder="Contoh: bawa botol minum">
    </div>

    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-save-task="1">${existing ? 'Simpan' : 'Tambahkan'}</button>
    </div>
    ${existing ? '<button class="btn block danger sm" style="margin-top:10px" data-del-task="' + id + '">Hapus agenda</button>' : ''}
  `);

  /* preset isi cepat */
  $$('#taskPresets [data-preset]').forEach(b => b.addEventListener('click', () => {
    const p = window.TASK_PRESETS[+b.dataset.preset];
    if(!p) return;
    $('#taskTitle').value = p.title;
    $('#taskDur').value = p.dur;
    $$('#taskCats .chip').forEach(c => c.classList.toggle('on', c.dataset.taskCat === p.cat));
    $$('#taskPresets .chip').forEach(x => x.classList.toggle('on', x === b));
  }));

  /* Tandai isi cepat yang cocok bila sheet dibuka dari kartu pengingat. */
  if(preset){
    $$('#taskPresets .chip').forEach(x => {
      const p = window.TASK_PRESETS[+x.dataset.preset];
      x.classList.toggle('on', !!(p && p.title === preset.title));
    });
  }

  $$('#taskCats .chip').forEach(b => b.addEventListener('click', () => {
    $$('#taskCats .chip').forEach(x => x.classList.toggle('on', x === b));
  }));

  $$('#taskDurChips [data-dur]').forEach(b => b.addEventListener('click', () => {
    $('#taskDur').value = b.dataset.dur;
  }));

  $('#taskNoTime').addEventListener('click', () => { $('#taskStart').value = ''; });

  /* peringatan bentrok langsung */
  const checkClash = () => {
    const start = $('#taskStart').value;
    if(!start) return;
    const dur = Math.max(5, +$('#taskDur').value || 30);
    const others = tasksFor(key).filter(x => x.id !== id);
    const probe = Store.normalizeTask({ id:'probe', title:'x', start, dur });
    const clash = Sched.conflicts(others.concat([probe]));
    const old = $('#taskClash');
    if(old) old.remove();
    if(clash.length){
      const first = clash.find(c => c.a.id === 'probe' || c.b.id === 'probe') || clash[0];
      const other = first.a.id === 'probe' ? first.b : first.a;
      const div = document.createElement('div');
      div.id = 'taskClash';
      div.className = 'note warn';
      div.innerHTML = Ic('peringatan',19) + ' <span>Bentrok dengan <b>' + esc(other.title) + '</b> (' + other.start + '). Geser jam atau durasi.</span>';
      $('#taskStart').closest('.field').appendChild(div);
    }
  };
  $('#taskStart').addEventListener('change', checkClash);
  $('#taskDur').addEventListener('change', checkClash);
}

function saveTaskSheet(){
  const key = taskCtx.key;
  const title = ($('#taskTitle').value || '').trim();
  if(!title){ toast('Isi nama kegiatan'); return; }
  const start = $('#taskStart').value || null;
  const dur = Math.max(5, Math.min(720, +$('#taskDur').value || 30));
  const catEl = $('#taskCats .chip.on');
  const reminderRaw = $('#taskRem').value;
  const payload = {
    title, start, dur,
    cat: catEl ? catEl.dataset.taskCat : 'lain',
    reminder: reminderRaw === 'none' ? null : +reminderRaw,
    note: ($('#taskNote').value || '').trim(),
  };

  if(taskCtx.id){
    Store.updateTask(key, taskCtx.id, payload);
    closeSheet(); render(); toast('Agenda diperbarui');
  } else {
    Store.addTask(key, payload);
    closeSheet(); render();
    toast('Agenda ditambahkan' + (start ? ' · ' + start : ''));
  }
}

/* ---------- Sheet: cek slot untuk durasi tertentu ---------- */

function openSlotFinder(){
  const p = P();
  const from = p.sleepEnd || '06:00';
  const to = p.sleepStart || '23:00';
  openSheet('Cek waktu senggang', 'Cari slot kosong untuk kegiatan dengan durasi tertentu.', `
    <div class="field">
      <label class="field-label">Durasi kegiatan</label>
      <div class="input-suffix">
        <input class="input" id="slotDur" type="number" inputmode="numeric" value="30">
        <span>menit</span>
      </div>
      <div class="chips" id="slotDurChips" style="margin:8px -18px 0;padding:0 18px">
        ${[10,15,20,30,45,60,90].map(v => `<button type="button" class="chip" data-slotdur="${v}">${v} mnt</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Ingin mulai sekitar (opsional)</label>
      <input class="input" id="slotPref" type="time" value="">
    </div>
    <div class="card card-tight" id="slotResult" style="margin-bottom:14px"></div>
    <div class="field-hint">Jendela aktif diambil dari jam tidur di profil: ${from}–${to}.</div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Tutup</button>
      <button class="btn" data-save-slot="1">Pakai &amp; buat tugas</button>
    </div>
  `);

  let found = null;
  const run = () => {
    const dur = Math.max(5, +$('#slotDur').value || 30);
    const pref = $('#slotPref').value;
    const list = tasksFor(calSel || Store.todayKey());
    found = Sched.findSlot(list, dur, pref, from, to);
    $('#slotResult').innerHTML = found ? `
      <div class="kv"><span class="kv-k">Slot terdekat</span><span class="kv-v" style="color:var(--brand)">${found.start} – ${found.end}</span></div>
      <div class="kv"><span class="kv-k">Tanggal</span><span class="kv-v">${fmtShort(calSel)}</span></div>
      <div class="kv"><span class="kv-k">Durasi</span><span class="kv-v">${Sched.fmtDur(dur)}</span></div>
      <div class="note info" style="margin-top:10px">Slot ini tidak bertabrakan dengan agenda lain.</div>
    ` : `<div class="note warn" style="margin-top:0">Tidak ada slot ${Sched.fmtDur(dur)} di hari ini. Coba durasi lebih pendek atau ganti tanggal.</div>`;
  };
  run();
  $('#slotDur').addEventListener('input', run);
  $('#slotPref').addEventListener('change', run);
  $$('#slotDurChips [data-slotdur]').forEach(b => b.addEventListener('click', () => {
    $('#slotDur').value = b.dataset.slotdur; run();
  }));

  const useBtn = $('[data-save-slot]');
  if(useBtn) useBtn.addEventListener('click', () => {
    if(!found){ toast('Belum ada slot yang cocok'); return; }
    closeSheet();
    openTaskSheet(calSel || Store.todayKey(), null);
    setTimeout(() => {
      const s = $('#taskStart'); if(s) s.value = found.start;
      const d = $('#taskDur'); if(d) d.value = found.minutes;
    }, 60);
  });
}

/* ---------- Sheet: kelola rutinitas ---------- */

function openRoutines(){
  const list = Store.getRoutines();
  openSheet('Rutinitas otomatis', 'Rutinitas disalin ke agenda pada hari yang dipilih. Cocok untuk cuci baju, olahraga, beres-beres.', `
    <button class="btn block soft sm" data-routine-new="1" style="margin-bottom:14px">${Ic('tambah',17)} Rutinitas baru</button>
    <div class="routine-list">
      ${list.length ? list.map(r => `
        <div class="routine-row">
          <div class="avatar" style="width:38px;height:38px">${Ic(catMeta(r.cat).icon,24)}</div>
          <div class="routine-main">
            <div class="routine-title">${esc(r.title)}</div>
            <div class="routine-sub">${r.start} · ${Sched.fmtDur(r.dur)} · ${r.days.length === 7 ? 'tiap hari' : r.days.map(d => HARI[d]).join(', ')}</div>
            <div class="routine-days">${[1,2,3,4,5,6,0].map(d => `<i class="${r.days.includes(d) ? 'on' : ''}">${HARI[d][0]}</i>`).join('')}</div>
          </div>
          <div class="routine-acts">
            <button class="icon-btn" style="width:32px;height:32px" data-routine-edit="${r.id}" aria-label="Ubah">${Ic('ubah',19)}</button>
            <button class="icon-btn" style="width:32px;height:32px" data-routine-del="${r.id}" aria-label="Hapus">${Ic('hapus',19)}</button>
          </div>
        </div>
        <div class="routine-toggle">
          <span class="card-sub">${r.active ? 'Aktif' : 'Nonaktif'}</span>
          <button class="switch ${r.active ? 'on' : ''}" data-routine-active="${r.id}"><i></i></button>
        </div>
      `).join('') : `<div class="empty" style="padding:18px"><div class="empty-emoji">${Ic('checklist',40)}</div><div class="empty-s">Belum ada rutinitas. Tambahkan yang paling sering terlewat.</div></div>`}
    </div>
  `);
}

function openRoutineEdit(id){
  const r = id ? Store.getRoutines().find(x => x.id === id) : null;
  const d = r || { title:'', start:'19:00', dur:30, cat:'diri', days:[0,1,2,3,4,5,6], reminder:10 };

  openSheet(r ? 'Ubah rutinitas' : 'Rutinitas baru', 'Pilih hari dan durasinya. Rutinitas otomatis masuk agenda.', `
    <div class="field">
      <label class="field-label">Nama rutinitas</label>
      <input class="input" id="rtTitle" value="${esc(d.title)}" placeholder="Contoh: Olahraga pagi">
    </div>
    <div class="field">
      <label class="field-label">Kategori</label>
      <div class="chips" id="rtCats" style="margin:0 -18px;padding:0 18px">
        ${window.TASK_CATS.map(c => `<button type="button" class="chip ${d.cat === c.id ? 'on' : ''}" data-rt-cat="${c.id}">${Ic(c.icon,17)} ${esc(c.name)}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">${Ic('jam',15)} Jam mulai</label>
      <input class="input" id="rtStart" type="time" value="${esc(d.start)}">
    </div>
    <div class="field">
      <label class="field-label">Durasi</label>
      <div class="input-suffix">
        <input class="input" id="rtDur" type="number" inputmode="numeric" value="${d.dur}">
        <span>menit</span>
      </div>
    </div>
    <div class="field">
      <label class="field-label">Diulang pada</label>
      <div class="daypick" id="rtDays">
        ${[1,2,3,4,5,6,0].map(v => `<button type="button" class="${d.days.includes(v) ? 'on' : ''}" data-rt-day="${v}">${HARI[v]}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">${Ic('lonceng',15)} Pengingat</label>
      <select class="select" id="rtRem">
        ${window.REMINDER_OPTIONS.map(o => `<option value="${o.v == null ? 'none' : o.v}" ${String(d.reminder) === String(o.v) ? 'selected' : ''}>${o.label}</option>`).join('')}
      </select>
    </div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-save-routine="${id || ''}">${r ? 'Simpan' : 'Tambahkan'}</button>
    </div>
  `);

  $$('#rtCats [data-rt-cat]').forEach(b => b.addEventListener('click', () => {
    $$('#rtCats [data-rt-cat]').forEach(x => x.classList.toggle('on', x === b));
  }));
  $$('#rtDays [data-rt-day]').forEach(b => b.addEventListener('click', () => b.classList.toggle('on')));
}

function saveRoutineSheet(id){
  const title = ($('#rtTitle').value || '').trim();
  if(!title){ toast('Isi nama rutinitas'); return; }
  const days = $$('#rtDays [data-rt-day].on').map(b => +b.dataset.rtDay);
  if(!days.length){ toast('Pilih minimal satu hari'); return; }
  const catEl = $('#rtCats .chip.on');
  const rem = $('#rtRem').value;
  const payload = {
    title, start: $('#rtStart').value || '19:00',
    dur: Math.max(5, Math.min(720, +$('#rtDur').value || 30)),
    days, cat: catEl ? catEl.dataset.rtCat : 'diri',
    reminder: rem === 'none' ? null : +rem,
  };
  if(id) Store.updateRoutine(id, payload);
  else Store.addRoutine(payload);
  openRoutines();
  render();
  toast(id ? 'Rutinitas diperbarui' : 'Rutinitas ditambahkan');
}

/* ---------- Ekspor .ics ---------- */

function icsItemsFor(keys){
  const out = [];
  keys.forEach(k => {
    tasksFor(k).forEach(t => {
      if(!t.start) return;               /* to-do tanpa jam tidak bisa jadi event */
      out.push({
        date: k, title: t.title, start: t.start, dur: t.dur,
        reminder: t.reminder, note: t.note,
        cat: catMeta(t.cat).name,
        uid: 'rs-' + k.replace(/-/g,'') + '-' + t.id,
      });
    });
  });
  return out;
}

function downloadText(filename, text, mime){
  const mimeType = mime || 'text/calendar;charset=utf-8';
  const blob = new Blob([text], { type: mimeType });

  const fallback = () => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  /* iOS Safari paling nyaman lewat Share Sheet ("Simpan ke File").
     Bila tidak didukung/dibatalkan, pakai unduhan biasa. */
  try {
    const file = new File([blob], filename, { type: mimeType });
    if(navigator.canShare && navigator.share && navigator.canShare({ files:[file] })){
      const isCsv = mimeType.indexOf('text/csv') === 0;
      navigator.share({ files:[file], title:'SYLA', text: isCsv ? 'Laporan siklus SYLA' : 'Agenda & pengingat' })
        .catch(err => { if(!err || err.name !== 'AbortError') fallback(); });
      return;
    }
  } catch(_) { /* File tidak didukung: lanjut unduh biasa */ }

  fallback();
}

function exportICS(kind){
  const today = Store.todayKey();
  const sel = calSel || today;
  let keys = [], filename = 'syla-';

  if(kind === 'day'){ keys = [sel]; filename += sel; }
  else if(kind === 'week'){
    keys = Store.daysInRange(new Date(), new Date(Date.now() + 6*86400000));
    filename += '7hari';
  } else {
    keys = Store.daysInRange(new Date(), new Date(Date.now() + 29*86400000));
    filename += '30hari';
  }

  const items = icsItemsFor(keys);
  if(!items.length){ toast('Tidak ada agenda berjam untuk diekspor'); return; }
  downloadText(filename + '.ics', Sched.buildICS(items, { name:'SYLA' }));
  closeSheet();
  toast(items.length + ' agenda diekspor · buka file di iPhone');
}

function openICS(){
  const today = Store.todayKey();
  const sel = calSel || today;
  const week = Store.daysInRange(new Date(), new Date(Date.now() + 6*86400000));
  const month = Store.daysInRange(new Date(), new Date(Date.now() + 29*86400000));
  const c = k => icsItemsFor([k]).length;

  openSheet('Kirim ke Kalender iPhone', 'Ekspor agenda berjam menjadi file <b>.ics</b>. Setelah diunduh, ketuk file-nya → <b>Tambah Semua</b> ke Kalender.', `
    <div class="opt-list">
      <button class="opt" data-ics="day" ${c(sel) ? '' : 'disabled'}>
        <div class="opt-main"><div class="opt-title">${dayDiffLabel(sel)}</div><div class="opt-sub">${c(sel)} agenda · ${fmtShort(sel)}</div></div>
        <span class="opt-arrow">${Glyph('chevron',20)}</span>
      </button>
      <button class="opt" data-ics="week" ${icsItemsFor(week).length ? '' : 'disabled'}>
        <div class="opt-main"><div class="opt-title">7 hari ke depan</div><div class="opt-sub">${icsItemsFor(week).length} agenda</div></div>
        <span class="opt-arrow">${Glyph('chevron',20)}</span>
      </button>
      <button class="opt" data-ics="month" ${icsItemsFor(month).length ? '' : 'disabled'}>
        <div class="opt-main"><div class="opt-title">30 hari ke depan</div><div class="opt-sub">${icsItemsFor(month).length} agenda</div></div>
        <span class="opt-arrow">${Glyph('chevron',20)}</span>
      </button>
    </div>
    <div class="note info">
      Pengingat ikut terbawa (mis. 10 menit sebelum). Agenda <b>tanpa jam</b> tidak diekspor.
    </div>
  `);
}

/* ---------- Agenda ringkas untuk Hari Ini ---------- */

function todayAgendaCard(){
  const p = P();
  const key = Store.todayKey();
  const list = tasksFor(key);
  if(!list.length) return '';
  const now = nowTime();
  const st = Sched.nowState(list, now);
  const next = list.filter(t => !t.done && t.start && t.start >= now).slice(0, 3);
  const openTodos = list.filter(t => !t.done && !t.start).slice(0, 3);

  let headline = '';
  if(st.type === 'busy'){
    headline = `<div class="now-strip busy">
      <span class="now-dot"></span>
      <div><b>${esc(st.task.title)}</b> sedang berjalan · sisa ${Sched.fmtDur(st.leftMin)}</div>
    </div>`;
  } else if(st.next){
    headline = `<div class="now-strip">
      <span class="now-dot free"></span>
      <div>Kosong sampai <b>${st.startsAt}</b> · berikutnya ${esc(st.next.title)} (${Sched.fmtDur(st.gapMin)})</div>
    </div>`;
  }

  return `
    <div class="card card-tight">
      <div class="card-head" style="margin-bottom:8px">
        <div class="card-title">Agenda hari ini</div>
        <button class="btn sm ghost" data-act="go-jadwal" style="height:30px;padding:0 10px;font-size:12px">Semua</button>
      </div>
      ${headline}
      ${next.length ? `<div class="list">
        ${next.map(t => `<div class="li" data-act="go-jadwal" style="cursor:pointer">
          <div class="avatar" style="width:36px;height:36px">${Ic(catMeta(t.cat).icon,22)}</div>
          <div class="li-main">
            <div class="li-title">${esc(t.title)}</div>
            <div class="li-sub">${t.start}–${Sched.fromMin(Sched.toMin(t.start) + t.dur)} · ${Sched.fmtDur(t.dur)}</div>
          </div>
        </div>`).join('')}
      </div>` : ''}
      ${openTodos.length ? `<div class="todo-mini">
        ${openTodos.map(t => `<span class="todo-pill">${Ic(catMeta(t.cat).icon,15)} ${esc(t.title)}</span>`).join('')}
      </div>` : ''}
      ${!next.length && !openTodos.length ? `<div class="card-sub">Semua agenda hari ini selesai ${Ic('centang',16)}</div>` : ''}
    </div>`;
}

/* ======================================================================
   IBADAH — jadwal sholat, hijriah, amalan, doa
   ====================================================================== */

/* ---------- Setelan lokasi & metode ---------- */

const PRAYER_DEFAULT = {
  method: 'kemenkes',
  asr: 1,                     /* 1 = Syafi'i (bayangan 1×), 2 = Hanafi */
  city: null,                 /* { name, prov, lat, lng, tz } */
  hijriOffset: 0,             /* -2..+2 hari, untuk menyamakan dengan rukyat */
  notify: true,               /* tampilkan kartu pengingat di Hari Ini */
  preMin: 20,                 /* menit sebelum adzan untuk pengingat */
  haidLibur: true,            /* saat haid: jadwal & pengingat sholat libur */
  qiblaBearing: 0,            /* arah HP saat kalibrasi (derajat) */
};

function prayerCfg(){
  const s = Store.getSettings().prayer || {};
  const cfg = Object.assign({}, PRAYER_DEFAULT, s);
  /* lokasi cadangan: kecamatan utama sesuai zona waktu perangkat */
  if(!cfg.city){
    cfg.city = Places.defaultForTz(Places.tzFromDevice());
  }
  return cfg;
}

function savePrayerCfg(patch){
  const cur = prayerCfg();
  Store.setSetting('prayer', Object.assign({}, cur, patch));
}

/* Hari ini sedang haid (tanggal jatuh di rentang haid) → jadwal sholat libur.
   Berlaku untuk profil perempuan dengan catatan siklus, dan hanya jika
   pengaturan "libur saat haid" aktif. */
function haidLiburToday(){
  const cfg = prayerCfg();
  if(!cfg.haidLibur) return false;
  const prof = Store.getProfile();
  if(!prof || prof.sex === 'male') return false;
  const list = Store.getCycles();
  if(!list || !list.length) return false;
  const key = Store.todayKey();
  return list.some(c => Cycle.isBleedDay(c, key, key));
}

/* Jadwal sholat hari ini (sudah termasuk offset hijriah tidak berpengaruh) */
function prayerTimes(date){
  const cfg = prayerCfg();
  const d = date || new Date();
  const t = Prayer.times(d, {
    lat: cfg.city.lat,
    lng: cfg.city.lng,
    tz: cfg.city.tz,
    method: cfg.method,
    asrFactor: cfg.asr === 2 ? 2 : 1,
  });
  return t;
}

function minutesNow(){
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
}

/* Keadaan sholat sekarang: yang berjalan, berikutnya, dan yang terlewat. */
function prayerNow(){
  const t = prayerTimes();
  if(!t) return null;
  const now = minutesNow();
  const nx = Prayer.next(t, now);
  const cur = Prayer.current(t, now);
  const ib = Store.getIbadah(Store.todayKey());
  const done = ib.prayers || {};

  /* sholat yang waktunya sudah lewat tapi belum dicentang.
     Sholat yang waktunya sedang berjalan belum dihitung "lewat".
     Saat haid, sholat fardhu libur — tidak ada yang dihitung terlewat. */
  const curKey = cur && !cur.prev ? cur.key : null;
  const missed = haidLiburToday()
    ? []
    : Prayer.FARD.filter(k => t[k] != null && t[k] <= now && k !== curKey && !done[k]);

  return { t, now, next: nx, current: cur, done, missed };
}

/* ---------- Kartu pengingat di tab Hari Ini ---------- */

function prayerRemindCard(){
  if(!isMuslim()) return '';
  const cfg = prayerCfg();
  if(!cfg.notify) return '';
  /* Saat haid, jadwal sholat libur — tampilkan kartu libur, bukan pengingat. */
  if(haidLiburToday()){
    return `
      <div class="remind-card" data-act="go-siklus">
        <div class="remind-media">${Mascot.media('sayang', (Store.getProfile() || {}).sex || '')}</div>
        <div class="remind-main">
          <div class="remind-k">${Ic('lonceng',12)} Jadwal sholat libur</div>
          <div class="remind-t">Hari ini sedang haid</div>
          <div class="remind-s">Sholat fardhu libur dan tidak dihitung. Pengingat otomatis aktif lagi setelah haid selesai.</div>
        </div>
        <span class="remind-go">Siklus</span>
      </div>`;
  }
  const pr = prayerNow();
  if(!pr || !pr.next) return '';

  const nx = pr.next;
  const label = Prayer.LABEL[nx.key];
  const timeStr = Prayer.fmt(nx.at);
  const inMin = Math.round(nx.inMin);
  const urgent = inMin <= cfg.preMin;

  /* maskot: teal tenang saat dekat adzan, ceria saat masih jauh */
  const face = urgent ? 'sayang' : 'tenang';
  const kicker = urgent ? 'Sebentar lagi adzan' : 'Jadwal sholat';
  let title, sub;
  if(urgent){
    title = `${label} pukul ${timeStr}`;
    sub = inMin <= 1
      ? 'Sudah masuk waktunya. Wudhu dulu, lalu sholat.'
      : `Tinggal ${Prayer.humanGap(inMin)} lagi. Siapkan wudhu & cari tempat tenang.`;
  } else {
    title = `${label} dalam ${Prayer.humanGap(inMin)}`;
    sub = `Pukul ${timeStr}${nx.nextDay ? ' (besok)' : ''} · ${esc(Places.placeName(cfg.city))}`;
  }

  return `
    <div class="remind-card ${urgent ? 'urgent' : ''}" data-act="go-ibadah">
      <div class="remind-media">${Mascot.media(face, (Store.getProfile() || {}).sex || '')}</div>
      <div class="remind-main">
        <div class="remind-k">${Ic('lonceng',12)} ${esc(kicker)}</div>
        <div class="remind-t">${esc(title)}</div>
        <div class="remind-s">${sub}</div>
      </div>
      <span class="remind-go">Buka</span>
    </div>`;
}

/* ---------- Kartu cuaca di tab Hari Ini ---------- */

/* Isi kartu. Dipakai dua kali: saat render (dari cache) dan setelah
   jaringan menjawab (pembaruan langsung tanpa render ulang). */
function weatherInner(wx, city, age){
  const place = esc(Places.placeName(city));
  if(!wx){
    return `
      <div class="wx-top">
        <div class="wx-icon wx-load">${Ic('siang',40)}</div>
        <div class="wx-main">
          <div class="wx-k">${Ic('pin',12)} ${place}</div>
          <div class="wx-temp">Memuat…</div>
          <div class="wx-label">Mengambil ramalan cuaca</div>
        </div>
        <span class="wx-go" aria-hidden="true">${Glyph('chevron',15)}</span>
      </div>`;
  }

  const stale = age != null && age > 3 * 60 * 60 * 1000;
  const stamp = Weather.hhmm(wx.time);
  const chips = [];
  if(wx.tmax != null && wx.tmin != null){
    chips.push(`<span class="wx-chip">${Glyph('up',12)} ${num(wx.tmax)}° <span class="wx-sep">/</span> ${Glyph('down',12)} ${num(wx.tmin)}°</span>`);
  }
  if(wx.humidity != null) chips.push(`<span class="wx-chip">${Ic('air',13)} ${num(wx.humidity)}%</span>`);
  if(wx.wind != null) chips.push(`<span class="wx-chip">Angin ${num(wx.wind)} km/j</span>`);
  if(wx.rainChance != null) chips.push(`<span class="wx-chip">Hujan ${num(wx.rainChance)}%</span>`);

  return `
    <div class="wx-top">
      <div class="wx-icon"><img src="${esc(ICON_SRC(wx.icon))}" alt="" width="46" height="46" decoding="async"></div>
      <div class="wx-main">
        <div class="wx-k">${Ic('pin',12)} ${place}</div>
        <div class="wx-temp">${num(wx.temp)}°<small>C</small></div>
        <div class="wx-label">${esc(wx.label)}${wx.feels != null && Math.abs(wx.feels - wx.temp) >= 2 ? ` · terasa ${num(wx.feels)}°` : ''}</div>
      </div>
      <span class="wx-go" aria-hidden="true">${Glyph('chevron',15)}</span>
    </div>
    ${chips.length ? `<div class="wx-chips">${chips.join('')}</div>` : ''}
    <div class="wx-note">
      <span>${esc(Weather.advice(wx))}</span>
      ${stamp ? `<span class="wx-stamp">${stale ? 'lama · ' : ''}${esc(stamp)}</span>` : ''}
    </div>`;
}

function weatherCard(){
  const city = prayerCfg().city;
  const rec = Weather.get(city.lat, city.lng);
  return `<div class="wx-card" id="wxCard" data-act="weather-open" role="button" tabindex="0" data-stamp="${rec ? rec.at : 'none'}" aria-label="Cuaca hari ini di ${esc(Places.placeName(city))}">${weatherInner(rec ? rec.wx : null, city, rec ? rec.age : null)}</div>`;
}

/* Tampilan bila data tidak pernah berhasil diambil (mis. offline pertama kali). */
function weatherUnavailable(city){
  return `
    <div class="wx-top">
      <div class="wx-icon">${Ic('berawan',40)}</div>
      <div class="wx-main">
        <div class="wx-k">${Ic('pin',12)} ${esc(Places.placeName(city))}</div>
        <div class="wx-temp">—</div>
        <div class="wx-label">Cuaca belum tersedia</div>
      </div>
      <span class="wx-go" aria-hidden="true">${Glyph('chevron',15)}</span>
    </div>
    <div class="wx-note"><span>Sambungkan internet sekali, ramalan akan tersimpan untuk dibaca offline.</span></div>`;
}

/* Detail cuaca: ketuk kartu di Hari Ini.
   `tried` menandai bahwa percobaan jaringan sudah dilakukan, supaya tidak
   memanggil ulang tanpa henti saat memang offline. */
function openWeatherSheet(tried){
  const city = prayerCfg().city;
  const rec = Weather.get(city.lat, city.lng);
  const wx = rec ? rec.wx : null;

  if(!wx){
    openSheet('Cuaca hari ini', `${esc(Places.placeName(city))}${city.prov ? ' · ' + esc(city.prov) : ''}`, `
      <div class="note info">${tried
        ? 'Ramalan belum bisa diambil. Sambungkan internet sekali agar data tersimpan dan tetap bisa dibaca offline.'
        : 'Mengambil ramalan cuaca untuk ' + esc(Places.placeName(city)) + '…'}</div>
      <div class="btn-row" style="margin-top:14px">
        <button class="btn ghost" data-act="weather-pick-city">${Ic('pin',16)} Atur lokasi</button>
        <button class="btn" data-act="weather-reload">${tried ? 'Coba lagi' : 'Muat ulang'}</button>
      </div>`);
    if(!tried){
      Weather.refresh(city, () => {
        const s = $('#sheet');
        if(s && !s.hidden) openWeatherSheet(true);
      });
    }
    return;
  }

  const row = (k, v) => v ? `<div class="kv"><span class="kv-k">${k}</span><span class="kv-v">${v}</span></div>` : '';
  const rain = wx.rainChance != null ? num(wx.rainChance) + '%' : null;
  const stamp = Weather.hhmm(wx.time);
  const feels = wx.feels != null && wx.temp != null ? `Terasa seperti ${num(wx.feels)}°C` : '';

  openSheet('Cuaca hari ini', `${esc(Places.placeName(city))}${city.prov ? ' · ' + esc(city.prov) : ''}`, `
    <div class="wx-sheet-top">
      <div class="wx-sheet-icon"><img src="${esc(ICON_SRC(wx.icon))}" alt="" width="64" height="64" decoding="async"></div>
      <div class="wx-sheet-main">
        <div class="wx-sheet-temp">${num(wx.temp)}°<small>C</small></div>
        <div class="wx-sheet-label">${esc(wx.label)}</div>
        <div class="wx-sheet-sub">${feels}${stamp ? (feels ? ' · ' : '') + 'data ' + esc(stamp) : ''}</div>
      </div>
    </div>
    ${row('Suhu tertinggi', wx.tmax != null ? num(wx.tmax) + '°C' : null)}
    ${row('Suhu terendah', wx.tmin != null ? num(wx.tmin) + '°C' : null)}
    ${row('Peluang hujan', rain)}
    ${row('Perkiraan hujan', wx.rainSum != null ? num(wx.rainSum,1) + ' mm' : null)}
    ${row('Kelembapan', wx.humidity != null ? num(wx.humidity) + '%' : null)}
    ${row('Angin', wx.wind != null ? num(wx.wind) + ' km/jam' : null)}
    ${row('Matahari terbit', Weather.hhmm(wx.sunrise))}
    ${row('Matahari terbenam', Weather.hhmm(wx.sunset))}
    <div class="note info" style="margin-top:12px">${esc(Weather.advice(wx))}</div>
    <div class="btn-row" style="margin-top:14px">
      <button class="btn ghost" data-act="weather-pick-city">${Ic('pin',16)} Atur lokasi</button>
      <button class="btn" data-act="weather-reload">Perbarui</button>
    </div>
    <div class="field-hint" style="margin-top:10px">Ramalan dari Open-Meteo, diperbarui tiap 30 menit saat online. Data terakhir tetap tersimpan untuk dibaca offline.</div>
  `);
}

function weatherReload(){
  const city = prayerCfg().city;
  /* Tutup sheet cuaca segera setelah tombol Perbarui ditekan supaya tidak
     tertinggal terbuka; hasilnya langsung ditampilkan di kartu Hari Ini. */
  const sh = $('#sheet');
  if(sh && !sh.hidden) closeSheet();
  toast('Memperbarui cuaca…');
  Weather.refresh(city, rec => {
    const card = $('#wxCard');
    if(card && currentTab === 'hari'){
      card.dataset.stamp = rec ? String(rec.at) : 'fail';
      card.innerHTML = rec ? weatherInner(rec.wx, city, rec.age) : weatherUnavailable(city);
    }
    toast(rec ? 'Cuaca diperbarui' : 'Gagal memperbarui, cek koneksi');
  }, true);
}

/* Perbarui kartu dari jaringan setelah render. Aman dipanggil berulang:
   Weather.refresh hanya menembak jaringan bila cache sudah kedaluwarsa. */
function hydrateWeather(){
  const card = $('#wxCard');
  if(!card) return;
  const city = prayerCfg().city;
  Weather.refresh(city, rec => {
    const el = $('#wxCard');
    if(!el || currentTab !== 'hari') return;
    /* Lewati penulisan ulang bila isi yang akan tampil sama persis. */
    const stamp = rec ? String(rec.at) : 'fail';
    if(el.dataset.stamp === stamp) return;
    el.dataset.stamp = stamp;
    el.innerHTML = rec ? weatherInner(rec.wx, city, rec.age) : weatherUnavailable(city);
  });
}

/* Apakah kartu pengingat sholat akan tampil di tab Hari Ini?
   Dipakai maskot supaya kalimat "bentar lagi adzan" tidak muncul dua kali. */
function prayerRemindVisible(){
  if(!isMuslim()) return false;
  const cfg = prayerCfg();
  if(!cfg.notify) return false;
  const pr = prayerNow();
  return !!(pr && pr.next);
}

/* ---------- Hero ibadah ---------- */

function ibHero(){
  const cfg = prayerCfg();
  const pr = prayerNow();
  const key = Store.todayKey();
  const h = Hijri.fromKey(key, cfg.hijriOffset);
  const ib = Store.getIbadah(key);
  const done = Object.keys(ib.prayers || {}).length;

  let nextTxt = '—', countTxt = '', arTxt = '';
  let barPct = 0, barFrom = '', barTo = '';
  const libur = haidLiburToday();
  if(libur){
    nextTxt = 'Libur (haid)';
    countTxt = 'Sholat fardhu libur hari ini';
  } else if(pr && pr.next){
    const nx = pr.next;
    nextTxt = Prayer.LABEL[nx.key];
    arTxt = Prayer.ARAB[nx.key] || '';
    countTxt = `<b>${Prayer.humanGap(nx.inMin)}</b> lagi · pukul ${Prayer.fmt(nx.at)}${nx.nextDay ? ' besok' : ''}`;
  }
  if(!libur && pr && pr.current){
    const w = Prayer.windowOf(pr.t, pr.current.key);
    if(w && w.span > 0){
      barPct = clamp((pr.now - w.start) / w.span, 0, 1);
      barFrom = Prayer.fmt(w.start);
      barTo = Prayer.fmt(w.end);
    }
  }

  return `
    <div class="ib-hero">
      <div class="ib-hero-top">
        <div class="ib-hero-l">
          <div class="ib-k">${Ic('jam',12)} Sholat berikutnya</div>
          <div class="ib-next">${esc(nextTxt)} ${arTxt ? `<span class="ib-ar" style="display:inline;font-size:14px">${arTxt}</span>` : ''}</div>
          <div class="ib-count">${countTxt || 'Atur lokasi untuk jadwal'}</div>
        </div>
        <div class="ib-media">${Mascot.media(libur ? 'sayang' : (pr && pr.next && Math.round(pr.next.inMin) <= cfg.preMin ? 'sayang' : 'tenang'), (Store.getProfile() || {}).sex || '')}</div>
      </div>
      ${barFrom ? `
        <div class="ib-bar"><i style="width:${(barPct*100).toFixed(1)}%"></i></div>
        <div class="ib-bar-lbl"><span>${barFrom}</span><span>${barTo}</span></div>` : ''}
      <div class="ib-hijri">
        <div class="ib-hijri-name">
          <b>${esc(h.d)} ${esc(h.monthName)} ${h.y} H</b><br>
          <span style="font-weight:600;color:var(--ink-3)">${esc(Places.placeName(cfg.city))} · ${Places.tzLabel(cfg.city.tz)}</span>
        </div>
        <div style="text-align:right">
          <div class="ib-hijri-name" style="font-size:11px">Sholat wajib</div>
          <div style="font-family:var(--font-display);font-size:17px;font-weight:700;color:var(--teal)">${done}/5</div>
        </div>
      </div>
    </div>`;
}

/* ---------- Daftar waktu sholat ---------- */

function prayerListCard(){
  const pr = prayerNow();
  if(!pr) return '';
  const ib = Store.getIbadah(Store.todayKey());
  const done = ib.prayers || {};
  const deeds = ib.deeds || {};
  const now = pr.now;
  const rows = Prayer.ORDER.map(k => {
    const isFard = Prayer.FARD.indexOf(k) >= 0;
    const isNow = pr.current && pr.current.key === k && !pr.current.prev;
    const started = pr.t[k] != null && pr.t[k] <= now;
    const doneVal = k === 'sunrise' ? !!deeds.sunrise : !!done[k];
    /* Belum masuk waktunya → belum bisa dicentang. Centang lama tetap bisa
       dibatalkan kapan saja. */
    const canTap = started || doneVal;
    const lbl = k === 'sunrise' ? 'Syuruq' : Prayer.LABEL[k];
    const ck = canTap
      ? `<button type="button" class="pray-ck" data-act="pray-toggle" data-key="${k}" aria-pressed="${doneVal}" aria-label="${doneVal ? 'Batalkan tanda' : 'Tandai ' + esc(lbl)}"></button>`
      : `<span class="pray-ck locked" role="img" aria-label="${esc(lbl)} belum masuk waktunya" title="Belum masuk waktunya · ${Prayer.fmt(pr.t[k])}">${Glyph('clock', 13)}</span>`;
    return `
      <div class="pray-row ${k === 'sunrise' ? 'sunrise' : ''} ${isNow ? 'now' : ''} ${started && !isNow ? 'past' : ''} ${doneVal ? 'done' : ''} ${canTap ? '' : 'locked'}">
        <div class="pray-l">
          <span class="pray-dot"></span>
          <div>
            <div class="pray-name">${esc(Prayer.LABEL[k])}</div>
            <div class="pray-ar">${Prayer.ARAB[k] || ''}</div>
          </div>
        </div>
        <div class="pray-time">${Prayer.fmt(pr.t[k])}</div>
        ${ck}
      </div>`;
  }).join('');

  const cfg = prayerCfg();
  const libur = haidLiburToday();
  const curK = pr.current && !pr.current.prev ? pr.current.key : null;
  const curW = curK ? Prayer.windowOf(pr.t, curK) : null;
  const curPending = curK && !done[curK] && curW;
  return `
    <div class="card">
      <div class="card-head" style="margin-bottom:6px">
        <div class="card-title">${Ic('jam',17)} Waktu sholat hari ini</div>
        <button class="btn sm ghost" data-act="prayer-settings" style="height:30px;padding:0 10px;font-size:11.5px">Atur</button>
      </div>
      <div class="card-sub" style="margin-bottom:8px">
        ${esc(Places.placeName(cfg.city))} · ${esc(Prayer.METHODS[cfg.method].label)} · Ashar ${cfg.asr === 2 ? 'Hanafi' : "Syafi'i"}
      </div>
      ${libur ? `
        <div class="note info" style="margin-top:4px;margin-bottom:10px">
          <b>Hari ini sedang haid</b> — sholat fardhu libur dan tidak dihitung. Waktu di bawah hanya sebagai informasi; pengingat otomatis aktif lagi setelah haid selesai.
        </div>` : ''}
      <div class="pray">${rows}</div>
      ${!libur && pr.missed.length ? `<div class="note warn" style="margin-top:12px">
        ${pr.missed.length} sholat waktunya sudah lewat dan belum ditandai: <b>${pr.missed.map(k => Prayer.LABEL[k]).join(', ')}</b>.
        Bisa diqadha sekarang.
      </div>` : ''}
      ${curPending ? `<div class="note info" style="margin-top:12px">
        Waktu <b>${esc(Prayer.LABEL[curK])}</b> masih berjalan sampai <b>${Prayer.fmt(curW.end)}</b>${curW.start <= pr.now ? ' — tandai setelah selesai sholat.' : ''}
      </div>` : ''}
      <div class="note info" style="margin-top:12px;font-size:11px">
        Dihitung dari posisi matahari (hisab) di ${esc(Places.placeName(cfg.city))}. Selisih 1–2 menit dari jadwal masjid itu wajar.
      </div>
    </div>`;
}

/* ---------- Kiblat ---------- */

/* Kompas hidup: mengikuti sensor orientasi HP. Cincin kompas (U/T/S/B) dan
   jarum kiblat berputar berlawanan arah hadap HP, sehingga jarum selalu
   menunjuk arah kiblat yang benar di dunia nyata. */
const Qibla = { heading:null, active:false, source:'', onAbs:null, onRel:null, raf:0, timer:0 };

function qiblaCard(){
  const cfg = prayerCfg();
  const deg = Prayer.qibla(cfg.city.lat, cfg.city.lng);
  const dist = Prayer.kaabaDistance(cfg.city.lat, cfg.city.lng);
  const h = Qibla.heading;
  return `
    <div class="card" id="qiblaCard">
      <div class="card-head" style="margin-bottom:10px">
        <div class="card-title">${Ic('target',17)} Arah kiblat</div>
        <span class="badge green">${num(deg,1)}°</span>
      </div>
      <div class="qibla-wrap">
        <div class="qibla-dial" id="qiblaDial">
          <span class="qibla-mark" aria-hidden="true"></span>
          <div class="qibla-rot" id="qiblaRot" style="--hdg:${h != null ? (-h).toFixed(1) : 0}deg">
            <span class="qibla-c qibla-cn">U</span>
            <span class="qibla-c qibla-ce">T</span>
            <span class="qibla-c qibla-cs">S</span>
            <span class="qibla-c qibla-cw">B</span>
            <div class="qibla-needle" style="transform:rotate(${deg}deg)"></div>
          </div>
          <div class="qibla-hub"></div>
        </div>
        <div class="qibla-info">
          <div class="qibla-deg">${num(deg,1)}°</div>
          <div class="qibla-sub">dari utara, searah jarum jam → <b>${Prayer.compass(deg)}</b></div>
          <div class="qibla-sub" style="margin-top:6px">Jarak ke Ka'bah ± <b>${num(dist)} km</b></div>
        </div>
      </div>
      <div class="qibla-live" id="qiblaLive" role="status" aria-live="polite" ${h != null ? '' : 'hidden'}>
        <span class="qibla-live-dot" aria-hidden="true"></span>
        <span class="qibla-live-tx" id="qiblaLiveTx"></span>
        <b id="qiblaLiveDeg"></b>
      </div>
      <button type="button" class="btn block soft sm qibla-btn" data-act="qibla-start" id="qiblaStartBtn" style="margin-top:14px" ${h != null ? 'hidden' : ''}>${Ic('target',16)} Cari kiblat</button>
      <div class="note info" style="margin-top:12px;font-size:11px" id="qiblaNote">
        ${h != null
          ? 'Pegang HP mendatar, lalu putar perlahan sampai jarum kiblat sejajar dengan penanda di atas. Huruf <b>U</b> menunjukkan arah utara sebenarnya.'
          : `Arah kiblat dihitung dari <b>${esc(Places.placeName(cfg.city))}</b>. Tekan <b>Cari kiblat</b> untuk mengaktifkan kompas, lalu putar HP sampai panah kiblat sejajar dengan penanda di atas.`}
      </div>
    </div>`;
}

function qiblaSetBusy(busy, failed){
  const btn = document.getElementById('qiblaStartBtn');
  const live = document.getElementById('qiblaLive');
  const tx = document.getElementById('qiblaLiveTx');
  const dg = document.getElementById('qiblaLiveDeg');
  if(btn){
    btn.hidden = false;
    btn.disabled = !!busy;
    btn.classList.toggle('busy', !!busy);
    btn.innerHTML = `${Ic('target',16)} ${busy
      ? 'Mencari sensor kompas…'
      : (failed ? 'Coba cari kiblat lagi' : 'Cari kiblat')}`;
  }
  if(live){
    live.hidden = !busy;
    live.classList.remove('align');
  }
  if(tx) tx.textContent = busy ? 'Mengaktifkan sensor kompas…' : '';
  if(dg) dg.textContent = '';
}

function qiblaApply(){
  const rot = document.getElementById('qiblaRot');
  if(!rot) return;
  const h = Qibla.heading;
  if(h == null) return;
  const cfg = prayerCfg();
  const deg = Prayer.qibla(cfg.city.lat, cfg.city.lng);
  rot.style.setProperty('--hdg', (-h).toFixed(1) + 'deg');
  /* Selisih jarum kiblat dengan penanda atas (-180..180). 0 = tepat. */
  const diff = ((((deg - h) % 360) + 540) % 360) - 180;
  const align = Math.abs(diff) <= 6;
  const live = document.getElementById('qiblaLive');
  const tx = document.getElementById('qiblaLiveTx');
  const dg = document.getElementById('qiblaLiveDeg');
  const btn = document.getElementById('qiblaStartBtn');
  if(live) live.hidden = false;
  if(live) live.classList.toggle('align', align);
  if(btn){ btn.hidden = true; btn.disabled = false; }
  if(tx) tx.textContent = align ? 'Sudah menghadap kiblat' : `Arah hadap HP ${Math.round(h)}° · ${Prayer.compass(h)}`;
  if(dg) dg.textContent = align ? 'Tepat ✓' : Math.abs(diff) < 1 ? 'sejajar'
    : (diff > 0 ? `putar ${Math.round(diff)}° ke kanan` : `putar ${Math.round(-diff)}° ke kiri`);
}

function qiblaOnEvent(e, absolute){
  let h = null;
  if(typeof e.webkitCompassHeading === 'number' && isFinite(e.webkitCompassHeading) && e.webkitCompassHeading >= 0){
    h = e.webkitCompassHeading;            /* iOS: sudah searah jarum jam dari utara */
    absolute = true;
  } else if(typeof e.alpha === 'number' && isFinite(e.alpha)){
    /* Event absolute selalu dipakai; event relatif hanya selama belum ada
       data absolute supaya arah utara tidak tertimpa nilai relatif. */
    if(absolute || e.absolute === true || Qibla.source !== 'abs'){
      h = 360 - e.alpha;
      if(absolute || e.absolute === true) absolute = true;
    }
  }
  if(h == null) return;
  if(absolute) Qibla.source = 'abs';
  if(Qibla.timer){ clearTimeout(Qibla.timer); Qibla.timer = 0; }
  Qibla.heading = ((h % 360) + 360) % 360;
  if(!Qibla.raf){
    Qibla.raf = requestAnimationFrame(() => { Qibla.raf = 0; qiblaApply(); });
  }
}

function qiblaDetach(){
  if(Qibla.onAbs) window.removeEventListener('deviceorientationabsolute', Qibla.onAbs, true);
  if(Qibla.onRel) window.removeEventListener('deviceorientation', Qibla.onRel, true);
  Qibla.onAbs = Qibla.onRel = null;
  Qibla.active = false;
  if(Qibla.timer){ clearTimeout(Qibla.timer); Qibla.timer = 0; }
}

/* Dipanggil dari tombol "Cari kiblat" (gestur ketukan pengguna), supaya
   permintaan izin sensor iOS/Android selalu dianggap sah oleh browser. */
function qiblaStart(){
  const DOE = window.DeviceOrientationEvent;
  if(!('DeviceOrientationEvent' in window) && !('ondeviceorientation' in window)){
    toast('Perangkat ini tidak punya sensor kompas. Gunakan angka derajat di samping.');
    return;
  }

  const begin = () => {
    /* Ikat ulang dari awal: memperbaiki listener yang macet/tidak pernah
       mengirim data tanpa perlu memuat ulang aplikasi. */
    qiblaDetach();
    Qibla.heading = null;
    Qibla.source = '';
    Qibla.active = true;
    Qibla.onAbs = e => qiblaOnEvent(e, true);
    Qibla.onRel = e => qiblaOnEvent(e, e.absolute === true);
    window.addEventListener('deviceorientationabsolute', Qibla.onAbs, true);
    window.addEventListener('deviceorientation', Qibla.onRel, true);
    qiblaSetBusy(true);
    Qibla.timer = setTimeout(() => {
      Qibla.timer = 0;
      if(Qibla.heading == null){
        qiblaDetach();
        qiblaSetBusy(false, true);
        toast('Kompas belum mengirim data. Pastikan izin sensor aktif dan perangkat punya kompas.');
      }
    }, 4500);
    toast('Kompas aktif — putar HP perlahan');
  };

  if(typeof DOE.requestPermission === 'function'){
    /* iOS: izin gerakan harus diminta dari sentuhan pengguna. */
    qiblaSetBusy(true);
    DOE.requestPermission().then(res => {
      if(res === 'granted') begin();
      else { qiblaSetBusy(false, true); toast('Izin kompas ditolak. Aktifkan izin gerakan di pengaturan browser.'); }
    }).catch(() => { qiblaSetBusy(false, true); toast('Kompas tidak bisa diaktifkan di perangkat ini'); });
  } else {
    begin();
  }
}

function qiblaStop(){
  qiblaDetach();
  Qibla.heading = null;
  Qibla.source = '';
}

/* Dipanggil setelah tab Ibadah digambar. */
function qiblaAfterRender(){
  /* Kompas hanya perlu hidup saat panel kiblat memang sedang tampil. */
  if(!document.getElementById('qiblaRot')) return;
  if(Qibla.heading != null) qiblaApply();
  /* Sengaja tidak mengaktifkan sensor otomatis: pengguna menekan tombol
     "Cari kiblat" agar izin/aktivasi sensor terjadi dari gestur ketukan
     (lebih andal di iOS maupun Chrome Android). */
}

/* ---------- Kalender Hijriah ---------- */

let hijMonth = null;   /* { y, m } */

/* Setelah memilih kota, kembali ke sheet asal: pengaturan sholat atau cuaca. */
let cityPickReturn = 'prayer';

function afterCityPicked(){
  const back = cityPickReturn;
  cityPickReturn = 'prayer';
  if(back === 'weather') openWeatherSheet();
  else openPrayerSettings();}

function hijInit(){
  const cfg = prayerCfg();
  const cur = Hijri.currentMonth(cfg.hijriOffset);
  return { y: cur.y, m: cur.m };
}

function hijCalendarCard(){
  const cfg = prayerCfg();
  if(!hijMonth) hijMonth = hijInit();
  const today = Hijri.fromKey(Store.todayKey(), cfg.hijriOffset);
  const isThis = hijMonth.y === today.y && hijMonth.m === today.m;
  const cells = Hijri.monthCells(hijMonth.y, hijMonth.m, cfg.hijriOffset, isThis ? today.d : null);
  const len = Hijri.monthLength(hijMonth.y, hijMonth.m);
  const info = Hijri.MONTH_INFO[hijMonth.m] || '';

  return `
    <div class="card">
      <div class="hij-head">
        <button class="icon-btn" data-hij-nav="-1" aria-label="Bulan sebelumnya" style="width:34px;height:34px;box-shadow:none;background:var(--bg-2);border-color:transparent">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <div class="hij-title">
          <b>${esc(Hijri.MONTHS[hijMonth.m-1])} ${hijMonth.y} H</b>
          <span>${esc(Hijri.MONTHS_AR[hijMonth.m-1])} · ${len} hari</span>
        </div>
        <button class="icon-btn" data-hij-nav="1" aria-label="Bulan berikutnya" style="width:34px;height:34px;box-shadow:none;background:var(--bg-2);border-color:transparent">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </button>
      </div>
      ${!isThis ? `<div style="text-align:center;margin-bottom:6px"><button class="cal-today" data-hij-today="1">Kembali ke bulan ini</button></div>` : ''}
      <div class="hij-dow">${['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="hij-grid">
        ${cells.map(c => `
          <div class="hij-cell ${c.inMonth ? '' : 'out'} ${c.today ? 'today' : ''} ${c.events.length ? 'ev' : ''}">
            <span class="h">${c.hDay}</span>
            <span class="g">${c.gDay}</span>
          </div>`).join('')}
      </div>
      <div class="hij-legend">
        <span><i style="background:var(--teal)"></i>hari besar</span>
        <span><i style="background:var(--brand)"></i>hari ini</span>
        <span><i style="background:var(--bg-2)"></i>angka kecil = Masehi</span>
      </div>
      ${info ? `<div class="note" style="margin-top:12px;font-size:11.5px;background:var(--teal-soft);color:var(--teal)">${esc(info)}</div>` : ''}
      <div class="field-hint" style="margin-top:9px">
        Kalender hisab bisa selisih ±1 hari dari pengumuman resmi. Samakan di
        <button class="cal-today" data-act="prayer-settings" style="font-size:10.5px">pengaturan</button>.
      </div>
    </div>`;
}

/* ---------- Hari besar terdekat ---------- */

function hijEventsCard(){
  const cfg = prayerCfg();
  const list = Hijri.upcoming(cfg.hijriOffset, 120);
  if(!list.length) return '';
  return `
    <div class="card">
      <div class="card-head" style="margin-bottom:6px">
        <div class="card-title">${Ic('jadwal',17)} Hari besar terdekat</div>
      </div>
      <div class="card-sub" style="margin-bottom:6px">120 hari ke depan</div>
      ${list.map(u => {
        const e = u.events[0];
        const when = u.inDays === 0 ? 'Hari ini'
          : u.inDays === 1 ? 'Besok'
          : u.inDays < 7 ? `${u.inDays} hari lagi`
          : `${u.inDays} hari lagi · ${fmtShort(u.key)}`;
        return `
          <div class="ev-row">
            <div class="ev-date">
              <b>${u.hijri.d}</b>
              <span>${esc(Hijri.MONTHS[u.hijri.m-1].split(' ')[0].slice(0,3))}</span>
            </div>
            <div class="ev-main">
              <div class="ev-t">${esc(e.name)}
                <span class="ev-tag ${e.tone}">${e.fast === 'wajib' ? 'puasa wajib' : e.fast === 'sunnah' ? 'puasa sunnah' : e.fast === 'haram' ? 'dilarang puasa' : 'hari besar'}</span>
              </div>
              <div class="ev-s">${esc(e.note)}</div>
              <div class="ev-when ${u.inDays <= 7 ? 'soon' : ''}">${esc(when)}</div>
            </div>
          </div>`;
      }).join('')}
    </div>`;
}

/* ---------- Checklist ibadah hari ini ---------- */

function ibadahTodayCard(){
  const key = Store.todayKey();
  const ib = Store.getIbadah(key);
  const cfg = prayerCfg();
  const fasts = Hijri.weeklyFasts(new Date(), cfg.hijriOffset);
  const h = Hijri.fromKey(key, cfg.hijriOffset);
  const monthEv = Hijri.EVENTS.filter(e => e.m === h.m && e.d === h.d && e.fast);

  return `
    <div class="card">
      <div class="card-head" style="margin-bottom:8px">
        <div class="card-title">${Ic('checklist',17)} Amalan hari ini</div>
        <span class="badge green">${Object.keys(ib.deeds || {}).length}/${Hijri.DEEDS.length}</span>
      </div>

      <div class="pages-row" style="margin-bottom:10px">
        <div class="pages-l">
          <b>Tilawah Al-Qur'an</b>
          <span>${qrTodaySummary() ? qrTodaySummary() + ' hari ini' : 'Belum ada catatan'}</span>
        </div>
        <div class="pages-ctrl">
          <button data-act="pages-step" data-step="-1" aria-label="Kurangi">−</button>
          <span class="pages-v">${ib.pages || 0}</span>
          <button data-act="pages-step" data-step="1" aria-label="Tambah">+</button>
        </div>
      </div>

      ${fasts.length || monthEv.length ? `
        <div style="margin-bottom:10px">
          ${fasts.map(f => `
            <div class="fast-today">
              <div class="fast-ic">${Ic('puasa',19)}</div>
              <div class="fast-main">
                <div class="fast-t">${esc(f.name)}</div>
                <div class="fast-s">${esc(f.note)}</div>
              </div>
            </div>`).join('')}
          ${monthEv.map(e => `
            <div class="fast-today">
              <div class="fast-ic">${Ic('puasa',19)}</div>
              <div class="fast-main">
                <div class="fast-t">${esc(e.name)}</div>
                <div class="fast-s">${e.fast === 'haram' ? 'Hari ini dilarang berpuasa.' : 'Hari ini disunnahkan puasa.'}</div>
              </div>
            </div>`).join('')}
        </div>` : ''}

      ${Hijri.DEEDS.map(d => `
        <button class="deed ${ib.deeds[d.id] ? 'on' : ''}" data-act="deed-toggle" data-id="${d.id}">
          <span class="deed-av">${Ic(d.icon, 19)}</span>
          <span class="deed-main">
            <span class="deed-t">${esc(d.t)}</span>
            <span class="deed-s">${esc(d.s)}</span>
          </span>
          <span class="deed-ck"></span>
        </button>`).join('')}
    </div>`;
}

/* ---------- Statistik ibadah ---------- */

function ibadahStatsCard(){
  const st = Store.ibadahStats(7);
  const streak = Store.ibadahStreak();
  const keys = Store.lastNDays(7);
  const qlog = Store.getQuran().log || {};
  const weekAyat = keys.reduce((a, k) => a + (qlog[k] || 0), 0);
  const perDay = keys.map(k => {
    const v = Store.getIbadah(k);
    const n = Object.keys(v.prayers || {}).length;
    return { key: k, n, haid: Store.isHaidKey(k) };
  });
  const haidDays = perDay.filter(d => d.haid).length;
  const maxN = 5;

  return `
    <div class="card">
      <div class="card-head" style="margin-bottom:10px">
        <div class="card-title">${Ic('rencana',17)} Ibadah 7 hari</div>
        <span class="badge ${streak >= 3 ? 'green' : 'blue'}">${streak} hari beruntun</span>
      </div>
      <div class="ib-stats">
        <div><b>${st.prayers}</b><span>sholat wajib</span></div>
        <div><b>${st.sunnah}</b><span>sholat sunnah</span></div>
        <div><b>${Math.round(st.rate*100)}%</b><span>keterisian</span></div>
        <div><b>${st.deeds}</b><span>amalan</span></div>
      </div>
      <div class="ib-week">
        ${perDay.map(d => {
          const dow = ['Ahad','Sen','Sel','Rab','Kam','Jum','Sab'][Store.parseKey(d.key).getDay()];
          return d.haid
            ? `<div class="ib-day libur" title="Haid — sholat libur, tidak dihitung">
            <i><span class="libur-x"></span></i>
            <b>${dow}</b>
          </div>`
            : `<div class="ib-day">
            <i><span style="height:${(d.n/maxN*100).toFixed(0)}%"></span></i>
            <b>${dow}</b>
          </div>`;
        }).join('')}
      </div>
      <div class="card-sub" style="margin-top:10px">${st.pages} halaman tilawah · ${weekAyat} ayat 7 hari · ${st.fasts} hari puasa${haidDays ? ` · ${haidDays} hari libur haid` : ''}</div>
    </div>`;
}

/* ---------- Doa ---------- */

function doaCard(){
  const hour = new Date().getHours();
  const suggest = hour < 10 ? ['bangun','pagi','makan']
    : hour < 15 ? ['makan','keluar','rezeki']
    : hour < 19 ? ['petang','susah','sakit']
    : ['tidur','istighfar','susah'];
  /* urutkan: yang disarankan lebih dulu */
  const list = Hijri.DOA.slice().sort((a, b) => {
    const ia = suggest.indexOf(a.id), ib = suggest.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  return `
    <div class="card">
      <div class="card-head" style="margin-bottom:8px">
        <div class="card-title">${Ic('catatan',17)} Doa &amp; dzikir</div>
        <span class="card-sub">${list.length} doa</span>
      </div>
      ${list.map((d, i) => `
        <details class="doa" ${i === 0 ? 'open' : ''}>
          <summary class="doa-head">
            <span class="doa-when">${esc(d.when)}</span>
            <span class="doa-t">${esc(d.t)}</span>
            <span class="doa-caret">${Glyph('chevron',14)}</span>
          </summary>
          <div class="doa-body">
            <div class="doa-ar">${d.ar}</div>
            <div class="doa-id">${esc(d.id_)}</div>
            <div class="doa-art">${esc(d.art)}</div>
            <div class="doa-src">${esc(d.src)}</div>
          </div>
        </details>`).join('')}
    </div>`;
}

/* ---------- Panduan sholat sunnah ---------- */

/* Sholat sunnah yang memang waktunya sekarang. Tarawih hanya di bulan
   Ramadhan, Id hanya di 1 Syawal & 10 Dzulhijjah — selain itu barisnya
   tetap tampil sebagai panduan, tapi tidak bisa dicentang. */
function sunnahApplicable(id, h){
  if(id === 'tarawih') return h.m === 9;
  if(id === 'id') return (h.m === 10 && h.d === 1) || (h.m === 12 && h.d === 10);
  return true;
}

function sunnahCard(){
  const toneBg = { pink:'var(--pink-soft)', amber:'var(--amber-soft)', violet:'var(--violet-soft)', blue:'var(--blue-soft)', teal:'var(--teal-soft)', grape:'var(--grape-soft)' };
  const icon = { rawatib:'checklist', dhuha:'pagi', tahajud:'malam', witir:'kasur', tarawih:'puasa', id:'sosial' };
  const cfg = prayerCfg();
  const h = Hijri.fromKey(Store.todayKey(), cfg.hijriOffset);
  const ib = Store.getIbadah(Store.todayKey());
  const done = ib.sunnah || {};
  const nDone = Object.keys(done).length;
  const why = {
    tarawih: 'Bisa dicentang saat Ramadhan tiba',
    id: 'Bisa dicentang pada hari raya',
  };

  return `
    <div class="card">
      <div class="card-head" style="margin-bottom:6px">
        <div class="card-title">${Ic('puasa',17)} Sholat sunnah</div>
        <span class="badge ${nDone ? 'green' : 'blue'}">${nDone} ditandai</span>
      </div>
      <div class="card-sub" style="margin-bottom:4px">Centang yang sudah kamu kerjakan hari ini</div>
      ${Hijri.SUNNAH_PRAYERS.map(s => {
        const ok = sunnahApplicable(s.id, h);
        const on = !!done[s.id];
        const body = `
          <span class="sun-badge" style="background:${toneBg[s.tone] || 'var(--bg-2)'}">${Ic(icon[s.id] || 'puasa',17)}</span>
          <span class="sun-main">
            <span class="sun-t">${esc(s.t)}</span>
            <span class="sun-n">${esc(s.n)}</span>
            <span class="sun-note">${esc(s.note)}</span>
            ${ok ? '' : `<span class="sun-why">${esc(why[s.id] || '')}</span>`}
          </span>`;
        return ok
          ? `<button class="sun-row sun-btn ${on ? 'on' : ''}" data-act="sunnah-toggle" data-id="${s.id}" aria-pressed="${on ? 'true' : 'false'}">
              ${body}<span class="deed-ck"></span>
            </button>`
          : `<div class="sun-row sun-off">${body}</div>`;
      }).join('')}
    </div>`;
}

/* ---------- Halaman Ibadah ---------- */

/* Seksi aktif tab Ibadah (menu button berjajar di atas konten). */
let ibSection = 'prayer';

function viewIbadah(){
  const p = P();
  if(!p) return '';
  const secs = [
    { id:'prayer',   label:'Sholat',    icon:'jam',       html: prayerListCard() },
    { id:'amalan',   label:'Amalan',    icon:'checklist', html: ibadahTodayCard() },
    { id:'quran',    label:"Al-Qur'an", icon:'belajar',   html: quranCard() },
    { id:'qibla',    label:'Kiblat',    icon:'target',    html: qiblaCard() },
    { id:'kalender', label:'Kalender',  icon:'jadwal',    html: hijCalendarCard() + hijEventsCard() },
    { id:'sunnah',   label:'Sunnah',    icon:'puasa',     html: sunnahCard() },
    { id:'doa',      label:'Doa',       icon:'catatan',   html: doaCard() },
    { id:'statistik',label:'Statistik', icon:'rencana',   html: ibadahStatsCard() },
  ].filter(s => s.html);
  if(!secs.some(s => s.id === ibSection)) ibSection = secs.length ? secs[0].id : '';
  const active = secs.find(s => s.id === ibSection);
  return `
    ${ibHero()}
    <nav class="ib-menu" role="tablist" aria-label="Menu ibadah">
      ${secs.map(s => `
        <button type="button" class="ib-menu-btn ${s.id === ibSection ? 'active' : ''}" role="tab"
          aria-selected="${s.id === ibSection ? 'true' : 'false'}" data-ib-sec="${s.id}">
          <span class="ib-menu-ic">${Ic(s.icon, 18)}</span>
          <span class="ib-menu-tx">${esc(s.label)}</span>
        </button>`).join('')}
    </nav>
    <div class="ib-panel" role="tabpanel" id="ibPanel" aria-label="${esc(active ? active.label : 'Ibadah')}">
      ${active ? active.html : ''}
    </div>
    <div class="note info" style="font-size:11.5px">
      Jadwal sholat dihitung sendiri dari posisi matahari (hisab) — tanpa internet.
      Untuk tarawih, Id, dan puasa Ramadhan, tetap ikuti pengumuman pemerintah setempat.
    </div>
  `;
}

/* ==========================================================================
   AL-QUR'AN — daftar surat & pembaca
   Teks dibundel di js/quran.js (114 surat: Arab, latin, terjemahan) supaya
   bisa dibaca offline penuh. Posisi baca, penanda, dan tanda selesai
   disimpan di settings.quran lewat Store.
   ========================================================================== */

let qrView = { mode:'list', surah:null, q:'', ayah:null };

/* Penghitung ayat tilawah harian: ayat baru yang terlewati saat membaca
   otomatis menambah log hari ini (settings.quran.log), lalu ditampilkan
   sebagai progres target di kartu Al-Qur'an dan bilah bawah pembaca. */
let qrTrack = { s: 0, max: 0 };

function qrLogToday(){
  const q = Store.getQuran();
  return (q.log && q.log[Store.todayKey()]) || 0;
}
function qrAddAyat(n){
  const add = Math.round(+n || 0);
  if(add <= 0) return qrLogToday();
  const q = Store.getQuran();
  const key = Store.todayKey();
  const log = Object.assign({}, q.log || {});
  log[key] = Math.min(2000, (log[key] || 0) + add);
  const keys = Object.keys(log).sort();
  while(keys.length > 180) delete log[keys.shift()];
  Store.setQuran({ log });
  return log[key];
}
/* Rekap 7 hari terakhir (paling lama → hari ini). */
function qrWeek(){
  const q = Store.getQuran();
  const log = q.log || {};
  const keys = Store.lastNDays(7);
  const labels = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
  return keys.map((k, i) => ({
    key: k,
    ayat: log[k] || 0,
    dow: labels[Store.parseKey(k).getDay()],
    today: i === keys.length - 1,
  }));
}
function qrTodaySummary(){
  const ib = Store.getIbadah(Store.todayKey());
  const todayA = qrLogToday();
  const parts = [];
  if(ib.pages) parts.push(ib.pages + ' halaman');
  if(todayA) parts.push(todayA + ' ayat');
  return parts.join(' · ');
}
/* Perbarui tulisan bilah bawah pembaca (halaman + progres ayat target). */
function qrPaintFoot(){
  const ib = Store.getIbadah(Store.todayKey());
  const q = Store.getQuran();
  const todayA = qrLogToday();
  const sub = $('#qrFootSub'), n = $('#qrFootN');
  if(sub) sub.textContent = (ib.pages || 0) + ' halaman · ' + (q.target ? todayA + '/' + q.target : todayA) + ' ayat';
  if(n) n.textContent = ib.pages || 0;
}

/* Teks Al-Qur'an (total ±3,3 MB) tidak ikut dimuat saat aplikasi dibuka.
   Data dipecah menjadi file kecil:
     js/quran-meta.js — daftar 114 surat (dipakai untuk kartu & daftar surat)
     js/quran-N.js    — ayat surat ke-N (dimuat saat surat itu dibuka)
   Setiap bagian otomatis tersimpan di cache service worker saat diakses,
   jadi kunjungan berikutnya instan. Setelah aplikasi terbuka, semua bagian
   diunduh diam-diam di latar belakang (quranPreload) supaya Al-Qur'an siap
   dibaca penuh — juga tanpa internet. */
let quranMetaPromise = null;
let quranLoad = { active:false, done:false, failed:false, known:false, pct:0 };
const quranSurahLoading = {};

/* Versi aset diambil dari src app.js supaya selalu sama dengan rilis ini. */
function quranVer(){
  const src = (document.querySelector('script[src*="js/app.js"]') || { getAttribute(){ return ''; } }).getAttribute('src') || '';
  const m = src.match(/[?&]v=(\d+)/);
  return m ? m[1] : '1';
}

/* Sisipkan <script> eksternal; selesai bila sudah terunduh & tereksekusi. */
function quranInject(url){
  return new Promise(resolve => {
    const s = document.createElement('script');
    s.src = url;
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => { if(s.parentNode) s.parentNode.removeChild(s); resolve(false); };
    document.head.appendChild(s);
  });
}

function quranPaintProgress(){
  const pctEl = document.getElementById('qrLoadPct');
  const barEl = document.getElementById('qrLoadBar');
  const fillEl = document.getElementById('qrLoadFill');
  const subEl = document.getElementById('qrLoadSub');
  const labelEl = document.getElementById('qrLoadLabel');
  if(!pctEl || !barEl || !fillEl) return;
  const st = quranLoad;
  barEl.classList.remove('indet', 'err', 'done');
  if(st.done){
    barEl.classList.add('done');
    fillEl.style.width = '100%';
    pctEl.textContent = '100%';
    if(labelEl) labelEl.textContent = "Al-Qur'an siap";
    if(subEl) subEl.textContent = 'Membuka tampilan…';
    return;
  }
  if(st.failed){
    barEl.classList.add('err');
    fillEl.style.width = '100%';
    pctEl.textContent = 'Gagal';
    if(labelEl) labelEl.textContent = 'Gagal memuat daftar surat';
    if(subEl) subEl.textContent = 'Periksa koneksi internet lalu coba lagi.';
    return;
  }
  if(st.known){
    fillEl.style.width = st.pct + '%';
    pctEl.textContent = st.pct + '%';
    if(labelEl) labelEl.textContent = "Mengunduh teks Al-Qur'an…";
    if(subEl) subEl.textContent = 'Surat dimuat bertahap; yang sudah dibuka bisa dibaca tanpa internet.';
  } else {
    barEl.classList.add('indet');
    fillEl.style.width = '38%';
    pctEl.textContent = '···';
    if(labelEl) labelEl.textContent = 'Memuat daftar surat…';
    if(subEl) subEl.textContent = 'Surat dimuat bertahap; yang sudah dibuka bisa dibaca tanpa internet.';
  }
}

/* Muat daftar surat (quran-meta.js). Dipanggil saat seksi Al-Qur'an dibuka. */
function ensureQuranMeta(){
  const q = window.QURAN;
  if(q && Array.isArray(q.meta) && q.meta.length) return Promise.resolve(true);
  if(quranMetaPromise) return quranMetaPromise;
  quranLoad = { active:true, done:false, failed:false, known:false, pct:0 };
  quranPaintProgress();
  quranMetaPromise = quranInject('js/quran-meta.js?v=' + quranVer()).then(ok => {
    const good = ok && !!(window.QURAN && Array.isArray(window.QURAN.meta) && window.QURAN.meta.length);
    quranLoad.active = false;
    quranLoad.done = !!good;
    quranLoad.failed = !good;
    if(good) quranLoad.pct = 100;
    quranMetaPromise = null;
    quranPaintProgress();
    return !!good;
  });
  return quranMetaPromise;
}

/* Muat ayat satu surat (quran-N.js). Satu unduhan untuk surat yang sama. */
function ensureQuranSurah(n){
  n = Math.round(+n);
  if(!n) return Promise.resolve(false);
  const q = window.QURAN;
  if(q && q.ayat && q.ayat[n]) return Promise.resolve(true);
  if(quranSurahLoading[n]) return quranSurahLoading[n];
  quranSurahLoading[n] = quranInject('js/quran-' + n + '.js?v=' + quranVer()).then(ok => {
    delete quranSurahLoading[n];
    return !!ok && !!(window.QURAN && window.QURAN.ayat && window.QURAN.ayat[n]);
  });
  return quranSurahLoading[n];
}

/* Unduh diam-diam semua bagian Al-Qur'an setelah aplikasi terbuka, pelan-pelan
   (satu surat tiap beberapa saat, istirahat saat tab tersembunyi/offline)
   supaya tidak mengganggu pemakaian. Hasilnya: Al-Qur'an langsung bisa dibuka
   dan tetap bisa dibaca tanpa internet. */
let quranPreloadStarted = false;
function quranPreload(){
  if(quranPreloadStarted) return;
  quranPreloadStarted = true;
  if(!isMuslim()) return;
  ensureQuranMeta().then(ok => {
    if(!ok) return;
    let n = 1;
    const next = () => {
      if(n > 114) return;
      if(!navigator.onLine){ setTimeout(next, 8000); return; }
      if(document.hidden){ setTimeout(next, 5000); return; }
      ensureQuranSurah(n).then(() => { n++; setTimeout(next, 300); });
    };
    setTimeout(next, 1200);
  });
}

function quranMeta(){
  const q = window.QURAN;
  return (q && Array.isArray(q.meta)) ? q.meta : [];
}
function quranSurah(n){
  const num = Math.round(+n);
  return quranMeta().find(s => s.n === num) || null;
}
function quranAyat(n){
  const q = window.QURAN;
  const list = q && q.ayat ? q.ayat[Math.round(+n)] : null;
  return Array.isArray(list) ? list : [];
}
function quranAyatTotal(){
  return quranMeta().reduce((a, s) => a + (s.ayat || 0), 0);
}
function qrTrim(s, max){
  let d = String(s || '').replace(/\s+/g, ' ').trim();
  if(d.length > max) d = d.slice(0, max).replace(/\s+\S*$/, '') + '…';
  return d;
}
function qrPlace(s){
  return String(s || '').toLowerCase() === 'mekah' ? 'Makkiyah' : 'Madaniyah';
}

/* ---------- Kartu masuk di tab Ibadah ---------- */

function quranCard(){
  const meta = quranMeta();
  if(!meta.length){
    const st = quranLoad;
    const failed = !st.active && st.failed;
    const known = st.known;
    const pct = known ? st.pct : 0;
    return `
      <div class="card" id="qrLoadingCard">
        <div class="card-head" style="margin-bottom:10px">
          <div class="card-title">${Ic('belajar',17)} Al-Qur'an</div>
        </div>
        <div class="qr-load-row">
          <span class="qr-load-t" id="qrLoadLabel">${failed
            ? 'Gagal memuat daftar surat'
            : 'Memuat daftar surat…'}</span>
          <span class="qr-load-p" id="qrLoadPct">${failed ? 'Gagal' : (known ? pct + '%' : '···')}</span>
        </div>
        <div class="qr-bar qr-load-bar ${failed ? 'err' : (known ? '' : 'indet')}" id="qrLoadBar">
          <i id="qrLoadFill" style="width:${failed ? 100 : (known ? pct : 38)}%"></i>
        </div>
        <div class="card-sub" id="qrLoadSub" style="margin-top:8px">${failed
          ? 'Periksa koneksi internet lalu coba lagi.'
          : 'Surat dimuat bertahap; yang sudah dibuka bisa dibaca tanpa internet.'}</div>
        ${failed ? `<button class="btn block soft sm" style="margin-top:12px" data-act="quran-open" data-s="1">Coba lagi</button>` : ''}
      </div>`;
  }
  const q = Store.getQuran();
  const nKhatam = Object.keys(q.khatam).length;
  const pct = meta.length ? Math.round(nKhatam / meta.length * 100) : 0;
  const last = q.last ? quranSurah(q.last.s) : null;

  /* Target & rekap tilawah mingguan */
  const target = q.target || 0;
  const todayA = qrLogToday();
  const week = qrWeek();
  const weekTotal = week.reduce((a, d) => a + d.ayat, 0);
  const hitDays = target ? week.filter(d => d.ayat >= target).length : 0;
  const weekMax = Math.max(1, target, ...week.map(d => d.ayat));
  const todayPct = target ? Math.min(100, Math.round(todayA / target * 100)) : 0;

  /* Daftar penanda ayat (satu per surat), urut nomor surat */
  const marks = Object.keys(q.marks || {})
    .map(k => ({ n: Math.round(+k), a: q.marks[k] }))
    .filter(m => quranSurah(m.n))
    .sort((a, b) => a.n - b.n)
    .map(m => ({ n: m.n, a: m.a, name: quranSurah(m.n).name }));

  const resumeS = last || quranSurah(1);
  const resumeA = last ? q.last.a : 1;

  return `
    <div class="card">
      <div class="card-head" style="margin-bottom:9px">
        <div class="card-title">${Ic('belajar',17)} Al-Qur'an</div>
        <span class="badge ${nKhatam ? 'green' : 'blue'}">${nKhatam}/${meta.length} surat</span>
      </div>
      <div class="qr-hint">114 surat lengkap — teks Arab, latin, dan terjemahan. Tersimpan di HP, bisa dibaca tanpa internet.</div>
      <button class="qr-resume" data-act="quran-open" data-s="${resumeS ? resumeS.n : 1}" data-a="${resumeA}">
        <span class="qr-resume-ic">${Ic('belajar',20)}</span>
        <span class="qr-resume-main">
          <span class="qr-resume-t">${last ? 'Lanjut baca' : 'Mulai membaca'}</span>
          <span class="qr-resume-s">${last
            ? esc(last.name) + ' · ayat ' + Math.min(q.last.a, last.ayat) + ' dari ' + last.ayat
            : 'Al-Fatihah · 7 ayat'}</span>
        </span>
        <span class="qr-resume-go">${Glyph('chevron',18)}</span>
      </button>
      <div class="qr-bar"><i style="width:${pct}%"></i></div>
      <div class="card-sub" style="margin-top:7px">${nKhatam
        ? pct + '% khatam · ' + nKhatam + ' surat sudah ditandai selesai'
        : 'Belum ada surat yang ditandai selesai'}</div>
    </div>

    <div class="card">
      <div class="card-head" style="margin-bottom:8px">
        <div class="card-title">${Ic('target',17)} Target tilawah</div>
        <button class="btn sm ghost" data-act="quran-target" style="height:30px;padding:0 10px;font-size:12px">${target ? 'Ubah' : 'Atur'}</button>
      </div>
      ${target ? `
        <div class="qr-tg-row">
          <div class="qr-tg-main">
            <b>${num(todayA)} <span>/ ${num(target)} ayat</span></b>
            <small>${todayA >= target
              ? 'Target hari ini tercapai — semoga istiqamah.'
              : 'Kurang ' + num(target - todayA) + ' ayat lagi untuk target hari ini.'}</small>
          </div>
          <span class="badge ${todayA >= target ? 'green' : 'blue'}">${todayPct}%</span>
        </div>
        <div class="qr-bar"><i style="width:${todayPct}%"></i></div>
      ` : `<div class="qr-hint" style="margin-bottom:0">Target harian sedang mati. Aktifkan supaya tilawah harianmu lebih terukur dan mudah dievaluasi tiap minggu.</div>`}
      <div class="qr-week-wrap">
        <div class="qr-week-head">
          <span>Rekap 7 hari terakhir</span>
          <b>${num(weekTotal)} ayat${target ? ' · ' + hitDays + '/7 hari tercapai' : ''}</b>
        </div>
        <div class="qr-week">
          ${week.map(d => `
            <div class="${[d.ayat > 0 ? 'hit' : '', d.today ? 'today' : ''].filter(Boolean).join(' ')}" title="${fmtShort(d.key)}: ${num(d.ayat)} ayat">
              <i><span style="height:${d.ayat ? Math.max(8, Math.round(d.ayat / weekMax * 100)) : 0}%"></span></i>
              <b>${d.today ? 'Ini' : d.dow}</b>
              <em>${d.ayat ? num(d.ayat) : '–'}</em>
            </div>`).join('')}
        </div>
      </div>
    </div>

    ${marks.length ? `
      <div class="card">
        <div class="card-head" style="margin-bottom:8px">
          <div class="card-title">${Ic('catatan',17)} Penanda ayat</div>
          <span class="badge blue">${marks.length} tersimpan</span>
        </div>
        <div class="card-sub" style="margin-bottom:9px">Tekan penanda untuk langsung membuka surat di ayat itu.</div>
        <div class="qr-mark-chips">
          ${marks.map(m => `
            <button class="qr-mark-chip" data-act="quran-open" data-s="${m.n}" data-a="${m.a}">
              ${esc(m.name)} <span>· ${m.a}</span>
            </button>`).join('')}
        </div>
      </div>` : ''}

    <button class="btn block soft sm" data-act="quran-list" style="margin-top:2px">
      ${Glyph('search',15)} Daftar 114 surat
    </button>`;
}

/* ---------- Sheet: atur target tilawah harian ---------- */

function openQuranTarget(){
  const cur = Store.getQuran().target || 0;
  const opts = [3, 5, 10, 15, 20, 30];
  const custom = cur > 0 && opts.indexOf(cur) < 0 ? cur : '';
  openSheet('Target tilawah', 'Berapa ayat yang ingin kamu baca tiap hari?', `
    <div class="note info" style="margin-bottom:12px">
      Progres dihitung otomatis saat kamu membaca di pembaca Al-Qur'an — setiap ayat baru yang terlewati menambah hitungan hari ini. Catatan halaman tetap bisa diatur manual di bilah bawah pembaca.
    </div>
    <div class="qr-target-opts">
      ${opts.map(v => `
        <button type="button" class="qr-target-opt ${cur === v ? 'on' : ''}" data-act="quran-target-set" data-v="${v}" aria-pressed="${cur === v}">
          <b>${v}</b><span>ayat / hari</span>
        </button>`).join('')}
      <button type="button" class="qr-target-opt ${cur === 0 ? 'on' : ''}" data-act="quran-target-set" data-v="0" aria-pressed="${cur === 0}">
        <b>Off</b><span>tanpa target</span>
      </button>
    </div>
    <div class="field" style="margin-top:14px">
      <label class="field-label">Atau isi sendiri (1–300 ayat)</label>
      <div class="qr-target-custom">
        <input class="input" id="qrTargetCustom" type="number" inputmode="numeric" min="1" max="300" placeholder="mis. 8" value="${custom}">
        <button type="button" class="btn sm" data-act="quran-target-custom">Simpan</button>
      </div>
      <div class="field-hint">Tips: 1 halaman mushaf ±10–15 ayat. Mulai kecil dan konsisten lebih baik daripada besar tapi jarang.</div>
    </div>
  `);
}

/* ======================================================================
   LAPORAN BULANAN SIAP CETAK
   ====================================================================== */

function openReportSheet(){
  const now = new Date();
  const cur = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  openSheet('Laporan bulanan', 'Pilih bulan, lalu cetak atau simpan sebagai PDF.', `
    <div class="note info" style="margin-bottom:12px">
      Rekap otomatis gabungan: kalori &amp; nutrisi, berat, air, aktivitas, tilawah &amp; ibadah, dan keuangan Monetra. Disusun rapi untuk dicetak kertas A4.
    </div>
    <div class="field">
      <label class="field-label">Bulan laporan</label>
      <input class="input" id="rpMonth" type="month" value="${cur}" min="2020-01" max="${cur}">
    </div>
    <button class="btn block" style="margin-top:8px" data-act="report-build">${Ic('rencana',17)} Buat laporan</button>
  `);
}

/* Kunci tanggal (YYYY-MM-DD) untuk seluruh hari pada bulan ym. */
function reportMonthKeys(ym){
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  const n = new Date(y, m, 0).getDate();
  const keys = [];
  for(let d = 1; d <= n; d++) keys.push(ym + '-' + String(d).padStart(2, '0'));
  return keys;
}

/* Ringkasan keuangan bulan itu dari data Monetra. */
function reportFinance(ym){
  const f = Store.getFinance();
  let income = 0, expense = 0, transfer = 0, billsPaid = 0;
  const byCat = {};
  (f.txs || []).forEach(t => {
    if(String(t.date || '').slice(0, 7) !== ym) return;
    if(t.type === 'income') income += t.amount || 0;
    else if(t.type === 'expense'){ expense += t.amount || 0; byCat[t.category] = (byCat[t.category] || 0) + (t.amount || 0); }
    else transfer += t.amount || 0;
  });
  (f.bills || []).forEach(b => { if(b.lastPaidMonth === ym) billsPaid++; });
  const cats = Object.keys(byCat)
    .map(k => ({ k, v: byCat[k] }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 4);
  return { income, expense, transfer, net: income - expense, cats, billsPaid };
}

function rpStat(v, label){
  return `<div class="rp-stat"><b>${v}</b><span>${label}</span></div>`;
}

function openReport(ym){
  const el = $('#report');
  if(!el) return;
  el.hidden = false;
  document.body.style.overflow = 'hidden';
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1;
  $('#reportSub').textContent = (BULAN[m] || '') + ' ' + y + ' · siap dicetak / disimpan PDF';
  $('#reportBody').innerHTML = buildReportHtml(ym);
  const body = $('#reportBody');
  if(body) body.scrollTop = 0;
}

function closeReport(){
  const el = $('#report');
  if(!el) return;
  el.hidden = true;
  document.body.style.overflow = '';
}

function buildReportHtml(ym){
  const prof = Store.getProfile() || {};
  const keys = reportMonthKeys(ym);
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1;

  /* Nutrisi, air, aktivitas, berat, catatan */
  let kcalTot = 0, kcalDays = 0, protTot = 0, carbTot = 0, fatTot = 0, fiberTot = 0;
  let waterTot = 0, waterDays = 0, waterHit = 0;
  let actDays = 0, actKcal = 0;
  let weighDays = 0, firstW = null, lastW = null, minW = null, maxW = null;
  let lastNote = '';
  const wp = Engine.waterPlan(prof);
  const waterTarget = wp.total || 0;
  keys.forEach(k => {
    const day = Store.getDay(k);
    if(!day) return;
    const it = Engine.sumIntake(day.meals);
    if(it.kcal > 0){
      kcalTot += it.kcal; kcalDays++;
      protTot += it.protein; carbTot += it.carb; fatTot += it.fat; fiberTot += it.fiber;
    }
    if(day.water){ waterTot += day.water; waterDays++; if(waterTarget && day.water >= waterTarget) waterHit++; }
    if(day.activities && day.activities.length){ actDays++; actKcal += day.activities.reduce((a, b) => a + (b.kcal || 0), 0); }
    if(day.weight){
      const w = day.weight;
      if(firstW === null) firstW = w;
      lastW = w;
      weighDays++;
      if(minW === null || w < minW) minW = w;
      if(maxW === null || w > maxW) maxW = w;
    }
    if(day.note) lastNote = day.note;
  });

  /* Ibadah & tilawah */
  let prayers = 0, deeds = 0, pages = 0, fastDays = 0, ayat = 0;
  const qlog = Store.getQuran().log || {};
  keys.forEach(k => {
    const v = Store.getIbadah(k);
    if(v){
      prayers += Object.keys(v.prayers || {}).length;
      deeds += Object.keys(v.deeds || {}).length;
      pages += v.pages || 0;
      if(v.fast) fastDays++;
    }
    if(qlog[k]) ayat += qlog[k];
  });
  const khatam = Object.keys(Store.getQuran().khatam || {}).length;

  const fin = reportFinance(ym);
  const musl = !!prof.muslim;
  const avgKcal = kcalDays ? Math.round(kcalTot / kcalDays) : 0;
  const avgProt = kcalDays ? Math.round(protTot / kcalDays * 10) / 10 : 0;
  const avgWater = waterDays ? Math.round(waterTot / waterDays) : 0;
  const dW = (firstW !== null && lastW !== null) ? Math.round((lastW - firstW) * 10) / 10 : null;
  const wDelta = dW === null ? '—' : (dW > 0 ? '+' : '') + num(dW, 1) + ' kg';
  const meta = [
    'Disusun ' + fmtLong(Store.todayKey()),
    prof.name ? 'Atas nama ' + esc(prof.name) : '',
  ].filter(Boolean).join(' · ');

  return `
    <div class="rp-head">
      <div class="rp-brand">SYLA</div>
      <h1 class="rp-h1">Laporan Bulanan</h1>
      <div class="rp-h2">${BULAN[m] || ''} ${y}</div>
      <div class="rp-meta">${meta}</div>
    </div>

    <div class="rp-grid">
      <section class="rp-card">
        <h2 class="rp-card-h">Kalori &amp; nutrisi</h2>
        <div class="rp-stats">
          ${rpStat(num(avgKcal), 'rata-rata kkal / hari')}
          ${rpStat(num(kcalTot), 'total kkal tercatat')}
          ${rpStat(kcalDays + '/' + keys.length, 'hari ada catatan makan')}
          ${rpStat(num(avgProt) + ' g', 'protein / hari')}
          ${rpStat(num(kcalDays ? Math.round(carbTot / kcalDays) : 0) + ' g', 'karbohidrat / hari')}
          ${rpStat(num(kcalDays ? Math.round(fatTot / kcalDays) : 0) + ' g', 'lemak / hari')}
        </div>
      </section>

      <section class="rp-card">
        <h2 class="rp-card-h">Berat badan</h2>
        <div class="rp-stats">
          ${rpStat(firstW !== null ? num(firstW, 1) + ' kg' : '—', 'awal bulan')}
          ${rpStat(lastW !== null ? num(lastW, 1) + ' kg' : '—', 'akhir bulan')}
          ${rpStat(wDelta, 'perubahan')}
          ${rpStat(minW !== null ? num(minW, 1) + ' kg' : '—', 'terendah')}
          ${rpStat(maxW !== null ? num(maxW, 1) + ' kg' : '—', 'tertinggi')}
          ${rpStat(num(weighDays), 'hari ditimbang')}
        </div>
      </section>

      <section class="rp-card">
        <h2 class="rp-card-h">Air minum</h2>
        <div class="rp-stats">
          ${rpStat(num(waterTot) + ' ml', 'total tercatat')}
          ${rpStat(num(avgWater) + ' ml', 'rata-rata / hari')}
          ${rpStat(num(waterDays), 'hari tercatat')}
          ${rpStat(waterTarget ? waterHit + '/' + waterDays : '—', 'hari capai target')}
        </div>
      </section>

      <section class="rp-card">
        <h2 class="rp-card-h">Aktivitas</h2>
        <div class="rp-stats">
          ${rpStat(num(actDays), 'hari olahraga / gerak')}
          ${rpStat(num(actKcal) + ' kkal', 'total terbakar')}
          ${rpStat(num(kcalDays ? Math.round(actKcal / Math.max(1, actDays)) : 0) + ' kkal', 'rata-rata / sesi')}
        </div>
      </section>

      ${musl ? `
      <section class="rp-card">
        <h2 class="rp-card-h">Tilawah &amp; ibadah</h2>
        <div class="rp-stats">
          ${rpStat(num(pages), 'halaman tilawah')}
          ${rpStat(num(ayat), 'ayat tilawah')}
          ${rpStat(num(prayers), 'sholat wajib')}
          ${rpStat(num(deeds), 'amalan sunnah')}
          ${rpStat(num(fastDays), 'hari puasa')}
          ${rpStat(num(khatam), 'surat khatam')}
        </div>
      </section>` : ''}

      <section class="rp-card">
        <h2 class="rp-card-h">Keuangan Monetra</h2>
        <div class="rp-stats">
          ${rpStat('Rp ' + num(fin.income), 'pemasukan')}
          ${rpStat('Rp ' + num(fin.expense), 'pengeluaran')}
          ${rpStat('Rp ' + num(fin.transfer), 'transfer antar dompet')}
          ${rpStat('Rp ' + num(fin.net), 'selisih bulan ini')}
          ${rpStat(num(fin.billsPaid), 'tagihan dibayar')}
        </div>
        ${fin.cats.length ? `
          <div class="rp-cats">
            <div class="rp-cats-h">Kategori pengeluaran terbesar</div>
            ${fin.cats.map(c => `
              <div class="rp-cat-row"><span>${esc(catLabelRpt(c.k))}</span><b>Rp ${num(c.v)}</b></div>`).join('')}
          </div>` : ''}
      </section>
    </div>

    ${lastNote ? `
      <section class="rp-card rp-note">
        <h2 class="rp-card-h">Catatan terakhir</h2>
        <p>${esc(lastNote)}</p>
      </section>` : ''}

    <div class="rp-foot">Dibuat oleh SYLA · data tersimpan pribadi di perangkat ini</div>
  `;
}

/* Label kategori Monetra (fallback teks bila map modul tidak tersedia). */
function catLabelRpt(id){
  const labels = {
    'makan':'Makan & Minum', 'transport':'Transportasi', 'belanja':'Belanja',
    'tagihan':'Tagihan & Utilitas', 'rumah':'Rumah & Sewa', 'kesehatan':'Kesehatan',
    'hiburan':'Hiburan', 'pendidikan':'Pendidikan', 'lain':'Lainnya',
    'lain-in':'Pemasukan lain', 'gaji':'Gaji', 'transfer':'Transfer',
  };
  return labels[id] || String(id || 'Lainnya');
}

/* ---------- Overlay pembaca ---------- */

function quranOpen(surah, ayah){
  if(!isMuslim()){ toast('Fitur ibadah sedang dinonaktifkan'); return; }
  const el = $('#quran');
  if(!el) return;
  qrView = { mode:'list', surah:null, q:'', ayah:null };
  el.hidden = false;
  document.body.style.overflow = 'hidden';
  const s = surah ? quranSurah(surah) : null;
  if(s){
    const q = Store.getQuran();
    const want = Math.round(+ayah) || 0;
    const resume = want > 0 ? want : ((q.last && q.last.s === s.n) ? q.last.a : 0);
    quranOpenSurah(s.n, resume);
  } else {
    renderQuran();
  }
}

function quranClose(){
  const el = $('#quran');
  if(!el) return;
  qrSavePos();
  qrTrack = { s: 0, max: 0 };
  el.hidden = true;
  el.querySelector('.qr-body').innerHTML = '';
  document.body.style.overflow = '';
  /* kartu di tab Ibadah ikut memperbarui progres — jaga posisi gulir
     supaya pengguna tidak terlempar ke atas halaman */
  if(currentTab === 'ibadah'){
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }
}

function quranShowList(){
  qrSavePos();
  qrTrack = { s: 0, max: 0 };
  qrView.mode = 'list';
  qrView.surah = null;
  qrView.ayah = null;
  renderQuran();
  const body = $('#qrBody');
  if(body) body.scrollTop = 0;
}

/* Ayat teratas yang sedang terlihat — dipakai untuk menyimpan posisi baca. */
function qrTopAyah(){
  const body = $('#qrBody');
  if(!body || qrView.mode !== 'read') return 0;
  const top = body.getBoundingClientRect().top;
  let cur = 1;
  $$('#qrBody .qr-ay').forEach(row => {
    if(row.getBoundingClientRect().top - top <= 72) cur = +row.dataset.a || cur;
  });
  return cur;
}

function qrSavePos(){
  const cur = qrTopAyah();
  if(!cur || !qrView.surah) return;
  /* Ayat baru yang terlewati (melewati posisi terjauh sesi ini) dihitung
     sebagai tilawah hari ini. Mundur ke atas tidak mengurangi hitungan. */
  if(qrTrack.s === qrView.surah && cur > qrTrack.max){
    qrAddAyat(cur - qrTrack.max);
    qrTrack.max = cur;
    qrPaintFoot();
  }
  const q = Store.getQuran();
  if(!q.last || q.last.s !== qrView.surah || q.last.a !== cur){
    Store.setQuran({ last: { s: qrView.surah, a: cur } });
  }
}

async function quranOpenSurah(n, ayah){
  const s = quranSurah(n);
  if(!s) return;
  qrSavePos();
  /* Buka surat lain dulu kalau sedang membuka yang beda — hanya satu yang
     boleh dimuat sekaligus supaya posisi & log tilawah tetap konsisten. */
  if(qrView.mode === 'read' && qrView.surah !== s.n){
    qrTrack = { s: 0, max: 0 };
  }
  const body = $('#qrBody');
  if(body) body.innerHTML = '<div class="qr-empty">Memuat surat <b>' + esc(s.name) + '</b>…</div>';

  const ok = await ensureQuranSurah(s.n);
  if(!ok){
    toast("Gagal memuat surat " + esc(s.name) + '. Periksa koneksi lalu coba lagi.');
    quranShowList();
    return;
  }
  const q = Store.getQuran();
  const start = Math.max(1, Math.min(s.ayat, ayah || q.marks[s.n] || 1));
  qrView.mode = 'read';
  qrView.surah = s.n;
  qrView.ayah = start > 1 ? start : null;
  Store.setQuran({ last: { s: s.n, a: start } });
  qrTrack = { s: s.n, max: start };
  renderQuran();

  if(!body) return;
  body.scrollTop = 0;
  /* Lanjut dari penanda/posisi terakhir kalau bukan ayat 1 */
  if(start > 1){
    const row = $('#qrAy' + start);
    if(row) row.scrollIntoView({ block: 'center' });
  }
}

function renderQuran(){
  const el = $('#quran');
  if(!el || el.hidden) return;

  const meta = quranMeta();
  const titleEl = $('#qrTitle'), subEl = $('#qrSub'), markEl = $('#qrMark');
  const footEl = $('#qrFoot');

  if(!meta.length){
    titleEl.textContent = "Al-Qur'an";
    subEl.textContent = 'Teks belum tersedia';
    markEl.hidden = true;
    footEl.hidden = true;
    $('#qrBody').innerHTML = '<div class="qr-empty">Teks Al-Qur\'an belum termuat. Muat ulang aplikasi sekali saat online.</div>';
    return;
  }

  const s = qrView.mode === 'read' ? quranSurah(qrView.surah) : null;

  if(s){
    titleEl.textContent = s.name;
    subEl.textContent = 'Surat ke-' + s.n + ' · ' + s.ayat + ' ayat · ' + qrPlace(s.place);
    markEl.hidden = false;
    markEl.dataset.s = s.n;
    const on = !!Store.getQuran().marks[s.n];
    markEl.classList.toggle('on', on);
    markEl.setAttribute('aria-label', on ? 'Hapus penanda ayat' : 'Tandai posisi baca');
  } else {
    titleEl.textContent = "Al-Qur'an";
    subEl.textContent = meta.length + ' surat · ' + num(quranAyatTotal()) + ' ayat';
    markEl.hidden = true;
    markEl.classList.remove('on');
  }

  const body = $('#qrBody');
  body.innerHTML = s ? quranReadHtml(s) : quranListHtml();

  /* Bilah tilawah hanya relevan saat membaca */
  if(s){
    footEl.hidden = false;
    qrPaintFoot();
  } else {
    footEl.hidden = true;
  }
}

function quranListHtml(){
  const meta = quranMeta();
  const q = Store.getQuran();
  const last = q.last ? quranSurah(q.last.s) : null;
  const nKhatam = Object.keys(q.khatam).length;
  const pct = meta.length ? Math.round(nKhatam / meta.length * 100) : 0;

  return `
    ${last ? `
      <button class="qr-resume" data-qr="open" data-s="${last.n}">
        <span class="qr-resume-ic">${Ic('belajar',20)}</span>
        <span class="qr-resume-main">
          <span class="qr-resume-t">Lanjut baca</span>
          <span class="qr-resume-s">${esc(last.name)} · ayat ${Math.min(q.last.a, last.ayat)} dari ${last.ayat}</span>
        </span>
        <span class="qr-resume-go">${Glyph('chevron',18)}</span>
      </button>` : ''}
    <div class="qr-search">
      ${Glyph('search',17)}
      <input id="qrSearch" class="qr-input" type="search" inputmode="search" autocomplete="off"
        placeholder="Cari surat: nama, arti, atau nomor" value="${esc(qrView.q)}">
    </div>
    <div class="qr-prog">
      <div class="qr-prog-l"><b>${nKhatam}</b><span>dari ${meta.length} surat ditandai selesai</span></div>
      <div class="qr-bar"><i style="width:${pct}%"></i></div>
    </div>
    <div id="qrList">${quranListItems(qrView.q)}</div>`;
}

function quranListItems(q){
  const meta = quranMeta();
  const st = Store.getQuran();
  const needle = String(q || '').trim().toLowerCase();

  const list = needle
    ? meta.filter(s =>
        s.name.toLowerCase().indexOf(needle) >= 0 ||
        String(s.n) === needle ||
        String(s.arti || '').toLowerCase().indexOf(needle) >= 0 ||
        String(s.ar || '').indexOf(needle) >= 0)
    : meta;

  if(!list.length) return '<div class="qr-empty">Tidak ada surat yang cocok dengan "' + esc(q) + '".</div>';

  return '<div class="qr-surahs">' + list.map(s => {
    const done = !!st.khatam[s.n];
    const mark = st.marks[s.n];
    return `
      <button class="qr-surah${done ? ' done' : ''}" data-qr="open" data-s="${s.n}">
        <span class="qr-num">${s.n}</span>
        <span class="qr-surah-main">
          <span class="qr-surah-t">${esc(s.name)}</span>
          <span class="qr-surah-s">${esc(s.arti)} · ${s.ayat} ayat</span>
        </span>
        <span class="qr-surah-ar" dir="rtl" lang="ar">${esc(s.ar)}</span>
        ${done ? `<span class="qr-done">${Glyph('check',15)}</span>`
          : mark ? `<span class="qr-mark">${mark}</span>` : ''}
      </button>`;
  }).join('') + '</div>';
}

function quranReadHtml(s){
  const q = Store.getQuran();
  const ayat = quranAyat(s.n);
  const done = !!q.khatam[s.n];
  const mark = q.marks[s.n];
  const prev = quranSurah(s.n - 1);
  const next = quranSurah(s.n + 1);

  return `
    <div class="qr-head">
      <div class="qr-head-ar" dir="rtl" lang="ar">${esc(s.ar)}</div>
      <div class="qr-head-t">${esc(s.name)} <span>· ${esc(s.arti)}</span></div>
      <div class="qr-head-s">${s.ayat} ayat · turun di ${esc(s.place)}</div>
      <div class="qr-head-actions">
        <button class="btn sm ${done ? 'soft' : 'ghost'}" data-qr="khatam" data-s="${s.n}">
          ${done ? Glyph('check',14) + ' Selesai' : 'Tandai selesai'}
        </button>
        <button class="btn sm ghost" data-qr="mark" data-s="${s.n}">
          ${Glyph('bookmark',14)} ${mark ? 'Ayat ' + mark : 'Tandai posisi'}
        </button>
      </div>
      <div class="qr-toggles">
        <button class="qr-tg${q.showLatin ? ' on' : ''}" data-qr="latin">Latin</button>
        <button class="qr-tg${q.showArti ? ' on' : ''}" data-qr="arti">Terjemahan</button>
      </div>
      ${s.desc ? `<details class="qr-desc"><summary>Tentang surat ini</summary><p>${esc(qrTrim(s.desc, 380))}</p></details>` : ''}
    </div>
    ${s.n !== 1 && s.n !== 9 ? `
      <div class="qr-basmalah" dir="rtl" lang="ar">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</div>` : ''}
    <div class="qr-ayat">
      ${ayat.map((a, i) => {
        const no = i + 1;
        return `
          <div class="qr-ay${qrView.ayah === no ? ' focus' : ''}" id="qrAy${no}"
               data-qr="ayah" data-s="${s.n}" data-a="${no}">
            <div class="qr-ay-no">${no}</div>
            <div class="qr-ay-ar" dir="rtl" lang="ar">${esc(a[0])}</div>
            ${q.showLatin && a[1] ? `<div class="qr-ay-lat">${esc(a[1])}</div>` : ''}
            ${q.showArti && a[2] ? `<div class="qr-ay-id">${esc(a[2])}</div>` : ''}
          </div>`;
      }).join('')}
    </div>
    <div class="qr-nav">
      ${prev ? `<button class="btn ghost sm" data-qr="open" data-s="${prev.n}">← ${esc(prev.name)}</button>` : '<span></span>'}
      ${next ? `<button class="btn ghost sm" data-qr="open" data-s="${next.n}">${esc(next.name)} →</button>` : '<span></span>'}
    </div>`;
}

/* ---------- Aksi di overlay ---------- */

function onQuranClick(e){
  const btn = e.target.closest('[data-qr]');
  if(!btn) return;
  const act = btn.dataset.qr;
  const s = Math.round(+(btn.dataset.s)) || qrView.surah || 0;

  if(act === 'close'){ quranClose(); return; }
  if(act === 'back'){
    if(qrView.mode === 'read') quranShowList();
    else quranClose();
    return;
  }
  if(act === 'open'){
    if(!s) return;
    const q = Store.getQuran();
    /* Buka lagi surat yang sama → lanjutkan dari posisi terakhir;
       surat lain → mulai dari penanda, kalau tidak ada dari ayat 1. */
    const at = (q.last && q.last.s === s) ? q.last.a : 0;
    quranOpenSurah(s, at);
    return;
  }

  if(act === 'ayah'){
    const no = Math.round(+(btn.dataset.a)) || 1;
    qrView.ayah = no;
    if(qrView.surah){
      if(qrTrack.s === qrView.surah && no > qrTrack.max){
        qrAddAyat(no - qrTrack.max);
        qrTrack.max = no;
        qrPaintFoot();
      } else if(qrTrack.s !== qrView.surah){
        qrTrack = { s: qrView.surah, max: no };
      }
    }
    Store.setQuran({ last: { s: qrView.surah, a: no } });
    $$('#qrBody .qr-ay.focus').forEach(x => x.classList.remove('focus'));
    btn.classList.add('focus');
    const sm = quranSurah(qrView.surah);
    toast('Posisi tersimpan: ' + (sm ? sm.name : '') + ' ayat ' + no);
    return;
  }

  if(act === 'latin' || act === 'arti'){
    const q = Store.getQuran();
    Store.setQuran(act === 'latin' ? { showLatin: !q.showLatin } : { showArti: !q.showArti });
    const body = $('#qrBody');
    const top = body ? body.scrollTop : 0;
    renderQuran();
    if(body) body.scrollTop = top;
    return;
  }

  if(act === 'khatam'){
    const q = Store.getQuran();
    const k = Object.assign({}, q.khatam);
    const sm = quranSurah(s);
    if(k[s]) delete k[s];
    else {
      k[s] = 1;
      /* Tandai selesai = seluruh surat dibaca. Sisa ayat yang belum
         terhitung di sesi ini ditambahkan ke tilawah hari ini. */
      if(sm){
        const seen = (qrView.mode === 'read' && qrView.surah === s)
          ? Math.max(1, qrTrack.s === s ? qrTrack.max : 1)
          : 1;
        const rest = Math.max(0, sm.ayat - (seen - 1));
        if(rest > 0) qrAddAyat(rest);
        if(qrView.mode === 'read' && qrView.surah === s) qrTrack = { s, max: sm.ayat };
      }
    }
    Store.setQuran({ khatam: k });
    renderQuran();
    toast(k[s] ? (sm ? sm.name : 'Surat') + ' ditandai selesai' : 'Tanda selesai dihapus');
    return;
  }

  if(act === 'mark'){
    const q = Store.getQuran();
    const marks = Object.assign({}, q.marks);
    if(marks[s]) delete marks[s];
    else {
      /* Tandai ayat yang sedang terlihat di layar (bukan posisi lama). */
      const cur = (qrView.mode === 'read' && qrView.surah === s) ? qrTopAyah() : 0;
      const at = cur || ((q.last && q.last.s === s) ? q.last.a : 1);
      marks[s] = Math.max(1, at);
      if(qrView.mode === 'read' && qrView.surah === s) Store.setQuran({ last: { s, a: marks[s] } });
    }
    Store.setQuran({ marks });
    renderQuran();
    toast(marks[s] ? 'Penanda di ayat ' + marks[s] : 'Penanda dihapus');
    return;
  }

  if(act === 'pages'){
    const step = Math.round(+(btn.dataset.step)) || 0;
    const cur = Store.getIbadah(Store.todayKey());
    const nextPages = Math.max(0, Math.min(999, (cur.pages || 0) + step));
    Store.setIbadah(Store.todayKey(), { pages: nextPages });
    qrPaintFoot();
    toast(nextPages ? 'Tilawah hari ini: ' + nextPages + ' halaman' : 'Catatan tilawah dikosongkan');
    return;
  }
}

function onQuranInput(e){
  const t = e.target;
  if(!t || t.id !== 'qrSearch') return;
  qrView.q = t.value;
  const box = $('#qrList');
  if(box) box.innerHTML = quranListItems(t.value);
}

/* Simpan posisi baca saat menggulir: ayat teratas yang masih terlihat.
   Ditunda sedikit supaya localStorage tidak ditulis tiap frame. */
let qrScrollT = null;
function onQuranScroll(){
  if(qrView.mode !== 'read' || !qrView.surah) return;
  clearTimeout(qrScrollT);
  qrScrollT = setTimeout(qrSavePos, 500);
}

/* ---------- Sheet: pengaturan sholat ---------- */

function openPrayerSettings(){
  const cfg = prayerCfg();
  const nstat = Notify.status();
  const notifyOn = !!Store.getSettings().notifyPrayer && nstat.ok;
  const methods = Object.keys(Prayer.METHODS).map(k => {
    const m = Prayer.METHODS[k];
    return `
      <button class="met ${cfg.method === k ? 'on' : ''}" data-act="prayer-method" data-method="${k}">
        <div class="met-main">
          <div class="met-t">${esc(m.label)}</div>
          <div class="met-s">${esc(m.note)}</div>
        </div>
        <span class="met-ck"></span>
      </button>`;
  }).join('');

  openSheet('Jadwal sholat', 'Semua dihitung di HP-mu, tanpa internet.', `
    <div class="field">
      <label class="field-label">Lokasi</label>
      <button class="opt" data-act="prayer-pick-city" style="margin-bottom:8px">
        <div class="avatar" style="width:38px;height:38px">${Ic('pin',21)}</div>
        <div class="opt-main">
          <div class="opt-title">${esc(Places.placeName(cfg.city))}</div>
          <div class="opt-sub">${cfg.city.prov ? esc(cfg.city.prov) + ' · ' : ''}${Places.tzLabel(cfg.city.tz)} · ${num(cfg.city.lat,3)}, ${num(cfg.city.lng,3)}</div>
        </div>
        <span class="opt-arrow">${Glyph('chevron',15)}</span>
      </button>
      <button class="btn block ghost sm" data-act="prayer-use-gps">${Ic('pin',18)} Pakai lokasi GPS saat ini</button>
      <div class="field-hint">GPS lebih akurat bila kamu sedang di luar kota. Tanpa izin lokasi, atur manual: provinsi → kota/kabupaten → kecamatan.</div>
    </div>

    <div class="field">
      <label class="field-label">Metode hisab</label>
      ${methods}
      <div class="field-hint">Kemenkes RI paling cocok untuk Indonesia. Selisih antar metode biasanya 1–2 menit.</div>
    </div>

    <div class="field">
      <label class="field-label">Madzhab Ashar</label>
      <div class="seg">
        <button type="button" class="${cfg.asr !== 2 ? 'on' : ''}" data-act="prayer-asr" data-asr="1">Syafi'i (1×)</button>
        <button type="button" class="${cfg.asr === 2 ? 'on' : ''}" data-act="prayer-asr" data-asr="2">Hanafi (2×)</button>
      </div>
      <div class="field-hint">Syafi'i: panjang bayangan = tinggi benda. Hanafi: dua kali tinggi benda (Ashar lebih siang).</div>
    </div>

    <div class="field">
      <label class="field-label">Koreksi kalender Hijriah</label>
      <div class="seg">
        ${[-2,-1,0,1,2].map(v => `<button type="button" class="${cfg.hijriOffset === v ? 'on' : ''}" data-act="hijri-offset" data-off="${v}">${v > 0 ? '+' + v : v}</button>`).join('')}
      </div>
      <div class="field-hint">
        Hisab bisa beda ±1 hari dari pengumuman Kemenag. Kalau tanggal Hijriah di aplikasi meleset, geser di sini.
      </div>
    </div>

    <div class="routine-toggle" style="padding:0;margin-bottom:14px">
      <div>
        <div style="font-size:13px;font-weight:600">Pengingat di Hari Ini</div>
        <div style="font-size:11.5px;color:var(--ink-3)">Kartu maskot muncul sebelum adzan</div>
      </div>
      <button class="switch ${cfg.notify ? 'on' : ''}" data-act="prayer-notify" aria-pressed="${cfg.notify}" aria-label="Aktifkan pengingat sholat"><i></i></button>
    </div>

    <div class="routine-toggle" style="padding:0;margin-bottom:10px">
      <div>
        <div style="font-size:13px;font-weight:600">Notifikasi di luar aplikasi</div>
        <div style="font-size:11.5px;color:var(--ink-3)">Bunyi/pesan saat sholat berikutnya</div>
      </div>
      <button class="switch ${notifyOn ? 'on' : ''}" data-act="prayer-push" aria-pressed="${notifyOn}" aria-label="Aktifkan notifikasi sholat"><i></i></button>
    </div>

    ${(Store.getProfile() || {}).sex !== 'male' ? `
    <div class="routine-toggle" style="padding:0;margin-bottom:10px">
      <div>
        <div style="font-size:13px;font-weight:600">Libur saat haid</div>
        <div style="font-size:11.5px;color:var(--ink-3)">Saat haid, pengingat &amp; checklist sholat tidak dihitung</div>
      </div>
      <button class="switch ${cfg.haidLibur ? 'on' : ''}" data-act="prayer-haid" aria-pressed="${cfg.haidLibur}" aria-label="Aktifkan libur sholat saat haid"><i></i></button>
    </div>` : ''}

    <div class="note ${nstat.ok ? 'info' : 'warn'}" style="font-size:11.5px;margin-bottom:14px">
      ${esc(nstat.text)}
    </div>

    <div class="note info" style="font-size:11.5px">
      Aplikasi tidak bisa membunyikan adzan saat tertutup (tanpa server push).
      Pengingat tampil sebagai kartu saat aplikasi dibuka.
    </div>
  `);
}

/* ---------- Sheet: Atur lokasi (provinsi → kota → kecamatan) ---------- */

let locPick = null;

const LOC_KIND = {
  prov:     { title: 'Pilih provinsi',        ph: 'Cari provinsi…',          unit: 'provinsi' },
  city:     { title: 'Pilih kota/kabupaten',  ph: 'Cari kota atau kabupaten…', unit: 'kota/kabupaten' },
  district: { title: 'Pilih kecamatan',       ph: 'Cari kecamatan…',         unit: 'kecamatan' },
};

function openCityPicker(from){
  cityPickReturn = from === 'weather' ? 'weather' : 'prayer';
  locPick = { step: 'prov', prov: null, city: null };
  renderCityPicker();
}

function locPickItem(kind, x, on, lp){
  if(kind === 'prov'){
    return `
      <button type="button" class="loc-item" data-loc-prov="${esc(x.name)}" data-q="${esc(x.name.toLowerCase())}">
        <span class="loc-main">
          <span class="loc-n">${esc(x.name)}</span>
          <span class="loc-s">${x.cities.length} kota/kabupaten</span>
        </span>
        <span class="loc-tz">${Places.tzLabel(x.tz)}</span>
      </button>`;
  }
  if(kind === 'city'){
    return `
      <button type="button" class="loc-item ${on ? 'on' : ''}" data-loc-city="${esc(x.name)}" data-q="${esc((x.short + ' ' + x.name).toLowerCase())}">
        <span class="loc-main">
          <span class="loc-n">${esc(x.short)}</span>
          <span class="loc-s">${x.districts.length} kecamatan</span>
        </span>
        <span class="loc-type">${esc(x.type)}</span>
      </button>`;
  }
  return `
    <button type="button" class="loc-item ${on ? 'on' : ''}" data-loc-district="${esc(x.name)}" data-q="${esc(x.name.toLowerCase())}">
      <span class="loc-main"><span class="loc-n">${esc(x.name)}</span></span>
      ${on ? `<span class="loc-check">${Glyph('check', 16)}</span>` : ''}
    </button>`;
}

function renderCityPicker(){
  if(!locPick) return;
  const lp = locPick;
  const cur = prayerCfg().city || {};
  const kind = lp.step;
  const meta = LOC_KIND[kind];
  const list = kind === 'city' ? lp.prov.cities : kind === 'district' ? lp.city.districts : Places.PROVINCES;

  const crumb = (step, label, value, enabled) => {
    const active = step === kind;
    const inner = `<small>${label}</small><b>${esc(value)}</b>`;
    if(active) return `<div class="loc-crumb on" aria-current="step">${inner}</div>`;
    if(enabled) return `<button type="button" class="loc-crumb done" data-loc-step="${step}">${inner}</button>`;
    return `<div class="loc-crumb">${inner}</div>`;
  };
  const sep = `<span class="loc-sep" aria-hidden="true">${Glyph('chevron', 11)}</span>`;
  const crumbs =
    crumb('prov', 'Provinsi', lp.prov ? lp.prov.name : 'Pilih', !!lp.prov) + sep +
    crumb('city', 'Kota/Kab.', lp.city ? lp.city.short : 'Pilih', !!lp.city) + sep +
    crumb('district', 'Kecamatan', 'Pilih', false);

  const rows = list.map(x => {
    let on = false;
    if(kind === 'city') on = cur.name === x.name && cur.prov === lp.prov.name;
    else if(kind === 'district') on = !!(cur.district && cur.district === x.name && cur.name === lp.city.name && cur.prov === lp.prov.name);
    return locPickItem(kind, x, on, lp);
  }).join('');

  openSheet('Atur lokasi', 'Pilih provinsi, lalu kota/kabupaten, lalu kecamatan. Urut A–Z.', `
    <div class="loc-wrap">
      <div class="loc-crumbs">${crumbs}</div>
      <div class="loc-now">${Ic('pin', 13)}<span>Saat ini: <b>${esc(Places.placeName(cur))}</b>${cur.prov ? ' · ' + esc(cur.prov) : ''}</span></div>
      <div class="loc-search">
        ${Glyph('search', 16)}
        <input class="input" id="locSearch" type="search" placeholder="${meta.ph}" autocomplete="off" spellcheck="false" aria-label="${meta.title}">
      </div>
      <div class="loc-bar">
        <span class="loc-title">${meta.title}</span>
        <span class="loc-count" id="locCount">${list.length} ${meta.unit}</span>
      </div>
      <div class="loc-list" id="locList">${rows}</div>
      <div class="loc-empty" id="locEmpty" hidden>Tidak ada yang cocok. Coba kata lain.</div>
    </div>
  `);
  $('#sheet').classList.add('loc-mode');

  const inp = $('#locSearch');
  if(inp){
    inp.addEventListener('input', () => {
      const q = inp.value.trim().toLowerCase();
      const items = $$('.loc-item', $('#locList'));
      let shown = 0;
      items.forEach(el => {
        const hit = !q || (el.dataset.q || '').indexOf(q) >= 0;
        el.hidden = !hit;
        if(hit) shown++;
      });
      const empty = $('#locEmpty');
      if(empty) empty.hidden = shown > 0;
      const count = $('#locCount');
      if(count) count.textContent = q ? `${shown} dari ${list.length} ${meta.unit}` : `${list.length} ${meta.unit}`;
    });
  }
}

/* ---------- GPS ---------- */

function useGeoLocation(){
  if(!navigator.geolocation){
    toast('Perangkat ini tidak mendukung GPS');
    return;
  }
  toast('Mencari lokasimu…');
  navigator.geolocation.getCurrentPosition(
    pos => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const near = Places.nearest(lat, lng);
      savePrayerCfg({
        city: {
          name: near.name,
          prov: near.prov,
          district: near.district,
          lat: Math.round(lat * 10000) / 10000,
          lng: Math.round(lng * 10000) / 10000,
          tz: near.tz,
        },
      });
      hijMonth = null;
      const sheetOpen = $('#sheet') && !$('#sheet').hidden;
      render();
      if(sheetOpen) openPrayerSettings();
      toast('Lokasi: ' + Places.placeName(near) + ' (' + near.distanceKm + ' km dari pusat kecamatan)');
    },
    err => {
      const msg = err && err.code === 1 ? 'Izin lokasi ditolak. Atur lokasi manual saja.'
        : 'Gagal membaca GPS. Atur lokasi manual saja.';
      toast(msg);
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 600000 }
  );
}

/* ---------- Sheet: pilih ekspresi maskot ---------- */

function openMascotPicker(){
  const ms = Store.getSettings().mascot || {};
  const auto = !ms.mode || ms.mode === 'auto';
  const cur = Mascot.resolve(mascotCtx(P()));
  openSheet('Ekspresi maskot', 'Otomatis membaca mood, siklus, olahraga, kalori, air, dan waktu sholat.', `
    <button class="met ${auto ? 'on' : ''}" data-act="mascot-auto" style="margin-bottom:14px">
      <div class="met-main">
        <div class="met-t">Otomatis</div>
        <div class="met-s">Sekarang: ${esc(cur.label)} — ${esc(cur.kicker)}</div>
      </div>
      <span class="met-ck"></span>
    </button>
    <div class="field-label" style="margin-bottom:8px">Atau pilih sendiri</div>
    <div class="face-grid">
      ${Mascot.list().map(f => `
        <button class="face ${!auto && ms.key === f.key ? 'on' : ''}" data-act="mascot-pick" data-key="${f.key}" aria-label="${esc(f.label)}">
          ${Mascot.media(f.key, (Store.getProfile() || {}).sex || '')}
        </button>`).join('')}
    </div>
    <div class="field-hint" style="margin-top:12px">
      Saat "Otomatis", maskot berganti sendiri sesuai data hari ini. Pilihan manual akan dikunci sampai kamu kembalikan ke Otomatis.
    </div>
  `);
}

/* ======================================================================
   RENDER
   ====================================================================== */

let currentTab = 'hari';
let mealDate = Store.todayKey();

/* ======================================================================
   HALAMAN: SIKLUS
   Semua angka berasal dari js/cycle.js. Di sini hanya penyajian.
   ====================================================================== */

let cycMonth = null;          /* { y, m } bulan yang ditampilkan di kalender fase */
let cycLogKey = null;         /* tanggal yang sedang dibuka di sheet catatan */
let cycDraft = { mood:null, energy:null, symptoms:[], note:'' };

const CYC_SYMPTOMS = [
  'Kram', 'Payudara nyeri', 'Kembung', 'Lelah', 'Sakit kepala', 'Mudah marah',
  'Mood turun', 'Berenergi', 'Lendir bening', 'Jerawat', 'Ngidam', 'Nyeri punggung',
];

const MOOD_SCALE = [
  { v:1, e:'😖', t:'Berat' },
  { v:2, e:'😕', t:'Kurang' },
  { v:3, e:'😐', t:'Biasa' },
  { v:4, e:'🙂', t:'Baik' },
  { v:5, e:'😄', t:'Bagus' },
];

const ENERGY_SCALE = [
  { v:1, e:'🥱', t:'Habis' },
  { v:2, e:'😪', t:'Lemah' },
  { v:3, e:'🙂', t:'Cukup' },
  { v:4, e:'⚡', t:'Kuat' },
  { v:5, e:'🔥', t:'Prima' },
];

/* PMS dipisah dari luteal: secara fisiologi PMS adalah bagian akhir luteal,
   tapi untuk pengguna keduanya terasa berbeda dan perlu ditampilkan sendiri. */
function cycPhaseKey(p){
  if(!p) return 'folikular';
  return (p.phase === 'luteal' && p.inPms) ? 'pms' : p.phase;
}
function cycInfoOf(p){ return Cycle.PHASES[cycPhaseKey(p)] || Cycle.PHASES.folikular; }

function cycData(){
  const list = Store.getCycles();
  const st = Cycle.stats(list);
  const today = Store.todayKey();
  const now = Cycle.now(list, today);
  return { list, st, today, now };
}

function cycMonthInit(){
  const d = Store.parseKey(Store.todayKey());
  return { y: d.getFullYear(), m: d.getMonth() };
}

function cycCells(y, m){
  const first = new Date(y, m, 1);
  const dow = (first.getDay() + 6) % 7;      /* Senin = 0 */
  const start = new Date(y, m, 1 - dow);
  const out = [];
  for(let i = 0; i < 42; i++){
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    out.push({ key: Store.dateKey(d), day: d.getDate(), inMonth: d.getMonth() === m });
  }
  if(out.slice(35).every(c => !c.inMonth)) out.length = 35;
  return out;
}

/* Kalimat status hari ini — selalu jujur soal "perkiraan" vs "tercatat". */
function cycNowLine(p){
  if(!p) return '';
  if(p.lateDays > 0){
    return `Perkiraan haid sudah lewat <b>${p.lateDays} hari</b>. Siklus bisa jadi lebih panjang dari biasanya (stres, sakit, kurang tidur) — catat begitu haid mulai.`;
  }
  const ph = cycPhaseKey(p);
  if(ph === 'menstruasi'){
    const left = p.bleedDays - p.dayNo + 1;
    /* Haid yang belum ditutup: jangan mengklaim "hari terakhir" hanya karena
       baru hari ke-1 dan lama haid belum diketahui. */
    if(p.openBleed && p.dayNo <= p.bleedDays){
      return `Haid hari ke-<b>${p.dayNo}</b>. Ketuk <b>Catat</b> untuk mengisi tanggal terakhir begitu selesai.`;
    }
    return left > 1
      ? `Perkiraan haid selesai <b>${left} hari</b> lagi.`
      : 'Perkiraan hari terakhir haid.';
  }
  if(p.inFertile){
    return `Jendela subur terbuka · ovulasi diperkirakan <b>${fmtShort(p.ovKey)}</b>.`;
  }
  if(p.daysToOv > 0 && p.daysToOv <= 7){
    return `Ovulasi diperkirakan <b>${p.daysToOv} hari</b> lagi.`;
  }
  /* Hari ke-(panjang siklus + 1) adalah tanggal perkiraan haid itu sendiri. */
  if(p.daysToNext <= 0){
    return 'Perkiraan haid <b>hari ini</b>. Catat begitu mulai.';
  }
  return `Perkiraan haid berikutnya <b>${p.daysToNext} hari</b> lagi.`;
}

/* ---------- Ringkasan siklus di beranda (Hari Ini) ----------
   Hanya untuk profil perempuan & bila sudah ada catatan haid.
   Seluruh kartu bisa diketuk untuk pindah ke tab Siklus. */
function cycleSummaryCard(){
  const p = P();
  if(!p || p.sex === 'male') return '';
  const list = Store.getCycles();
  if(!list.length) return '';
  const d = cycData();
  const now = d.now;
  if(!now) return '';

  const late = now.lateDays > 0;
  const info = late ? Cycle.PHASES.pms : cycInfoOf(now);
  const zones = Cycle.zones(now);
  const ribbon = zones.map(z => {
    const zi = Cycle.PHASES[z.id] || { color:'#8b93a6' };
    return `<i style="flex:${z.to - z.from + 1} 1 0;background:${zi.color}"></i>`;
  }).join('');

  let sub;
  if(late){
    sub = `Perkiraan haid sudah lewat <b>${num(now.lateDays)} hari</b>. Catat begitu haid mulai.`;
  } else if(now.inFertile){
    sub = `Jendela subur terbuka · ovulasi diperkirakan <b>${fmtShort(now.ovKey)}</b>.`;
  } else if(now.daysToNext <= 0){
    sub = 'Perkiraan haid <b>hari ini</b>. Catat begitu mulai.';
  } else {
    sub = `Haid berikutnya <b>${fmtShort(now.nextKey)}</b> · ${num(now.daysToNext)} hari lagi.${now.inPms ? ' Masa PMS sedang berjalan.' : ''}`;
  }

  return `
    <div class="card cyc-sum" data-act="go-siklus" role="button" tabindex="0" aria-label="Ringkasan siklus: ${late ? 'haid terlambat ' + now.lateDays + ' hari' : 'fase ' + info.name + ', hari ke-' + now.dayNo}. Buka tab Siklus.">
      <div class="cyc-sum-badge" style="background:${info.soft};color:${info.color}">
        <div>
          <b>${late ? '+' + num(now.lateDays) : num(now.dayNo)}</b>
          <span>${late ? 'hari lewat' : 'hari ke'}</span>
        </div>
      </div>
      <div class="cyc-sum-main">
        <div class="cyc-sum-kicker">Siklus · ${late ? 'menunggu haid' : 'fase sekarang'}</div>
        <div class="cyc-sum-title" style="color:${info.color}">${late ? 'Haid belum datang' : esc(info.name)}</div>
        <div class="cyc-sum-sub">${sub}</div>
        <div class="cyc-sum-ribbon">${ribbon}</div>
      </div>
      ${late
        ? `<button class="btn sm" data-act="cyc-add" style="flex:none;height:34px;padding:0 12px;font-size:12px">${Glyph('plus',14)} Catat</button>`
        : `<span class="opt-arrow">${Glyph('chevron',20)}</span>`}
    </div>`;
}

/* ---------- Kartu utama: hari ini di siklus ---------- */
function cycHero(d){
  const { now, st } = d;
  if(!now) return cycEmptyCard();
  /* Hanya periode terbaru yang masih terbuka (tanpa tanggal selesai). */
  const list = d.list || [];
  const last = list.length ? list[list.length - 1] : null;
  const cycleOn = !!(last && !last.endKey && last.startKey === now.startKey);

  const late = now.lateDays > 0;
  const info = late ? Cycle.PHASES.pms : cycInfoOf(now);
  const zones = Cycle.zones(now);
  const pct = late ? 1 : clamp(now.dayNo / now.cycleLen, 0, 1);
  const markerPct = clamp(((Math.min(now.dayNo, now.cycleLen) - 0.5) / now.cycleLen) * 100, 1, 99);

  const ribbon = zones.map(z => {
    const zInfo = Cycle.PHASES[z.id];
    const days = z.to - z.from + 1;
    return `<i style="flex:${days} 1 0;background:${zInfo.color}"></i>`;
  }).join('');

  const zoneKey = zones.map(z => {
    const zInfo = Cycle.PHASES[z.id];
    return `<span><i style="background:${zInfo.color}"></i>${esc(zInfo.short)}</span>`;
  }).join('');

  const badge = st.confidence.level <= 1
    ? `<span class="badge amber">${esc(st.confidence.label)}</span>`
    : `<span class="badge green">${esc(st.confidence.label)}</span>`;

  return `
    <div class="cyc-now">
      <div class="cyc-now-top">
        <div class="cyc-ring">
          ${ringSVG(pct, 92, 9, info.color, 'rgba(255,255,255,.8)')}
          <div class="cyc-ring-c">
            <div class="cyc-ring-n" style="color:${info.color}">${late ? '+' + num(now.lateDays) : num(now.dayNo)}</div>
            <div class="cyc-ring-l">${late ? 'hari lewat' : 'hari ke'}</div>
          </div>
        </div>
        <div class="cyc-now-main">
          <div class="cyc-kicker">${late ? 'Menunggu haid' : 'Fase sekarang'} ${badge}</div>
          <div class="cyc-phase" style="color:${info.color}">${late ? 'Haid belum datang' : esc(info.name)}</div>
          <div class="cyc-phase-sub">${cycNowLine(now)}</div>
        </div>
      </div>

      <div class="cyc-ribbon-wrap">
        <div class="cyc-ribbon">${ribbon}</div>
        <div class="cyc-marker"><span style="left:${markerPct}%"></span></div>
        <div class="cyc-ribbon-lbl">
          <span>Hari 1</span>
          <span>Siklus ${now.cycleLen} hari</span>
          <span>Hari ${now.cycleLen}</span>
        </div>
      </div>

      <div class="cyc-zones">${zoneKey}</div>

      ${late ? `<button class="btn block soft sm" style="margin-top:12px" data-act="cyc-add">${Glyph('plus',14)} Haid sudah mulai — catat</button>` : ''}
      ${!late && now.openBleed && cycleOn && cycPhaseKey(now) === 'menstruasi'
        ? `<button class="btn block soft sm" style="margin-top:12px" data-act="cyc-end">${Glyph('check',14)} Haid selesai hari ini</button>`
        : ''}
    </div>`;
}

function cycEmptyCard(){
  return `
    <div class="card">
      <div class="empty" style="padding:20px 8px 14px">
        <div class="empty-emoji">${Ic('darah',36)}</div>
        <div class="empty-t">Belum ada catatan haid</div>
        <div class="empty-s">Catat tanggal hari pertama haid terakhir. Dari satu tanggal itu aplikasi bisa menghitung fase siklus, perkiraan ovulasi, jendela subur, dan masa PMS.</div>
      </div>
      <button class="btn block" data-act="cyc-add">${Glyph('plus',16)} Catat haid</button>
    </div>`;
}

/* ---------- Kalender fase ---------- */
function cycCalCard(d){
  const { list, now } = d;
  if(!cycMonth) cycMonth = cycMonthInit();
  const cells = cycCells(cycMonth.y, cycMonth.m);
  const today = Store.todayKey();
  const isThisMonth = cycMonth.y === new Date().getFullYear() && cycMonth.m === new Date().getMonth();

  return `
    <div class="card cal cyc-cal">
      <div class="cal-head">
        <button class="icon-btn" data-cyc-nav="-1" aria-label="Bulan sebelumnya">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <div class="cal-title">
          ${BULAN[cycMonth.m]} ${cycMonth.y}
          ${isThisMonth ? '' : '<button class="cal-today" data-cyc-today="1">Hari ini</button>'}
        </div>
        <button class="icon-btn" data-cyc-nav="1" aria-label="Bulan berikutnya">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </button>
      </div>
      <div class="cyc-dow">${['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(x => `<span>${x}</span>`).join('')}</div>
      <div class="cyc-grid">
        ${cells.map(c => {
          const p = list.length ? Cycle.calendarAt(c.key, list, today) : null;
          const info = p ? Cycle.PHASES[cycPhaseKey(p)] : null;
          const rec = list.some(x => Cycle.isBleedDay(x, c.key, today));
          const predHaid = !rec && p && p.phase === 'menstruasi' && !!p.predicted;
          const log = Store.getCycleLog(c.key);
          const future = c.key > today;
          const isLate = p && p.lateDays > 0;
          const cls = [
            'cyc-cell',
            c.inMonth ? '' : 'out',
            c.key === today ? 'today' : '',
            rec ? 'rec haid' : '',
            predHaid ? 'haid-pred' : '',
            future ? 'fc' : '',
            isLate ? 'late' : '',
          ].filter(Boolean).join(' ');
          const style = info ? `background:${info.soft};color:${info.color}` : '';
          const stateTxt = isLate ? ', perkiraan haid lewat' : (future ? ', perkiraan ' : ', ');
          const label = fmtShort(c.key) + (info ? stateTxt + 'fase ' + info.name : '') + (rec ? ', haid tercatat' : '') + (predHaid ? ', perkiraan haid' : '');
          return `<button class="${cls}" style="${style}" data-cyc-day="${c.key}" aria-label="${label}">
            <span class="n">${c.day}</span>
            ${log ? '<span class="dot"></span>' : ''}
          </button>`;
        }).join('')}
      </div>
      <div class="cyc-legend">
        ${['menstruasi','folikular','ovulasi','luteal','pms'].map(k => {
          const i = Cycle.PHASES[k];
          return `<span><i style="background:${i.color}"></i>${esc(i.short)}</span>`;
        }).join('')}
        <span><i class="lg-haid"></i>Haid tercatat</span>
        <span><i class="lg-haid-pred"></i>Perkiraan haid</span>
        <span><i style="background:transparent;border:1.5px dashed #c3cadb"></i>Perkiraan</span>
      </div>
    </div>`;
}

/* ---------- Catat gejala hari ini ---------- */
function cycLogCard(d){
  const key = Store.todayKey();
  const log = Store.getCycleLog(key) || {};
  const syms = log.symptoms || [];
  const now = d.now;
  const info = now ? (now.lateDays > 0 ? Cycle.PHASES.pms : cycInfoOf(now)) : null;
  const hint = now
    ? (now.lateDays > 0
        ? `Haid diperkirakan sudah lewat ${now.lateDays} hari. Kalau sudah mulai, catat di kartu <b>Riwayat haid</b>.`
        : `Hari ini fase <b style="color:${info.color}">${esc(info.name)}</b> — ${esc(info.feel.split('.')[0])}.`)
    : '';

  return `
    <div class="card">
      <div class="card-head">
        <div class="card-title">Catatan hari ini</div>
        <button class="btn sm ghost" data-act="cyc-log" data-key="${key}">Lengkap</button>
      </div>
      <div class="card-sub" style="margin-bottom:10px">Ketuk untuk mencatat. Data ini dipakai menyusun pola pribadimu.</div>

      <div class="field-label" style="margin-bottom:6px">Mood</div>
      <div class="cyc-scale" style="margin-bottom:12px">
        ${MOOD_SCALE.map(m => `<button data-act="cyc-mood" data-mood="${m.v}" class="${log.mood === m.v ? 'on' : ''}" aria-label="Mood ${m.t}">
          <span class="e">${m.e}</span><span class="t">${m.t}</span>
        </button>`).join('')}
      </div>

      <div class="field-label" style="margin-bottom:6px">Yang kamu rasakan</div>
      <div class="cyc-log-row">
        ${CYC_SYMPTOMS.map(s => `<button class="cyc-sym ${syms.indexOf(s) >= 0 ? 'on' : ''}" data-act="cyc-sym" data-sym="${esc(s)}">${esc(s)}</button>`).join('')}
      </div>

      ${hint ? `<div class="field-hint" style="margin-top:11px">${hint}</div>` : ''}
    </div>`;
}

/* ---------- Ramalan 3 siklus ---------- */
function cycForecastCard(d){
  if(!d.list.length) return '';
  const f = Cycle.forecast(d.list, 3, d.today);
  if(!f.items.length) return '';

  return `
    <div class="card">
      <div class="card-head">
        <div class="card-title">Perkiraan 3 siklus ke depan</div>
        <span class="badge ${f.st.confidence.level >= 2 ? 'green' : 'amber'}">${esc(f.st.confidence.label)}</span>
      </div>
      <div class="cyc-fc">
        ${f.items.map((it, i) => {
          const sd = Store.parseKey(it.startKey);
          return `<div class="cyc-fc-item ${i === 0 ? 'next' : ''}">
            <div class="cyc-fc-badge">
              <b>${sd.getDate()}</b>
              <span>${BULAN[sd.getMonth()].slice(0,3)}</span>
            </div>
            <div class="cyc-fc-main">
              <div class="cyc-fc-t">${it.overdue ? 'Haid diperkirakan sudah mulai' : 'Haid ' + fmtShort(it.startKey)}</div>
              <div class="cyc-fc-s">${
                it.overdue
                  /* Siklus yang terlambat belum punya titik awal baru, jadi
                     ovulasi/PMS-nya belum bisa dihitung. Lebih jujur diam
                     daripada menebak tanggal yang mungkin meleset jauh. */
                  ? 'Belum dihitung ulang — ovulasi &amp; PMS baru bisa diperkirakan setelah haid ini dicatat.'
                  : `Ovulasi <b>${fmtShort(it.ovKey)}</b> · subur <b>${Store.parseKey(it.fertileFrom).getDate()}–${Store.parseKey(it.fertileTo).getDate()} ${BULAN[Store.parseKey(it.fertileTo).getMonth()].slice(0,3)}</b>${it.pmsPassed ? '' : `<br>PMS mulai <b>${fmtShort(it.pmsFrom)}</b>`}`
              }</div>
            </div>
          </div>`;
        }).join('')}
      </div>
      <div class="field-hint" style="margin-top:11px">
        ${f.overdue
          ? `Perkiraan haid (${fmtShort(f.dueKey)}) sudah lewat. Tanggal di atas dimulai dari hari ini, jadi geser lagi setelah haid benar-benar datang. `
          : ''}
        Dihitung dari panjang siklus khasmu (${num(f.st.typical)} hari) dengan fase luteal 14 hari. Perkiraan, bukan kepastian.
      </div>
    </div>`;
}

/* ---------- Pola pribadi: gejala menurut fase ---------- */
function cycPatternCard(d){
  const logs = Store.getCycleLogs();
  const pat = Cycle.pattern(logs, d.list);
  if(pat.total < 3) return '';

  const zoneName = z => (Cycle.PHASES[z] ? Cycle.PHASES[z].name : z);
  const zoneColor = z => (Cycle.PHASES[z] ? Cycle.PHASES[z] : { color:'#8b93a6', soft:'#eceff7' });

  const moodSorted = pat.mood.filter(m => m.n >= 2).sort((a, b) => a.avg - b.avg);
  let moodLine = '';
  if(moodSorted.length >= 2){
    const low = moodSorted[0], high = moodSorted[moodSorted.length - 1];
    moodLine = `Mood paling rendah saat <b>${esc(zoneName(low.zone))}</b> (${num(low.avg,1)} dari 5) dan paling tinggi saat <b>${esc(zoneName(high.zone))}</b> (${num(high.avg,1)} dari 5).`;
  } else if(moodSorted.length === 1){
    moodLine = `Rata-rata mood saat <b>${esc(zoneName(moodSorted[0].zone))}</b> ${num(moodSorted[0].avg,1)} dari 5.`;
  } else {
    moodLine = 'Belum cukup catatan mood untuk dibandingkan antar fase.';
  }

  return `
    <div class="card">
      <div class="card-head">
        <div class="card-title">Pola pribadimu</div>
        <span class="badge blue">${pat.total} hari</span>
      </div>
      <div class="card-sub" style="margin-bottom:9px">Dihitung dari catatanmu sendiri, bukan rata-rata orang lain.</div>

      <div class="note info" style="margin-bottom:11px">${moodLine}</div>

      <div class="cyc-pat">
        ${pat.rows.slice(0, 8).map(r => {
          const c = zoneColor(r.zone);
          return `<div class="cyc-pat-row">
            <span class="cyc-pat-name">${esc(r.sym)}</span>
            <span class="cyc-pat-zone" style="background:${c.soft};color:${c.color}">${esc(zoneName(r.zone))}</span>
            <span class="cyc-pat-n">${r.n}×</span>
          </div>`;
        }).join('')}
      </div>
      <div class="field-hint" style="margin-top:9px">Angka di kanan = berapa kali gejala itu muncul di fase tersebut. Makin sering dicatat, makin jelas polanya.</div>
    </div>`;
}

/* ---------- Statistik + "kenapa dihitung mundur" + kurva hormon ---------- */
function cycStatsCard(d){
  const { st, now } = d;
  if(!st.count) return '';

  const rangeTxt = (st.min != null && st.max != null)
    ? (st.min === st.max ? num(st.min) : `${num(st.min)}–${num(st.max)}`)
    : '—';
  const ovDay = Math.max(1, st.typical - Cycle.P.luteal);
  const hasMeasured = st.measured > 0;

  return `
    <div class="card">
      <div class="card-head">
        <div class="card-title">Siklusmu dalam angka</div>
        <span class="badge ${st.regular.tone}">${esc(st.regular.label)}</span>
      </div>

      <div class="cyc-stat-3">
        <div><b>${num(st.typical)}</b><span>HARI KHAS</span></div>
        <div><b>${esc(rangeTxt)}</b><span>RENTANG</span></div>
        <div><b>${num(st.count)}</b><span>SIKLUS TERCATAT</span></div>
      </div>

      <div class="kv"><span class="kv-k">Rata-rata</span><span class="kv-v">${hasMeasured ? num(st.mean,1) + ' hari' : '—'}</span></div>
      <div class="kv"><span class="kv-k">Median</span><span class="kv-v">${hasMeasured ? num(st.median,1) + ' hari' : '—'}</span></div>
      <div class="kv"><span class="kv-k">Simpangan</span><span class="kv-v">${st.measured >= 2 ? '± ' + num(st.sd,1) + ' hari' : '—'}</span></div>
      <div class="kv"><span class="kv-k">Di luar 21–35 hari</span><span class="kv-v">${hasMeasured ? num(st.outside) + ' dari ' + num(st.measured) : '—'}</span></div>

      <div class="note ${st.outside > 0 ? 'warn' : 'info'}" style="margin-top:11px">
        ${!hasMeasured
          ? `Belum ada siklus utuh untuk diukur. Catat dua hari pertama haid berturut-turut supaya rentang dan keteraturan bisa dihitung.`
          : st.outside > 0
            ? `Ada <b>${num(st.outside)}</b> siklus di luar rentang 21–35 hari. Sesekali masih normal (stres, kurang tidur, perjalanan). Kalau berulang, layak diperiksa ke dokter.`
            : `Semua siklus terukur masih di rentang normal 21–35 hari.`}
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div class="card-title">Kenapa ovulasi dihitung mundur</div>
      </div>
      <p style="font-size:12.5px;color:var(--ink-2);line-height:1.6;margin-bottom:11px">
        Banyak aplikasi menebak ovulasi di <b>hari ke-14</b>. Itu hanya benar kalau siklusmu tepat 28 hari.
        Yang sebenarnya hampir tetap antar-siklus adalah <b>fase luteal</b> — jarak ovulasi ke haid berikutnya,
        sekitar 14 hari (rentang normal 10–16). Fase folikular yang berubah-ubah.
        Jadi ovulasi dihitung dari belakang:
      </p>
      <div class="note" style="margin-bottom:11px;font-variant-numeric:tabular-nums">
        <b>${num(st.typical)} hari</b> (panjang siklusmu) − <b>14 hari</b> (fase luteal) = ovulasi di <b>hari ke-${num(ovDay)}</b>
      </div>
      <p style="font-size:12.5px;color:var(--ink-2);line-height:1.6;margin-bottom:6px">
        Untuk siklus 35 hari, ovulasi jatuh di hari ke-21 — bukan hari ke-14. Selisih 7 hari itu besar artinya.
      </p>

      ${now ? `
        <div class="section-label" style="margin:16px 0 4px">Perkiraan hormon</div>
        ${cycCurveSVG(now)}
        <div class="cyc-curve-key">
          <span><i style="background:#5368c9"></i>Estrogen</span>
          <span><i style="background:#a97fc4"></i>Progesteron</span>
          <span><i style="background:#8b93a6;opacity:.6"></i>Ovulasi</span>
        </div>
        <div class="field-hint" style="margin-top:8px">Skema bentuk kurva, bukan hasil tes darah. Dipakai untuk memahami pola, bukan untuk diagnosis.</div>
      ` : ''}
    </div>`;
}

/* Kurva hormon skematik: estrogen memuncak tepat sebelum ovulasi,
   progesteron memuncak di tengah fase luteal. */
function cycCurveSVG(p){
  const W = 300, H = 100, pad = 5;
  const cv = Cycle.curves(p, 60);
  const x = f => pad + f * (W - pad * 2);
  const y = v => H - pad - v * (H - pad * 2);
  const path = pts => pts.map((pt, i) =>
    (i ? 'L' : 'M') + x(pt[0]).toFixed(1) + ' ' + y(pt[1]).toFixed(1)).join(' ');

  const ovX = x(cv.ovX).toFixed(1);

  return `<div class="cyc-curve">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Skema kurva estrogen dan progesteron sepanjang siklus">
      <line x1="${ovX}" y1="${pad}" x2="${ovX}" y2="${H - pad}" stroke="#8b93a6" stroke-width="1.4" stroke-dasharray="3 3" opacity=".55"/>
      <path d="${path(cv.est)}" fill="none" stroke="#5368c9" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${path(cv.prog)}" fill="none" stroke="#a97fc4" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  </div>`;
}

/* ---------- Penjelasan fase (pendidikan, bisa dibuka-tutup) ---------- */
function cycPhaseExplainer(d){
  if(!d.now) return '';
  const order = ['menstruasi', 'folikular', 'ovulasi', 'luteal', 'pms'];
  const cur = cycPhaseKey(d.now);

  return `
    <div class="section-label">Kenali tiap fase</div>
    ${order.map(k => {
      const i = Cycle.PHASES[k];
      const active = k === cur;
      return `<details class="card cyc-phase-card" ${active ? 'open' : ''}>
        <summary class="cyc-phase-head">
          <span class="cyc-phase-dot" style="background:${i.color}"></span>
          <span class="card-title" style="flex:1">${esc(i.name)}</span>
          ${active ? `<span class="badge green">Sekarang</span>` : ''}
          <svg class="cyc-phase-caret" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
        </summary>
        <div class="cyc-phase-body">
          <p>${esc(i.what)}</p>
          <p><b>Yang sering terasa:</b> ${esc(i.feel)}</p>
          <p><b>Tanda yang bisa diamati:</b> ${esc(i.signs || '—')}</p>
          <p><b>Yang bisa membantu:</b> ${esc(i.do)}</p>
        </div>
      </details>`;
    }).join('')}

    <div class="card">
      <div class="card-title" style="margin-bottom:7px">Batas kejujuran angka ini</div>
      <p style="font-size:12.5px;color:var(--ink-2);line-height:1.6;margin-bottom:9px">
        Hanya sekitar <b>2 dari 3</b> siklus yang benar-benar berovulasi. Siklus tanpa ovulasi lazim pada
        dua tahun pertama setelah haid pertama dan menjelang menopause, dan gejalanya sering tidak terasa.
      </p>
      <p style="font-size:12.5px;color:var(--ink-2);line-height:1.6;margin-bottom:9px">
        Karena itu semua tanggal di sini adalah <b>perkiraan berbasis pola</b>, bukan hasil pengukuran tubuhmu.
        Kalau kamu memakai ini untuk menghindari kehamilan, jangan andalkan kalender saja — metode kalender
        punya tingkat kegagalan yang tinggi.
      </p>
      <p style="font-size:12.5px;color:var(--ink-2);line-height:1.6">
        Nyeri haid yang sampai mengganggu aktivitas, haid berhenti &gt;3 bulan, atau perdarahan sangat banyak
        bukan hal yang harus ditahan sendiri. Itu tanda untuk memeriksakan diri.
      </p>
      <div class="field-hint" style="margin-top:11px;line-height:1.55">
        Rujukan: Reed, Carr &amp; Feingold (2018) <i>The Normal Menstrual Cycle and the Control of Ovulation</i>, Endotext ·
        Prior (2020) <i>The menstrual cycle: its biology in the context of silent ovulatory disturbances</i> ·
        Tortora (2017) <i>Principles of Anatomy &amp; Physiology</i>.
      </div>
    </div>`;
}

/* ---------- Riwayat haid: daftar catatan + tombol tambah ---------- */
function cycHistoryCard(d){
  const all = d.list;
  const list = all.slice().reverse().slice(0, 6);
  return `
    <div class="card">
      <div class="card-head">
        <div class="card-title">Riwayat haid</div>
        <button class="btn sm soft" data-act="cyc-add">${Glyph('plus',14)} Catat</button>
      </div>
      ${list.length ? `<div class="cyc-hist">
        ${list.map(c => {
          const bleed = Cycle.bleedOf(c);
          const i = all.findIndex(x => x.id === c.id);
          const next = i + 1 < all.length ? all[i + 1] : null;
          const len = next ? Cycle.daysBetween(c.startKey, next.startKey) : null;
          const d1 = Store.parseKey(c.startKey);
          const d2 = c.endKey ? Store.parseKey(c.endKey) : null;
          /* Tampilkan nama bulan dua kali bila rentang melewati bulan/tahun,
             supaya "29–3 Des" tidak salah dibaca sebagai 29 Des–3 Des. */
          const range = d2
            ? ((d1.getMonth() === d2.getMonth() && d1.getFullYear() === d2.getFullYear())
                ? `${d1.getDate()}–${d2.getDate()} ${BULAN[d2.getMonth()].slice(0,3)}`
                : `${d1.getDate()} ${BULAN[d1.getMonth()].slice(0,3)} – ${d2.getDate()} ${BULAN[d2.getMonth()].slice(0,3)}`)
            : `${d1.getDate()} ${BULAN[d1.getMonth()].slice(0,3)}`;
          const meta = [
            `${bleed} hari haid`,
            len ? `siklus ${len} hari` : 'siklus berjalan',
          ].join(' · ');
          return `<button class="cyc-hist-row" data-cyc-edit="${c.id}">
            <span class="cyc-hist-date">
              <b>${d1.getDate()}</b>
              <span>${BULAN[d1.getMonth()].slice(0,3)} ${String(d1.getFullYear()).slice(2)}</span>
            </span>
            <span class="cyc-hist-main">
              <span class="cyc-hist-t">${esc(range)}${!c.endKey ? ' · belum ditutup' : ''}</span>
              <span class="cyc-hist-s">${esc(meta)}${c.note ? ' · ' + esc(c.note) : ''}</span>
            </span>
            <span class="cyc-hist-flow flow-${c.flow}">${esc(c.flow)}</span>
          </button>`;
        }).join('')}
      </div>` : `<div class="card-sub">Belum ada catatan. Ketuk <b>Catat</b> untuk menambah hari pertama haid.</div>`}
    </div>`;
}

/* ---------- Pengingat fase siklus + ekspor kalender/laporan ---------- */

let cycleNotifKey = null;   /* kunci pengingat siklus yang sedang dijadwalkan */

function cycLeadDays(){
  const v = +Store.getSettings().cycleLeadDays;
  return [1, 2, 3, 5].indexOf(v) >= 0 ? v : 2;
}
function cycTimeStr(){
  const t = String(Store.getSettings().cycleTime || '');
  return /^\d{2}:\d{2}$/.test(t) ? t : '07:00';
}

/* Perkiraan haid berikutnya yang BELUM lewat (dasar pengingat & ekspor). */
function cycNotifyTarget(){
  const list = Store.getCycles();
  if(!list.length) return null;
  const today = Store.todayKey();
  const f = Cycle.forecast(list, 2, today);
  const it = (f.items || []).find(x => !x.overdue && x.startKey > today);
  if(!it) return null;
  return { dueKey: it.startKey, daysUntil: Cycle.daysBetween(today, it.startKey) };
}

/* Jadwalkan satu pengingat siklus: hanya pada hari yang tepat (H − lead)
   dan hanya bila jam pengingat jatuh dalam 6 jam ke depan (batas timer
   Notify.scheduleAt). Kunci dipertahankan supaya render() berulang tidak
   membatalkan timer yang sudah berjalan. */
function scheduleCycleNotify(){
  if(!window.Notify) return;
  const s = Store.getSettings();
  let key = null, msUntil = 0, title = '', body = '';
  if(s.notifyCycle && Notify.permission() === 'granted'){
    const lead = cycLeadDays();
    const tgt = cycNotifyTarget();
    const time = cycTimeStr();
    if(tgt && tgt.daysUntil === lead){
      const atMin = Sched.toMin(time);
      if(atMin != null){
        const ms = (atMin - minutesNow()) * 60000;
        if(ms >= 0 && ms <= 6 * 3600000){
          key = 'cycle|' + tgt.dueKey + '|' + lead + '|' + time;
          msUntil = ms;
          title = lead === 1 ? 'Haid diperkirakan besok' : 'Haid diperkirakan ' + lead + ' hari lagi';
          body = 'Perkiraan mulai ' + fmtLong(tgt.dueKey) + '. Siapkan pembalut dan catat saat haid datang.';
        }
      }
    }
  }
  if(cycleNotifKey && cycleNotifKey !== key) Notify.clear('cycle|');
  cycleNotifKey = key;
  if(!key) return;
  Notify.scheduleAt(key, msUntil, title, body, 'siklus');
}

/* Kartu pengingat + ekspor di tab Siklus. */
function cycNotifyCard(d){
  if(!d.list.length) return '';
  const on = !!Store.getSettings().notifyCycle;
  const lead = cycLeadDays();
  const time = cycTimeStr();
  const st = Notify.status();
  const tgt = cycNotifyTarget();

  let statusTxt;
  if(!st.ok){
    statusTxt = esc(st.text);
  } else if(!on){
    statusTxt = 'Notifikasi mati. Ketuk sakelar untuk diingatkan sebelum perkiraan haid berikutnya.';
  } else if(!tgt){
    statusTxt = 'Belum ada perkiraan berikutnya. Pengingat dijadwalkan otomatis setelah haid tercatat.';
  } else {
    statusTxt = `Aktif: pengingat disiapkan pukul <b>${time}</b>, ${lead} hari sebelum perkiraan haid berikutnya (<b>${fmtLong(tgt.dueKey)}</b>). Timer dipasang saat hari H−${lead} tiba; notifikasi muncul selama aplikasi terbuka.`;
  }

  return `
    <div class="card">
      <div class="card-head">
        <div class="card-title">${Ic('lonceng',16)} Pengingat &amp; ekspor</div>
      </div>

      <div class="cyc-opt">
        <span class="cyc-opt-icon" style="background:var(--violet-soft);color:var(--violet)">${Ic('lonceng',20)}</span>
        <div class="cyc-opt-main">
          <div class="cyc-opt-t">Pengingat fase siklus</div>
          <div class="cyc-opt-s">Beri tahu sebelum perkiraan haid datang</div>
        </div>
        <button class="switch ${on && st.ok ? 'on' : ''}" data-act="cyc-notify" aria-pressed="${on && st.ok}" aria-label="Aktifkan pengingat siklus"><i></i></button>
      </div>

      ${on ? `
        <div style="padding:10px 0 4px">
          <div class="field-label" style="margin-bottom:6px">Ingatkan</div>
          <div class="chips" style="margin:0;padding:2px 0 5px">
            ${[1, 2, 3, 5].map(n => `<button type="button" class="chip ${lead === n ? 'on' : ''}" data-act="cyc-lead" data-lead="${n}">${n} hari sebelum</button>`).join('')}
          </div>
          <div class="field-label" style="margin:12px 0 6px">Jam pengingat</div>
          <input class="input" type="time" id="cycTime" value="${time}" style="max-width:150px">
          <div class="field-hint">Pilih jam saat kamu biasanya sudah bangun, supaya pengingat tidak terlewat.</div>
        </div>
      ` : ''}

      <div class="note ${st.ok ? 'info' : 'warn'}" style="font-size:11.5px;margin:10px 0 4px">${statusTxt}</div>

      <button class="cyc-opt cyc-opt-btn" type="button" data-act="cyc-ics-open">
        <span class="cyc-opt-icon" style="background:var(--blue-soft);color:var(--blue)">${Ic('jadwal',20)}</span>
        <span class="cyc-opt-main">
          <span class="cyc-opt-t">Kirim ke Kalender (.ics)</span>
          <span class="cyc-opt-s">Perkiraan haid, jendela subur, dan awal PMS</span>
        </span>
        <span class="opt-arrow">${Glyph('chevron',20)}</span>
      </button>

      <button class="cyc-opt cyc-opt-btn" type="button" data-act="cyc-csv">
        <span class="cyc-opt-icon" style="background:var(--teal-soft);color:var(--teal)">${Ic('catatan',20)}</span>
        <span class="cyc-opt-main">
          <span class="cyc-opt-t">Unduh laporan (CSV)</span>
          <span class="cyc-opt-s">Riwayat periode haid &amp; catatan harian</span>
        </span>
        <span class="opt-arrow">${Glyph('chevron',20)}</span>
      </button>
    </div>`;
}

/* ---------- Ekspor .ics: perkiraan haid, jendela subur, awal PMS ---------- */

function cycICSItems(kind){
  const list = Store.getCycles();
  if(!list.length) return [];
  const today = Store.todayKey();
  const n = kind === '6' ? 7 : kind === '3' ? 3 : 1;
  const f = Cycle.forecast(list, n, today);
  const last = list[list.length - 1];
  const bleedDays = Cycle.bleedOf(last, today);
  const span = (a, b) => Cycle.daysBetween(a, b) + 1;
  const items = [];

  (f.items || []).filter(it => !it.overdue).forEach((it, i) => {
    const label = 'Siklus ' + (i + 1);
    const bleedN = Math.max(1, Cycle.isKey(it.endKey) ? span(it.startKey, it.endKey) : bleedDays);
    items.push({
      date: it.startKey, title: 'Perkiraan haid', start: '00:00', dur: bleedN * 1440,
      note: label + ' · perkiraan ' + bleedN + ' hari dari pola siklusmu (' + f.st.typical + ' hari). Ini perkiraan, bisa maju atau mundur.',
      cat: 'Siklus', uid: 'cyc-haid-' + it.startKey,
    });
    items.push({
      date: it.fertileFrom, title: 'Jendela subur', start: '00:00', dur: Math.max(1, span(it.fertileFrom, it.fertileTo)) * 1440,
      note: label + ' · perkiraan jendela subur. Ovulasi diperkirakan ' + fmtLong(it.ovKey) + '.',
      cat: 'Siklus', uid: 'cyc-subur-' + it.fertileFrom,
    });
    if(!it.pmsPassed && it.pmsFrom > today){
      items.push({
        date: it.pmsFrom, title: 'Perkiraan PMS mulai', start: '08:00', dur: 30,
        note: label + ' · PMS diperkirakan mulai. Kurangi garam & kafein, tidur cukup, jalan kaki ringan.',
        cat: 'Siklus', uid: 'cyc-pms-' + it.pmsFrom,
      });
    }
  });
  return items;
}

function openCycleICS(){
  const list = Store.getCycles();
  if(!list.length){ toast('Belum ada catatan haid'); return; }
  const today = Store.todayKey();
  const c = kind => cycICSItems(kind).filter(x => x.uid.indexOf('cyc-haid-') === 0).length;

  openSheet('Kirim ke Kalender', 'Ekspor perkiraan siklus ke file <b>.ics</b> — perkiraan haid, jendela subur, dan awal PMS. Setelah diunduh, ketuk file → <b>Tambah Semua</b>.', `
    <div class="opt-list">
      <button class="opt" data-cyc-ics="1">
        <div class="opt-main"><div class="opt-title">Siklus berikutnya</div><div class="opt-sub">${c('1')} siklus · perkiraan haid, subur, PMS</div></div>
        <span class="opt-arrow">${Glyph('chevron',20)}</span>
      </button>
      <button class="opt" data-cyc-ics="3">
        <div class="opt-main"><div class="opt-title">3 siklus ke depan</div><div class="opt-sub">${c('3')} siklus</div></div>
        <span class="opt-arrow">${Glyph('chevron',20)}</span>
      </button>
      <button class="opt" data-cyc-ics="6">
        <div class="opt-main"><div class="opt-title">± 6 bulan ke depan</div><div class="opt-sub">${c('6')} siklus</div></div>
        <span class="opt-arrow">${Glyph('chevron',20)}</span>
      </button>
    </div>
    <div class="note info">
      Semua tanggal adalah <b>perkiraan</b> dari pola siklusmu, bukan kepastian. Tanpa alarm — pengingat siklus diatur terpisah lewat sakelar di kartu Pengingat &amp; ekspor.
    </div>
  `);
}

function exportCycleICS(kind){
  const items = cycICSItems(kind);
  if(!items.length){ toast('Belum ada perkiraan untuk diekspor'); return; }
  const n = kind === '6' ? 7 : kind === '3' ? 3 : 1;
  downloadText('syla-siklus-' + n + 'siklus.ics', Sched.buildICS(items, { name:'SYLA — Siklus' }));
  closeSheet();
  toast(items.length + ' perkiraan diekspor · buka file di Kalender');
}

/* ---------- Ekspor laporan siklus (CSV) ---------- */

function csvCell(v){
  const s = String(v == null ? '' : v);
  return /[",\r\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function csvRow(arr){ return arr.map(csvCell).join(','); }

function exportCycleCSV(){
  const list = Store.getCycles();
  if(!list.length){ toast('Belum ada catatan haid untuk dilaporkan'); return; }
  const sorted = Cycle.sorted(list);
  const logs = Store.getCycleLogs() || {};
  const today = Store.todayKey();

  const lines = [];
  lines.push(csvRow(['LAPORAN SIKLUS - SYLA']));
  lines.push(csvRow(['Dibuat', today]));
  lines.push('');
  lines.push(csvRow(['PERIODE HAID']));
  lines.push(csvRow(['tanggal_mulai', 'tanggal_selesai', 'lama_hari', 'panjang_siklus', 'banyaknya', 'catatan']));
  sorted.forEach((c, i) => {
    const next = sorted[i + 1];
    const bleed = Cycle.bleedOf(c, today);
    const len = next ? Cycle.daysBetween(c.startKey, next.startKey) : '';
    lines.push(csvRow([c.startKey, c.endKey || '', bleed, len, c.flow || '', c.note || '']));
  });
  lines.push('');
  lines.push(csvRow(['CATATAN HARIAN']));
  lines.push(csvRow(['tanggal', 'fase', 'mood', 'energi', 'gejala', 'catatan']));
  Object.keys(logs).sort().forEach(k => {
    const l = logs[k] || {};
    const ph = Cycle.phaseAt(k, sorted);
    const info = ph ? (Cycle.PHASES[cycPhaseKey(ph)] || null) : null;
    lines.push(csvRow([
      k,
      info ? info.name : '',
      l.mood || '',
      l.energy || '',
      (l.symptoms || []).join('; '),
      l.note || '',
    ]));
  });

  /* BOM supaya Excel di Windows membaca huruf & pemisah dengan benar. */
  const csv = '\ufeff' + lines.join('\r\n') + '\r\n';
  downloadText('syla-siklus-' + today + '.csv', csv, 'text/csv;charset=utf-8');
  toast('Laporan siklus diunduh (CSV)');
}

function viewSiklus(){
  const d = cycData();
  const secs = [
    { id:'kalender', label:'Kalender', icon:'jadwal', html: cycCalCard(d) },
    { id:'catatan', label:'Catatan', icon:'catatan', html: (d.list.length ? cycLogCard(d) : '') + cycHistoryCard(d) },
    { id:'perkiraan', label:'Perkiraan', icon:'rencana', html: cycForecastCard(d) + cycPatternCard(d) },
    { id:'statistik', label:'Angka', icon:'grafik', html: cycStatsCard(d) },
    { id:'pengingat', label:'Ingat', icon:'lonceng', html: cycNotifyCard(d) },
    { id:'panduan', label:'Fase', icon:'belajar', html: cycPhaseExplainer(d) },
  ];
  return `
    ${cycHero(d)}
    ${secMenu('siklus', secs, 'kalender')}
  `;
}

/* ---------- Sheet: catat / ubah periode haid ---------- */
function openCycleSheet(id){
  const list = Store.getCycles();
  const c = id ? list.find(x => x.id === id) : null;
  const today = Store.todayKey();
  const flow = c ? c.flow : 'sedang';

  openSheet(c ? 'Ubah catatan haid' : 'Catat haid',
    'Cukup tanggal hari pertama. Tanggal terakhir boleh dikosongkan bila haid belum selesai.', `
    <div class="field">
      <label class="field-label">Hari pertama haid</label>
      <input class="input" type="date" id="cycStart" value="${c ? c.startKey : today}" max="${today}">
    </div>
    <div class="field">
      <label class="field-label">Hari terakhir <span style="font-weight:600;color:var(--ink-3)">(opsional)</span></label>
      <input class="input" type="date" id="cycEnd" value="${c && c.endKey ? c.endKey : ''}" max="${today}">
      <div class="field-hint">Kosongkan kalau masih berjalan. Lama haid dipakai memisahkan fase menstruasi dari folikular.</div>
    </div>
    <div class="field">
      <label class="field-label">Banyaknya darah</label>
      <div class="seg" id="cycFlow" data-val="${flow}">
        ${['ringan','sedang','deras'].map(f => `<button type="button" data-flow="${f}" class="${flow === f ? 'on' : ''}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Catatan <span style="font-weight:600;color:var(--ink-3)">(opsional)</span></label>
      <input class="input" id="cycNote" type="text" maxlength="200" value="${esc(c ? c.note : '')}" placeholder="mis. kram hebat di hari pertama">
    </div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-save-cyc="${c ? c.id : ''}">Simpan</button>
    </div>
    ${c ? `<button class="btn block danger sm" style="margin-top:9px" data-del-cyc="${c.id}">Hapus catatan ini</button>` : ''}
  `);

  const seg = $('#cycFlow');
  if(seg){
    $$('button', seg).forEach(b => b.addEventListener('click', () => {
      seg.dataset.val = b.dataset.flow;
      $$('button', seg).forEach(x => x.classList.toggle('on', x === b));
    }));
  }
}

function saveCycleSheet(id){
  const s = $('#cycStart');
  const e = $('#cycEnd');
  const n = $('#cycNote');
  const seg = $('#cycFlow');
  if(!s || !s.value){ toast('Tanggal hari pertama belum diisi'); return; }
  const startKey = s.value;
  const endKey = e && e.value ? e.value : null;
  if(endKey && endKey < startKey){ toast('Tanggal terakhir tidak boleh sebelum hari pertama'); return; }
  const flow = (seg && seg.dataset.val) || 'sedang';
  const note = n ? n.value : '';

  if(id){
    const r = Store.updateCycle(id, { startKey, endKey, flow, note });
    if(!r){ toast('Catatan tidak ditemukan'); return; }
    toast('Catatan haid diperbarui');
  } else {
    Store.addCycle({ startKey, endKey, flow, note });
    toast('Haid dicatat · mulai ' + fmtShort(startKey));
  }
  closeSheet();
  render();
}

/* Simpan isi kotak catatan ke draf dulu sebelum sheet digambar ulang,
   supaya teks yang sedang diketik tidak hilang saat mengetuk tombol. */
function cycDraftSyncNote(){
  const el = $('#cycLogNote');
  if(el) cycDraft.note = el.value;
}

/* ---------- Sheet: catatan gejala satu hari ---------- */
function renderCycleLogSheet(k){
  const log = cycDraft;
  const p = Cycle.phaseAt(k, Store.getCycles());
  const info = p ? cycInfoOf(p) : null;
  const syms = log.symptoms || [];
  const future = k > Store.todayKey();
  const hasLog = !!Store.getCycleLog(k);

  openSheet('Catatan ' + fmtShort(k),
    info
      ? `${future ? 'Perkiraan fase' : 'Fase'} <b style="color:${info.color}">${esc(info.name)}</b>, hari ke-${num(p.dayNo)} dari ${num(p.cycleLen)}.`
      : 'Belum ada catatan haid, jadi fase tanggal ini belum bisa dihitung.', `
    <div class="field">
      <label class="field-label">Mood</label>
      <div class="cyc-scale">
        ${MOOD_SCALE.map(m => `<button type="button" data-s-mood="${m.v}" class="${log.mood === m.v ? 'on' : ''}">
          <span class="e">${m.e}</span><span class="t">${m.t}</span>
        </button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Energi</label>
      <div class="cyc-scale">
        ${ENERGY_SCALE.map(m => `<button type="button" data-s-energy="${m.v}" class="${log.energy === m.v ? 'on' : ''}">
          <span class="e">${m.e}</span><span class="t">${m.t}</span>
        </button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Yang kamu rasakan</label>
      <div class="cyc-log-row">
        ${CYC_SYMPTOMS.map(s => `<button type="button" class="cyc-sym ${syms.indexOf(s) >= 0 ? 'on' : ''}" data-s-sym="${esc(s)}">${esc(s)}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Catatan <span style="font-weight:600;color:var(--ink-3)">(opsional)</span></label>
      <input class="input" id="cycLogNote" type="text" maxlength="200" value="${esc(log.note || '')}" placeholder="mis. tidur kurang, banyak minum kopi">
    </div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-save-cyc-log="1">Simpan</button>
    </div>
    ${hasLog ? `<button class="btn block danger sm" style="margin-top:9px" data-del-cyc-log="1">Hapus catatan tanggal ini</button>` : ''}
  `);
}

function openCycleLog(key){
  cycLogKey = key || Store.todayKey();
  const log = Store.getCycleLog(cycLogKey) || {};
  cycDraft = {
    mood: log.mood || null,
    energy: log.energy || null,
    symptoms: (log.symptoms || []).slice(),
    note: log.note || '',
  };
  renderCycleLogSheet(cycLogKey);
}

function saveCycleLogSheet(){
  const noteEl = $('#cycLogNote');
  if(noteEl) cycDraft.note = noteEl.value;
  Store.setCycleLog(cycLogKey, cycDraft);
  closeSheet();
  render();
  toast('Catatan tersimpan');
}

/* ---------- Judul & subjudul tiap tab ---------- */
const TITLES = {
  hari:     ['Hari Ini', 'Ringkasan & analisis'],
  makan:    ['Catat Makan', 'Kalori dari gram lauk'],
  diet:     ['Diet', 'Puasa, defisit & tren berat'],
  jadwal:   ['Jadwal', 'Kalender, to-do & rutinitas'],
  siklus:   ['Siklus', 'Fase, ovulasi & PMS'],
  ibadah:   ['Ibadah', 'Sholat, hijriah & amalan'],
  monetra:  ['Monetra', 'Money net tracking'],
  atur:     ['Pengaturan', 'Profil, rencana, data'],
};

function render(scrollTop){
  if(!Store.hasProfile()){ startOnboarding(); return; }
  /* Simpan posisi baca: aksi seperti tambah air/centang tugas tidak boleh
     melompat ke atas. Pindah tab tetap memakai render(true). */
  const keepY = window.scrollY;
  const p = P();
  if(!p) return;
  applySexTheme(p.sex);

  /* Tab Siklus hanya untuk profil perempuan. Data siklus tidak dihapus:
     bila jenis kelamin diubah lagi, catatan lama tetap ada. */
  const cycleTabOn = p.sex !== 'male';
  /* Tab Ibadah (dan seluruh fitur ibadah Islam) hanya untuk profil Muslim. */
  const muslimOn = isMuslim(p);
  if(!cycleTabOn && currentTab === 'siklus') currentTab = 'hari';
  if(!muslimOn && currentTab === 'ibadah') currentTab = 'hari';
  if(!muslimOn){
    const qr = $('#quran');
    if(qr && !qr.hidden) quranClose();
  }
  const tabbarEl = $('#tabbar');
  if(tabbarEl){
    tabbarEl.classList.toggle('no-cycle', !cycleTabOn);
    tabbarEl.classList.toggle('no-ibadah', !muslimOn);
  }
  lockApplyTopbar();
  document.documentElement.classList.toggle('no-ibadah', !muslimOn);
  /* Tab Monetra: di tampilan Perempuan, motif pita latar dimatikan agar
     catatan uang lebih fokus (lihat aturan html.tab-monetra di style.css). */
  document.documentElement.classList.toggle('tab-monetra', currentTab === 'monetra');
  const cycleTabBtn = $('.tab[data-tab="siklus"]');
  if(cycleTabBtn) cycleTabBtn.hidden = !cycleTabOn;
  const ibadahTabBtn = $('.tab[data-tab="ibadah"]');
  if(ibadahTabBtn) ibadahTabBtn.hidden = !muslimOn;

  const t = TITLES[currentTab] || TITLES.hari;
  const titleEl = $('#topTitle'), subEl = $('#topSub');
  if(currentTab === 'hari'){
    /* Tab Hari Ini: judulnya jadi sapaan hangat, bukan label menu */
    titleEl.textContent = greetingWord() + ', ' + firstName(p.name);
    titleEl.classList.add('sm');
    subEl.textContent = fmtLong(Store.todayKey());
    subEl.hidden = false;
  } else {
    titleEl.textContent = t[0];
    titleEl.classList.remove('sm');
    subEl.textContent = t[1];
    subEl.hidden = false;
  }

  $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === currentTab));

  let html = '';
  if(currentTab === 'hari') html = viewHari();
  else if(currentTab === 'makan') html = viewMakan();
  else if(currentTab === 'diet') html = viewDiet();
  else if(currentTab === 'jadwal') html = viewJadwal();
  else if(currentTab === 'siklus') html = viewSiklus();
  else if(currentTab === 'ibadah') html = viewIbadah();
  else if(currentTab === 'monetra') html = (window.Monetra ? Monetra.view() : '');
  else html = viewAtur();

  const view = $('#view');
  view.innerHTML = html;
  linkFieldLabels(view);
  Store.setSetting('lastTab', currentTab);

  /* Kirim perubahan ke server (diam-diam, ditunda agar tidak spam). */
  scheduleSync(3000);

  /* Timer puasa: jalankan ticker hanya di tab Diet saat ada sesi aktif. */
  stopFastTicker();
  if(currentTab === 'diet' && Store.activeFast()) startFastTicker();

  /* Cuaca: tampilkan cache dulu (sudah dirender), lalu perbarui dari jaringan. */
  if(currentTab === 'hari') hydrateWeather();

  /* Kompas kiblat: ikat sensor orientasi hanya saat tab Ibadah terbuka. */
  if(currentTab === 'ibadah') qiblaAfterRender(); else qiblaStop();

  /* Notifikasi lokal: sholat, agenda berjam, dan pengingat fase siklus.
     Tiap jenis punya prefix kunci sendiri supaya tidak saling menghapus. */
  schedulePrayerNotify();
  scheduleTaskNotify();
  scheduleCycleNotify();

  window.scrollTo(0, scrollTop ? 0 : keepY);
}

/* Jadwalkan satu notifikasi untuk sholat berikutnya.
   Dijalankan tiap render supaya jadwal selalu ikut waktu terbaru. */
function schedulePrayerNotify(){
  if(!window.Notify) return;
  if(!isMuslim()){ Notify.clear('prayer|'); return; }
  if(!Store.getSettings().notifyPrayer){ Notify.clear('prayer|'); return; }
  /* Saat haid, jadwal sholat libur: jangan jadwalkan, bersihkan yang lama. */
  if(haidLiburToday()){ Notify.clear('prayer|'); return; }
  const pr = prayerNow();
  if(!pr || !pr.next) return;
  Notify.schedulePrayer(pr.next, {
    enabled: true,
    label: Prayer.LABEL[pr.next.key],
    timeStr: Prayer.fmt(pr.next.at),
    preMin: prayerCfg().preMin,
    dayKey: Store.todayKey(),
  });
}

/* ======================================================================
   EVENT
   ====================================================================== */

function onTabClick(e){
  const b = e.target.closest('.tab');
  if(!b) return;
  if(b.dataset.tab === 'ibadah' && !isMuslim()) return;
  planDraft = null;
  currentTab = b.dataset.tab;
  render(true);
}

/* ---------- Pasang aplikasi (PWA) & cek pembaruan manual ---------- */

function openInstallSheet(){
  if(appInstalled()){ toast('SYLA sudah terpasang di layar utama'); return; }
  if(installPrompt){
    const p = installPrompt;
    installPrompt = null;
    try { p.prompt(); } catch(_){}
    if(p.userChoice && p.userChoice.then){
      p.userChoice.then(res => {
        if(res && res.outcome === 'accepted') toast('Memasang SYLA ke layar utama…');
      }).catch(() => {});
    }
    return;
  }
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if(ios){
    openSheet('Pasang di iPhone', 'Tambahkan SYLA ke Layar Utama supaya bisa dibuka seperti aplikasi biasa dan notifikasi ikut aktif.', `
      <div class="note info" style="line-height:1.7">
        1. Ketuk tombol <b>Bagikan</b> di Safari (kotak dengan panah ke atas).<br>
        2. Pilih <b>Tambah ke Layar Utama</b>.<br>
        3. Ketuk <b>Tambah</b>.
      </div>`);
    return;
  }
  openSheet('Pasang aplikasi', 'Browser ini belum menawarkan pemasangan otomatis. Buka menu browser (⋮) lalu pilih <b>Pasang aplikasi</b> atau <b>Tambah ke layar utama</b>.', `
    <div class="note info">Setelah dipasang, SYLA bisa dibuka dari ikon layar utama dan tetap jalan offline.</div>`);
}

async function checkAppUpdate(){
  if(!('serviceWorker' in navigator)){
    toast('Browser ini belum mendukung pembaruan otomatis');
    return;
  }
  if(!navigator.onLine){ toast('Tidak ada koneksi internet'); return; }
  toast('Memeriksa pembaruan…');
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if(!reg){ location.reload(); return; }
    let found = !!(reg.installing || reg.waiting);
    const onFound = () => { found = true; };
    reg.addEventListener('updatefound', onFound);
    await reg.update();
    await new Promise(r => setTimeout(r, 1200));
    reg.removeEventListener('updatefound', onFound);
    if(found || reg.installing || reg.waiting){
      toast('Pembaruan ditemukan — memuat ulang…');
      const w = reg.installing || reg.waiting;
      if(w){
        try { w.postMessage('skip-waiting'); } catch(_){}
        try { w.postMessage({ type: 'SKIP_WAITING' }); } catch(_){}
      }
      /* Cadangan bila controllerchange tidak terpicu di browser tertentu. */
      setTimeout(() => { if(document.visibilityState !== 'hidden') location.reload(); }, 2800);
    } else {
      toast('Aplikasi sudah versi terbaru' + (appVersion() ? ' (v' + appVersion() + ')' : ''));
    }
  } catch(e){
    toast('Gagal memeriksa pembaruan');
  }
}

function onViewClick(e){
  const t = e.target;

  /* onboarding */
  const obBtn = t.closest('[data-ob]');
  if(obBtn){
    const a = obBtn.dataset.ob;
    if(a === 'next') obNext();
    else if(a === 'back') obBack();
    else if(a === 'restart') startOnboarding();
    else if(a === 'finish') obFinish();
    return;
  }

  /* onboarding: pilih jenis kelamin / status Muslim tanpa kehilangan isian */
  const obSeg = t.closest('[data-val]');
  const segWrap = t.closest('[data-seg]');
  if(obSeg && segWrap && t.closest('#onboard')){
    if(Date.now() < obSkipTap) return;
    obCapture();
    ob.error = '';
    const seg = segWrap.dataset.seg;
    ob.data[seg] = (seg === 'muslim') ? (obSeg.dataset.val === '1') : obSeg.dataset.val;
    renderOb();
    return;
  }
  const obPlan = t.closest('[data-plan]');
  if(obPlan && t.closest('#onboard')){
    obCapture();
    ob.error = '';
    ob.data.planId = obPlan.dataset.plan;
    renderOb();
    return;
  }

  /* chips tanggal makan */
  const md = t.closest('[data-meal-date]');
  if(md){ mealDate = md.dataset.mealDate; render(); return; }

  /* heatmap kebiasaan: ganti jenis yang ditampilkan */
  const hm = t.closest('[data-hm]');
  if(hm){ hmKind = hm.dataset.hm; render(); return; }

  /* ---------- Kalender ---------- */
  const calNav = t.closest('[data-cal-nav]');
  if(calNav){
    const d = new Date(calMonth.y, calMonth.m + (+calNav.dataset.calNav), 1);
    calMonth = { y: d.getFullYear(), m: d.getMonth() };
    render();
    return;
  }
  if(t.closest('[data-cal-today]')){
    calSel = Store.todayKey();
    calMonth = calMonthInit();
    render();
    return;
  }
  const calDay = t.closest('[data-cal-day]');
  if(calDay){
    calSel = calDay.dataset.calDay;
    schedMore = false;
    render();
    return;
  }

  /* ---------- Siklus: navigasi bulan & pilih tanggal ---------- */
  const cycNav = t.closest('[data-cyc-nav]');
  if(cycNav){
    if(!cycMonth) cycMonth = cycMonthInit();
    const d = new Date(cycMonth.y, cycMonth.m + (+cycNav.dataset.cycNav), 1);
    cycMonth = { y: d.getFullYear(), m: d.getMonth() };
    render();
    return;
  }
  if(t.closest('[data-cyc-today]')){
    cycMonth = cycMonthInit();
    render();
    return;
  }
  const cycDay = t.closest('[data-cyc-day]');
  if(cycDay){
    openCycleLog(cycDay.dataset.cycDay);
    return;
  }
  const cycEdit = t.closest('[data-cyc-edit]');
  if(cycEdit){
    openCycleSheet(cycEdit.dataset.cycEdit);
    return;
  }

  /* ---------- Menu bagian ringkas tab (selain Atur & Ibadah) ---------- */
  const tabSecBtn = t.closest('[data-tab-sec]');
  if(tabSecBtn){
    const id = tabSecBtn.dataset.tabSec;
    const owner = tabSecBtn.dataset.tabOwner || currentTab;
    if(!id || tabSecBtn.classList.contains('active')) return;
    tabViewSet(owner, id);
    render(true);
    /* Tempatkan menu bagian tepat di bawah topbar supaya panel yang baru
       dipilih langsung terlihat (bukan melompat ke hero/kalender di atas). */
    const navEl = document.querySelector('.ib-menu');
    const topEl = document.querySelector('.topbar');
    if(navEl){
      const off = topEl ? topEl.getBoundingClientRect().height : 0;
      const y = navEl.getBoundingClientRect().top + window.scrollY - off - 8;
      window.scrollTo(0, Math.max(0, y));
    }
    return;
  }

  /* ---------- Ibadah: menu seksi, kalender hijriah & pilih kota ---------- */
  const ibSec = t.closest('[data-ib-sec]');
  if(ibSec){
    if(!isMuslim()) return;
    const id = ibSec.dataset.ibSec;
    if(!id || id === ibSection) return;
    ibSection = id;
    render(true);
    /* Daftar surat (meta) diambil saat seksi itu dibuka, bukan saat start. */
    if(id === 'quran' && !(window.QURAN && window.QURAN.meta && window.QURAN.meta.length)){
      ensureQuranMeta().then(ok => {
        if(!ok){ toast("Gagal memuat teks Al-Qur'an. Periksa koneksi lalu coba lagi."); return; }
        if(currentTab === 'ibadah' && ibSection === 'quran'){
          const y = window.scrollY;
          render();
          window.scrollTo(0, y);
        }
      });
    }
    return;
  }
  const hijNav = t.closest('[data-hij-nav]');
  if(hijNav){
    if(!hijMonth) hijMonth = hijInit();
    let m = hijMonth.m + (+hijNav.dataset.hijNav);
    let y = hijMonth.y;
    if(m < 1){ m = 12; y--; }
    if(m > 12){ m = 1; y++; }
    hijMonth = { y, m };
    render();
    return;
  }
  if(t.closest('[data-hij-today]')){
    hijMonth = hijInit();
    render();
    return;
  }
  /* ---------- Target puasa (chip) ---------- */
  const ft = t.closest('[data-fast-target]');
  if(ft){
    const v = ft.dataset.fastTarget;
    if(v === 'custom'){
      const wrap = $('#fastCustomWrap');
      if(wrap){
        wrap.style.display = '';
        const inp = $('#fastCustomH');
        if(inp){ inp.focus(); inp.select && inp.select(); }
      }
      $$('#fastTargetChips .chip').forEach(c => c.classList.remove('on'));
      ft.classList.add('on');
    } else {
      Store.setSetting('fastTargetH', +v);
      render();
    }
    return;
  }

  /* ---------- Daftar belanja ---------- */
  const shoCheck = t.closest('[data-sho-check]');
  if(shoCheck){
    e.stopPropagation();
    const it = Store.toggleShoppingItem(shoCheck.dataset.shoCheck);
    render();
    if(it) toast(it.checked ? it.name + ' sudah dibeli' : it.name + ' belum dibeli');
    return;
  }
  const shoOpen = t.closest('[data-sho-open]');
  if(shoOpen){ openShoppingSheet(shoOpen.dataset.shoOpen); return; }
  const shoDel = t.closest('[data-sho-del]');
  if(shoDel){
    e.stopPropagation();
    Store.deleteShoppingItem(shoDel.dataset.shoDel);
    render();
    toast('Item belanja dihapus');
    return;
  }

  /* ---------- Tugas ---------- */
  const tDone = t.closest('[data-task-done]');
  if(tDone){
    e.stopPropagation();
    const key = tDone.dataset.taskKey || calSel;
    const nowDone = Store.toggleTask(key, tDone.dataset.taskDone);
    render();
    toast(nowDone ? 'Ditandai selesai' : 'Ditandai belum selesai');
    return;
  }
  const tOpen = t.closest('[data-task-open]');
  if(tOpen){
    openTaskSheet(tOpen.dataset.taskKey || calSel, tOpen.dataset.taskOpen);
    return;
  }

  /* riwayat puasa → detail */
  const fOpen = t.closest('[data-fast-open]');
  if(fOpen){ openFastDetail(fOpen.dataset.fastOpen); return; }

  /* menu tersimpan di tab Makan → catat satu ketukan */
  const menuLogView = t.closest('[data-menu-log]');
  if(menuLogView){ logMenu(menuLogView.dataset.menuLog); return; }

  /* aksi umum (delegasi global) */
  const act = t.closest('[data-act]');
  if(act){ handleAction(act.dataset.act, act); return; }
}

function handleAction(act, el){
  const key = Store.todayKey();

  if(act === 'go-monetra'){ currentTab = 'monetra'; render(true); return; }
  if(act === 'mn-add-expense'){ if(window.Monetra) Monetra.openTx('expense'); return; }
  if(act === 'go-makan'){ currentTab = 'makan'; render(true); return; }
  if(act === 'go-atur'){ currentTab = 'atur'; render(true); return; }
  if(act === 'go-jadwal'){ currentTab = 'jadwal'; render(true); return; }
  if(act === 'go-diet'){ currentTab = 'diet'; render(true); return; }
  if(act === 'go-ibadah'){ if(!isMuslim()) return; currentTab = 'ibadah'; render(true); return; }
  /* Semua aksi khusus ibadah ditolak saat fitur ibadah dinonaktifkan. */
  if(!isMuslim() && /^(prayer-|pray-|deed-|sunnah-|pages-step|qibla-|quran-|hijri-)/.test(act)) return;

  /* ---------- Fitur ibadah: aktif / nonaktif (dari Pengaturan) ---------- */
  if(act === 'set-muslim'){
    const want = !!(el && el.dataset.val === '1');
    const prof0 = Store.getProfile();
    if(!prof0 || isMuslim(prof0) === want) return;
    Store.setProfile({ muslim: want });
    planDraft = null;
    if(!want){
      if(window.Notify) Notify.clear('prayer|');
      const qr = $('#quran');
      if(qr && !qr.hidden) quranClose();
      toast('Fitur ibadah dinonaktifkan dan disembunyikan');
    } else {
      toast('Fitur ibadah diaktifkan kembali');
    }
    render();
    return;
  }

  /* ---------- Al-Qur'an ---------- */
  const loadThenQuran = (surah, ayah) => {
    toast("Memuat daftar surat…");
    ensureQuranMeta().then(ok => {
      if(ok) quranOpen(surah, ayah);
      else toast("Gagal memuat Al-Qur'an. Periksa koneksi lalu coba lagi.");
    });
  };
  if(act === 'quran-open'){
    const surah = +(el && el.dataset.s) || null;
    const ayah = +(el && el.dataset.a) || 0;
    if(!(window.QURAN && window.QURAN.meta && window.QURAN.meta.length)){ loadThenQuran(surah, ayah); return; }
    quranOpen(surah, ayah);
    return;
  }
  if(act === 'quran-list'){
    if(!window.QURAN){ loadThenQuran(null); return; }
    quranOpen(null); return;
  }
  if(act === 'quran-target'){
    openQuranTarget();
    return;
  }
  if(act === 'quran-target-set'){
    const v = Math.round(+(el && el.dataset.v));
    if(v !== 0 && !(v >= 1 && v <= 300)) return;
    Store.setQuran({ target: v });
    closeSheet();
    render();
    toast(v ? 'Target tilawah: ' + v + ' ayat/hari' : 'Target tilawah dimatikan');
    return;
  }
  if(act === 'quran-target-custom'){
    const inp = $('#qrTargetCustom');
    const v = Math.round(+(inp && inp.value));
    if(!isFinite(v) || v < 1 || v > 300){ toast('Isi angka 1–300 ayat'); return; }
    Store.setQuran({ target: v });
    closeSheet();
    render();
    toast('Target tilawah: ' + v + ' ayat/hari');
    return;
  }

  /* ---------- Ibadah ---------- */
  if(act === 'qibla-start'){ qiblaStart(); return; }
  if(act === 'set-theme'){
    const v = el && el.dataset.theme;
    if(v === 'light' || v === 'dark' || v === 'auto'){
      Store.setSetting('theme', v);
      applyTheme();
      render();
      toast(v === 'dark' ? 'Tema gelap aktif' : v === 'auto' ? 'Tema mengikuti sistem' : 'Tema terang aktif');
    }
    return;
  }
  if(act === 'atur-toggle'){
    const sec = el && el.dataset.sec;
    if(sec){
      const next = (aturOpen === sec) ? null : sec;
      /* Tutup / pindah section = batalkan pilihan rencana yang belum disimpan. */
      if(next !== 'rencana') planDraft = null;
      aturOpen = next;
      render();
    }
    return;
  }
  if(act === 'pick-plan'){
    const id = el && el.dataset.planId;
    if(!id || !window.DIET_PLANS.some(x => x.id === id)) return;
    /* Hanya menandai pilihan; belum mengubah profil. */
    planDraft = id;
    render();
    return;
  }
  if(act === 'cancel-plan'){
    planDraft = null;
    render();
    toast('Pilihan dibatalkan');
    return;
  }
  if(act === 'save-plan'){
    const prof = Store.getProfile();
    const curId = prof ? prof.planId : null;
    const id = planDraft;
    if(!id || id === curId){ toast('Belum ada perubahan untuk disimpan'); return; }
    const p = window.DIET_PLANS.find(x => x.id === id);
    if(!p) return;
    Store.setProfile({ planId: id });
    planDraft = null;
    render();
    toast('Rencana diet disimpan: ' + p.name);
    return;
  }
  if(act === 'pray-toggle'){
    const k = el && el.dataset.key;
    if(!k) return;
    const key = Store.todayKey();
    const group = k === 'sunrise' ? 'deeds' : 'prayers';
    const ib = Store.getIbadah(key);
    const curVal = k === 'sunrise' ? !!(ib.deeds && ib.deeds.sunrise) : !!(ib.prayers && ib.prayers[k]);
    /* Hanya boleh menandai bila waktunya sudah masuk; membatalkan centang tetap boleh. */
    const pr = prayerNow();
    const at = pr && pr.t ? pr.t[k] : null;
    if(!curVal && (!pr || at == null || at > pr.now)){
      toast(k === 'sunrise' ? 'Syuruq belum tiba' : `${Prayer.LABEL[k]} belum masuk waktunya` + (at != null ? ` · ${Prayer.fmt(at)}` : ''));
      return;
    }
    Store.toggleIbadah(key, group, k);
    render();
    const ib2 = Store.getIbadah(key);
    const nowVal = k === 'sunrise' ? !!(ib2.deeds && ib2.deeds.sunrise) : !!(ib2.prayers && ib2.prayers[k]);
    if(nowVal) toast(k === 'sunrise' ? 'Syuruq ditandai' : Prayer.LABEL[k] + ' ditandai selesai');
    return;
  }
  if(act === 'deed-toggle'){
    const id = el && el.dataset.id;
    if(id) Store.toggleIbadah(Store.todayKey(), 'deeds', id);
    render();
    return;
  }
  if(act === 'sunnah-toggle'){
    const id = el && el.dataset.id;
    if(id){
      Store.toggleIbadah(Store.todayKey(), 'sunnah', id);
      const s = Hijri.SUNNAH_PRAYERS.find(x => x.id === id);
      const now = Store.getIbadah(Store.todayKey());
      if(s && now.sunnah[id]) toast(s.t + ' ditandai');
    }
    render();
    return;
  }
  if(act === 'pages-step'){
    const step = +(el && el.dataset.step) || 0;
    const cur = Store.getIbadah(Store.todayKey());
    Store.setIbadah(Store.todayKey(), { pages: Math.max(0, (cur.pages || 0) + step) });
    render();
    return;
  }
  if(act === 'prayer-settings'){ openPrayerSettings(); return; }
  if(act === 'weather-open'){ openWeatherSheet(); return; }
  if(act === 'weather-reload'){ weatherReload(); return; }
  if(act === 'weather-pick-city'){ openCityPicker('weather'); return; }
  if(act === 'prayer-use-gps'){ useGeoLocation(); return; }
  if(act === 'prayer-pick-city'){ openCityPicker(); return; }
  if(act === 'prayer-method'){
    savePrayerCfg({ method: (el && el.dataset.method) || 'kemenkes' });
    const sheetOpen = $('#sheet') && !$('#sheet').hidden;
    render();
    if(sheetOpen) openPrayerSettings();
    return;
  }
  if(act === 'prayer-asr'){
    savePrayerCfg({ asr: +(el && el.dataset.asr) || 1 });
    const sheetOpen = $('#sheet') && !$('#sheet').hidden;
    render();
    if(sheetOpen) openPrayerSettings();
    return;
  }
  if(act === 'hijri-offset'){
    const v = clamp(+(el && el.dataset.off) || 0, -2, 2);
    savePrayerCfg({ hijriOffset: v });
    hijMonth = null;
    const sheetOpen = $('#sheet') && !$('#sheet').hidden;
    render();
    if(sheetOpen) openPrayerSettings();
    toast('Koreksi hijriah: ' + (v > 0 ? '+' : '') + v + ' hari');
    return;
  }
  if(act === 'prayer-notify'){
    const on = !prayerCfg().notify;
    savePrayerCfg({ notify: on });
    const sheetOpen = $('#sheet') && !$('#sheet').hidden;
    render();
    if(sheetOpen) openPrayerSettings();
    toast(on ? 'Pengingat sholat di Hari Ini aktif' : 'Pengingat sholat dimatikan');
    return;
  }
  if(act === 'prayer-haid'){
    const on = !prayerCfg().haidLibur;
    savePrayerCfg({ haidLibur: on });
    const sheetOpen = $('#sheet') && !$('#sheet').hidden;
    render();
    if(sheetOpen) openPrayerSettings();
    toast(on ? 'Jadwal sholat libur saat haid' : 'Pengingat sholat tetap berjalan saat haid');
    return;
  }
  if(act === 'prayer-push'){
    const cur = !!Store.getSettings().notifyPrayer;
    if(!cur){
      const st = Notify.status();
      if(!st.ok){
        toast(st.text);
        if(st.code === 'prompt'){
          Notify.request().then(res => {
            if(res === 'granted'){
              Store.setSetting('notifyPrayer', true);
              const sheetOpen = $('#sheet') && !$('#sheet').hidden;
              render();
              if(sheetOpen) openPrayerSettings();
              toast('Notifikasi sholat aktif');
            } else {
              toast('Izin notifikasi tidak diberikan');
            }
          });
        }
        return;
      }
      Store.setSetting('notifyPrayer', true);
    } else {
      Store.setSetting('notifyPrayer', false);
      Notify.clear('prayer|');
    }
    const sheetOpen = $('#sheet') && !$('#sheet').hidden;
    render();
    if(sheetOpen) openPrayerSettings();
    toast(!cur ? 'Notifikasi sholat aktif' : 'Notifikasi sholat dimatikan');
    return;
  }
  if(act === 'mascot-pick'){
    const k = el && el.dataset.key;
    if(k){
      const cur = Store.getSettings().mascot || {};
      Store.setSetting('mascot', { mode: cur.mode === 'manual' && cur.key === k ? 'auto' : 'manual', key: k });
      const sheetOpen = $('#sheet') && !$('#sheet').hidden;
      render();
      if(sheetOpen) openMascotPicker();
    }
    return;
  }
  if(act === 'mascot-auto'){
    Store.setSetting('mascot', { mode: 'auto', key: null });
    const sheetOpen = $('#sheet') && !$('#sheet').hidden;
    render();
    if(sheetOpen) openMascotPicker();
    toast('Ekspresi maskot kembali otomatis');
    return;
  }
  if(act === 'mascot-settings'){ openMascotPicker(); return; }

  /* ---------- Siklus ---------- */
  if(act === 'go-siklus'){ currentTab = 'siklus'; render(true); return; }
  if(act === 'cyc-add'){ openCycleSheet(null); return; }
  if(act === 'cyc-end'){
    const today = Store.todayKey();
    const open = Store.getCycles().filter(c => !c.endKey && c.startKey <= today);
    const c = open[open.length - 1];
    if(!c){ toast('Tidak ada haid yang sedang berjalan'); return; }
    if(!confirm('Tandai haid selesai hari ini (' + fmtLong(today) + ')?')) return;
    const r = Store.updateCycle(c.id, { endKey: today });
    if(!r){ toast('Gagal menyimpan'); return; }
    toast('Haid selesai · ' + Cycle.bleedOf(r, today) + ' hari');
    render();
    return;
  }
  if(act === 'cyc-ics-open'){ openCycleICS(); return; }
  if(act === 'cyc-csv'){ exportCycleCSV(); return; }
  if(act === 'cyc-lead'){
    const v = +(el && el.dataset.lead);
    if([1, 2, 3, 5].indexOf(v) >= 0){
      Store.setSetting('cycleLeadDays', v);
      render();
      toast('Pengingat siklus: ' + v + ' hari sebelum');
    }
    return;
  }
  if(act === 'cyc-notify'){
    const cur = !!Store.getSettings().notifyCycle;
    if(!cur){
      const st = Notify.status();
      if(!st.ok){
        toast(st.text);
        if(st.code === 'prompt'){
          Notify.request().then(res => {
            if(res === 'granted'){
              Store.setSetting('notifyCycle', true);
              render();
              toast('Pengingat siklus aktif');
            } else {
              toast('Izin notifikasi tidak diberikan');
            }
          });
        }
        return;
      }
      Store.setSetting('notifyCycle', true);
    } else {
      Store.setSetting('notifyCycle', false);
      Notify.clear('cycle|');
      cycleNotifKey = null;
    }
    render();
    toast(!cur ? 'Pengingat siklus aktif' : 'Pengingat siklus dimatikan');
    return;
  }
  if(act === 'cyc-log'){ openCycleLog((el && el.dataset.key) || Store.todayKey()); return; }
  if(act === 'cyc-mood'){
    const key = Store.todayKey();
    const cur = Store.getCycleLog(key) || {};
    const v = +(el && el.dataset.mood);
    Store.setCycleLog(key, { mood: cur.mood === v ? null : v });
    render();
    return;
  }
  if(act === 'cyc-sym'){
    const key = Store.todayKey();
    const cur = Store.getCycleLog(key) || {};
    const sym = el && el.dataset.sym;
    if(!sym) return;
    const arr = (cur.symptoms || []).slice();
    const i = arr.indexOf(sym);
    if(i >= 0) arr.splice(i, 1); else arr.push(sym);
    Store.setCycleLog(key, { symptoms: arr });
    render();
    return;
  }

  if(act === 'add-task'){ openTaskSheet(calSel || key, null); return; }
  if(act === 'quick-task'){
    const q = (window.QUICK_REMINDERS || [])[+(el && el.dataset.qi)];
    openTaskSheet(calSel || key, null, q || null);
    return;
  }
  if(act === 'manage-routines'){ openRoutines(); return; }
  if(act === 'check-slot'){ openSlotFinder(); return; }
  if(act === 'export-ics'){ openICS(); return; }
  if(act === 'report-open'){ openReportSheet(); return; }
  if(act === 'report-build'){
    const inp = $('#rpMonth');
    const ym = inp && inp.value;
    if(!ym || !/^\d{4}-\d{2}$/.test(ym)){ toast('Pilih bulan laporan dulu'); return; }
    closeSheet();
    openReport(ym);
    return;
  }
  if(act === 'report-print'){ window.print(); return; }
  if(act === 'report-close'){ closeReport(); return; }
  if(act === 'sched-more'){ schedMore = !schedMore; render(); return; }
  if(act === 'overdue-more'){ overdueMore = !overdueMore; render(); return; }
  if(act === 'task-notify'){ toggleTaskNotify(); return; }

  /* ---------- Daftar belanja ---------- */
  if(act === 'sho-add'){ openShoppingSheet(null); return; }
  if(act === 'sho-clear-done'){
    const n = Store.getShopping().done.length;
    if(!n){ toast('Belum ada yang ditandai sudah dibeli'); return; }
    Store.clearShoppingDone();
    render();
    toast(n + ' item sudah dibeli dibersihkan');
    return;
  }

  if(act === 'add-food'){ openFoodPicker(); return; }
  if(act === 'add-act'){ openActivity(); return; }
  if(act === 'add-weight'){ openWeight(); return; }

  /* ---------- Menu tersimpan ---------- */
  if(act === 'menu-new'){ menuDraft = null; openMenuEditor(null); return; }
  if(act === 'menu-manage'){ menuDraft = null; openMenuManage(); return; }
  if(act === 'menu-add-item'){ menuDraftSync(); openFoodPickerForMenu(); return; }

  if(act === 'water-add'){
    const add = +(el && el.dataset.add) || 250;
    Store.updateDay(key, d => { d.water = (d.water||0) + add; });
    render(); toast('+' + add + ' ml'); return;
  }
  if(act === 'water-reset'){
    Store.updateDay(key, d => { d.water = 0; });
    render(); return;
  }
  if(act === 'water-less'){
    Store.updateDay(key, d => { d.water = Math.max(0, (d.water||0) - 250); });
    render(); return;
  }
  if(act === 'water-ref'){
    openWaterRef(); return;
  }
  if(act === 'water-mode'){
    const mode = el && el.dataset.mode;
    if(mode) Store.setProfile({ waterMode: mode });
    const sheetOpen = $('#sheet') && !$('#sheet').hidden;
    render();
    if(sheetOpen) openWaterRef();
    toast('Patokan air: ' + ({ bb:'berat badan', akg:'AKG Kemenkes', efsa:'EFSA', manual:'manual' }[mode] || mode));
    return;
  }
  if(act === 'save-water-manual'){
    const v = Math.max(800, Math.min(5000, +($('#setWaterManual') && $('#setWaterManual').value) || 2000));
    Store.setProfile({ waterMode: 'manual', waterManual: Math.round(v / 50) * 50 });
    render(); toast('Target air manual: ' + num(v) + ' ml'); return;
  }
  if(act === 'water-hot'){
    const on = !Store.getSettings().waterHot;
    Store.setSetting('waterHot', on);
    const sheetOpen = $('#sheet') && !$('#sheet').hidden;
    render();
    if(sheetOpen) openWaterRef();
    toast(on ? 'Tambahan air cuaca panas aktif (+400 ml)' : 'Tambahan air cuaca panas dimatikan');
    return;
  }

  /* ---------- Timer puasa ---------- */
  if(act === 'fast-start'){
    let target = +(el && el.dataset.target) || +(Store.getSettings().fastTargetH || 16);
    const custom = $('#fastCustomH');
    if(custom && custom.offsetParent !== null){
      const v = +custom.value;
      if(v >= 1 && v <= 48) target = v;
    }
    Store.startFast(target);
    Store.setSetting('fastTargetH', target);
    render();
    toast('Timer puasa dimulai · target ' + num(target,1) + ' jam');
    return;
  }
  if(act === 'fast-end'){
    const f = Store.endFast();
    stopFastTicker();
    render();
    if(f) toast('Puasa selesai · ' + num(Store.fastHours(f),1) + ' jam tercatat');
    return;
  }
  if(act === 'fast-edit'){ openFastEdit(); return; }
  if(act === 'fast-manual'){ openFastManual(); return; }

  if(act === 'toggle-fastday'){
    Store.updateDay(key, d => { d.fastDay = !d.fastDay; });
    render(); toast('Status hari diperbarui'); return;
  }

  if(act === 'save-prefs'){
    const a = $('#setActivity').value;
    const tw = +$('#setTarget').value;
    if(!tw || tw < 25 || tw > 250){ toast('Target berat tidak valid'); return; }
    Store.setProfile({ activity:a, targetWeight:tw });
    render(); toast('Preferensi tersimpan'); return;
  }

  if(act === 'edit-profile'){ openEditProfile(); return; }

  /* ---------- Akun & sinkron ---------- */
  if(act === 'gate-account'){
    $('#app').hidden = true;
    if(window.Gate) Gate.show(true);
    return;
  }
  if(act === 'open-feedback'){ if(window.Community) Community.openFeedback(); return; }
  if(act === 'open-myfeedback'){ if(window.Community) Community.openMyFeedback(); return; }
  if(act === 'open-admin'){
    if(window.Admin) Admin.open();
    return;
  }
  if(act === 'sync-now'){ doSync(true); return; }
  if(act === 'logout'){
    if(!confirm('Keluar dari akun?\n\nSemua data akun ini di HP akan dihapus. Datamu tetap aman di server dan otomatis diunduh lagi saat kamu masuk kembali.')) return;
    toast('Mengeluarkan akun…');
    /* Cabut sesi server, bersihkan semua jejak syla.* di perangkat, lalu
       muat ulang: splash muncul lagi dan langsung ke halaman sambutan. */
    wipeDeviceAndReload();
    return;
  }

  /* ---------- Kunci aplikasi (PIN) ---------- */
  if(act === 'lock-setup'){ openLockSetupSheet(); return; }
  if(act === 'lock-now'){ lockNow(); return; }
  if(act === 'lock-change'){ openLockChangeSheet(); return; }
  if(act === 'lock-timeout'){ openLockTimeoutSheet(); return; }
  if(act === 'lock-disable'){ openLockDisableSheet(); return; }

  if(act === 'app-install'){ openInstallSheet(); return; }
  if(act === 'app-update'){ checkAppUpdate(); return; }
  if(act === 'export'){ doExport(); return; }
  if(act === 'backup-snooze'){
    /* Tunda 3 hari: cukup untuk menyiapkan waktu tanpa mengabaikan terus. */
    const d = new Date();
    d.setDate(d.getDate() + 3);
    Store.setSetting('backupSnoozeUntil', Store.dateKey(d));
    render();
    toast('Pengingat backup ditunda 3 hari');
    return;
  }
  if(act === 'import'){
    const inp = $('#importFile');
    if(inp) inp.click();
    return;
  }
  if(act === 'reset'){
    if(confirm('Hapus SEMUA data (profil, catatan makan, berat)? Tindakan ini tidak bisa dibatalkan.')){
      Store.reset();
      saveLockCfg(null);
      if(lockActive) hideLockScreen(true);
      lockApplyTopbar();
      $('#app').hidden = true;
      startOnboarding();
      toast('Data dihapus');
    }
    return;
  }
}

/* ---------- Sheet events (delegasi pada #sheet) ---------- */

function onSheetClick(e){
  const t = e.target;

  if(t.dataset.close || t.closest('[data-close]')){ closeSheet(); return; }

  const cat = t.closest('[data-cat]');
  if(cat){
    foodPick.cat = cat.dataset.cat; foodPick.q = '';
    const s = $('#foodSearch'); if(s) s.value = '';
    renderFoodCats(); renderFoodList(); return;
  }

  const customNew = t.closest('[data-custom-new]');
  if(customNew){ openCustomEditor(null); return; }

  const fpRemove = t.closest('[data-fp-remove]');
  if(fpRemove){ removePickItem(+fpRemove.dataset.fpRemove); return; }

  const fpItem = t.closest('[data-fp-item]');
  if(fpItem){ openFoodPortion(+fpItem.dataset.fpItem); return; }

  const food = t.closest('[data-food]');
  if(food){ toggleFood(food.dataset.food); return; }

  const fpSubmit = t.closest('[data-fp-submit]');
  if(fpSubmit){ saveFood(); return; }

  const fpSave = t.closest('[data-fp-save]');
  if(fpSave){
    const inp = $('#grams');
    const cur = foodPick.items[foodPick.active];
    if(inp && cur) cur.grams = Math.max(1, Math.round(+inp.value || 1));
    foodPick.step = 1;
    foodPick.fresh = foodPick.active;
    renderFoodPicker();
    const sh = $('#sheet .sheet'); if(sh) sh.scrollTop = 0;
    return;
  }

  const cfNewIng = t.closest('[data-cf-new-ing]');
  if(cfNewIng){
    if(cfDraft){
      cfCollect();
      cfDraft.ingredients.push(newIngredientRow());
      renderCustomFoodEditor($('#fpWrap'), true);
    }
    return;
  }
  const cfIngDel = t.closest('[data-cf-ing-del]');
  if(cfIngDel){
    if(cfDraft && cfDraft.ingredients.length > 1){
      cfCollect();
      cfDraft.ingredients.splice(+cfIngDel.dataset.cfIngDel, 1);
      renderCustomFoodEditor($('#fpWrap'), true);
    }
    return;
  }
  const cfSave = t.closest('[data-cf-save]');
  if(cfSave){ saveCustomFood(); return; }
  const cfDel = t.closest('[data-cf-del]');
  if(cfDel){ deleteCustomFood(cfDel.dataset.cfDel); return; }

  const backPick = t.closest('[data-fp-back]');
  if(backPick){
    if(foodPick.step === 'custom') cfDraft = null;
    foodPick.step = 1; foodPick.fresh = -1;
    renderFoodPicker();
    const sh = $('#sheet .sheet'); if(sh) sh.scrollTop = 0;
    return;
  }

  const step = t.closest('[data-step]');
  if(step){
    const inp = $('#grams');
    if(inp){
      const cur = foodPick.items[foodPick.active];
      const f = cur ? Engine.foodById(cur.foodId) : null;
      const inc = (f && f.g >= 100) ? 10 : 5;
      inp.value = Math.max(1, (+inp.value || 0) + (+step.dataset.step) * inc);
      inp.dispatchEvent(new Event('input'));
    }
    return;
  }

  const grams = t.closest('[data-grams]');
  if(grams){
    const inp = $('#grams');
    if(inp){ inp.value = grams.dataset.grams; inp.dispatchEvent(new Event('input')); }
    return;
  }

  const astep = t.closest('[data-astep]');
  if(astep){
    const inp = $('#actMin');
    if(inp){ inp.value = Math.max(1, (+inp.value || 0) + (+astep.dataset.astep)); inp.dispatchEvent(new Event('input')); }
    return;
  }

  const addAct = t.closest('[data-add-act]');
  if(addAct){ saveActivity(); return; }

  const saveW = t.closest('[data-save-weight]');
  if(saveW){ saveWeight(); return; }

  /* ---------- Menu tersimpan ---------- */
  const menuSave = t.closest('[data-menu-save]');
  if(menuSave){ saveMenuSheet(); return; }
  const menuDelItem = t.closest('[data-menu-del-item]');
  if(menuDelItem){
    const i = +menuDelItem.dataset.menuDelItem;
    if(menuDraft && menuDraft.items[i]){
      menuDraft.items.splice(i, 1);
      renderMenuSheet();
    }
    return;
  }
  const menuEdit = t.closest('[data-menu-edit]');
  if(menuEdit){ menuDraft = null; openMenuEditor(menuEdit.dataset.menuEdit); return; }
  const menuDel = t.closest('[data-menu-del]');
  if(menuDel){
    if(confirm('Hapus menu ini? Catatan makan yang sudah ada tidak ikut terhapus.')){
      Store.deleteMenu(menuDel.dataset.menuDel);
      menuDraft = null;
      closeSheet(); render(); toast('Menu dihapus');
    }
    return;
  }
  const menuLog = t.closest('[data-menu-log]');
  if(menuLog){ logMenu(menuLog.dataset.menuLog); return; }

  /* ---------- Tugas ---------- */
  const saveTask = t.closest('[data-save-task]');
  if(saveTask){ saveTaskSheet(); return; }
  const delTask = t.closest('[data-del-task]');
  if(delTask){
    if(confirm('Hapus agenda ini?')){
      Store.deleteTask(taskCtx.key || calSel, delTask.dataset.delTask);
      closeSheet(); render(); toast('Agenda dihapus');
    }
    return;
  }

  /* ---------- Rutinitas ---------- */
  const rtNew = t.closest('[data-routine-new]');
  if(rtNew){ openRoutineEdit(null); return; }
  const rtEdit = t.closest('[data-routine-edit]');
  if(rtEdit){ openRoutineEdit(rtEdit.dataset.routineEdit); return; }
  const rtDel = t.closest('[data-routine-del]');
  if(rtDel){
    if(confirm('Hapus rutinitas ini? Agenda yang belum selesai ikut dihapus.')){
      Store.deleteRoutine(rtDel.dataset.routineDel);
      openRoutines(); render(); toast('Rutinitas dihapus');
    }
    return;
  }
  const rtSave = t.closest('[data-save-routine]');
  if(rtSave){ saveRoutineSheet(rtSave.dataset.saveRoutine || null); return; }

  /* ---------- Ekspor .ics ---------- */
  const icsBtn = t.closest('[data-ics]');
  if(icsBtn){ exportICS(icsBtn.dataset.ics); return; }
  const cycIcsBtn = t.closest('[data-cyc-ics]');
  if(cycIcsBtn){ exportCycleICS(cycIcsBtn.dataset.cycIcs); return; }

  /* ---------- Daftar belanja di sheet ---------- */
  const shoCatBtn = t.closest('[data-sho-cat]');
  if(shoCatBtn){
    $$('#shoCats .chip').forEach(c => c.classList.toggle('on', c === shoCatBtn));
    return;
  }
  const saveSho = t.closest('[data-save-sho]');
  if(saveSho){ saveShoppingSheet(saveSho.dataset.saveSho || null); return; }
  const delSho = t.closest('[data-del-sho]');
  if(delSho){
    Store.deleteShoppingItem(delSho.dataset.delSho);
    closeSheet(); render(); toast('Item belanja dihapus');
    return;
  }

  /* ---------- Puasa ---------- */
  const saveFast = t.closest('[data-save-fast]');
  if(saveFast){ saveFastEdit(saveFast.dataset.saveFast); return; }
  const saveFastManual = t.closest('[data-save-fast-manual]');
  if(saveFastManual){ saveFastManualSession(); return; }
  const fastOpen = t.closest('[data-fast-open]');
  if(fastOpen){ openFastDetail(fastOpen.dataset.fastOpen); return; }
  const fastDel = t.closest('[data-fast-del]');
  if(fastDel){
    if(confirm('Hapus sesi puasa ini dari riwayat?')){
      Store.deleteFast(fastDel.dataset.fastDel);
      closeSheet(); render(); toast('Sesi puasa dihapus');
    }
    return;
  }

  /* ---------- Rutinitas: aktif/nonaktif ---------- */
  const rtActive = t.closest('[data-routine-active]');
  if(rtActive){
    const id = rtActive.dataset.routineActive;
    const r = Store.getRoutines().find(x => x.id === id);
    Store.updateRoutine(id, { active: !(r && r.active) });
    openRoutines(); render();
    toast(r && r.active ? 'Rutinitas dinonaktifkan' : 'Rutinitas diaktifkan');
    return;
  }

  /* ---------- Siklus: simpan / hapus catatan haid ---------- */
  const saveCyc = t.closest('[data-save-cyc]');
  if(saveCyc){ saveCycleSheet(saveCyc.dataset.saveCyc || null); return; }
  const delCyc = t.closest('[data-del-cyc]');
  if(delCyc){
    if(confirm('Hapus catatan haid ini? Perhitungan fase ikut berubah.')){
      Store.deleteCycle(delCyc.dataset.delCyc);
      closeSheet(); render(); toast('Catatan haid dihapus');
    }
    return;
  }

  /* ---------- Siklus: log gejala di sheet ---------- */
  const sMood = t.closest('[data-s-mood]');
  if(sMood){
    cycDraftSyncNote();
    const v = +sMood.dataset.sMood;
    cycDraft.mood = cycDraft.mood === v ? null : v;
    renderCycleLogSheet(cycLogKey);
    return;
  }
  const sEnergy = t.closest('[data-s-energy]');
  if(sEnergy){
    cycDraftSyncNote();
    const v = +sEnergy.dataset.sEnergy;
    cycDraft.energy = cycDraft.energy === v ? null : v;
    renderCycleLogSheet(cycLogKey);
    return;
  }
  const sSym = t.closest('[data-s-sym]');
  if(sSym){
    cycDraftSyncNote();
    const sym = sSym.dataset.sSym;
    const arr = cycDraft.symptoms || (cycDraft.symptoms = []);
    const i = arr.indexOf(sym);
    if(i >= 0) arr.splice(i, 1); else arr.push(sym);
    renderCycleLogSheet(cycLogKey);
    return;
  }
  const saveCycLog = t.closest('[data-save-cyc-log]');
  if(saveCycLog){ saveCycleLogSheet(); return; }
  const delCycLog = t.closest('[data-del-cyc-log]');
  if(delCycLog){
    Store.deleteCycleLog(cycLogKey);
    closeSheet(); render(); toast('Catatan hari itu dihapus');
    return;
  }

  /* aksi pemilih lokasi (provinsi → kota → kecamatan) */
  const locStepBtn = t.closest('[data-loc-step]');
  if(locStepBtn && locPick){
    const step = locStepBtn.dataset.locStep;
    if(step === 'prov'){ locPick.step = 'prov'; locPick.city = null; }
    else if(step === 'city' && locPick.prov){ locPick.step = 'city'; }
    renderCityPicker();
    return;
  }
  const locProvBtn = t.closest('[data-loc-prov]');
  if(locProvBtn && locPick){
    const p = Places.PROVINCES.find(x => x.name === locProvBtn.dataset.locProv);
    if(p){ locPick.prov = p; locPick.city = null; locPick.step = 'city'; renderCityPicker(); }
    return;
  }
  const locCityBtn = t.closest('[data-loc-city]');
  if(locCityBtn && locPick && locPick.prov){
    const c = locPick.prov.cities.find(x => x.name === locCityBtn.dataset.locCity);
    if(c){ locPick.city = c; locPick.step = 'district'; renderCityPicker(); }
    return;
  }
  const locDistBtn = t.closest('[data-loc-district]');
  if(locDistBtn && locPick && locPick.prov && locPick.city){
    const d = locPick.city.districts.find(x => x.name === locDistBtn.dataset.locDistrict);
    if(d){
      const loc = {
        name: locPick.city.name, prov: locPick.prov.name, district: d.name,
        lat: d.lat, lng: d.lng, tz: locPick.prov.tz,
      };
      savePrayerCfg({ city: loc });
      hijMonth = null;
      locPick = null;
      render();
      afterCityPicked();
      toast('Lokasi: ' + Places.placeName(loc) + ' · ' + Places.tzLabel(loc.tz));
    }
    return;
  }

  /* aksi umum yang dipakai di dalam sheet (mis. pilih patokan air) */
  const act = t.closest('[data-act]');
  if(act){ handleAction(act.dataset.act, act); return; }
}
function saveFood(){
  const items = fpItems().map(it => ({
    foodId: it.foodId,
    grams: Math.max(1, Math.round(+it.grams || 1)),
    food: Engine.foodById(it.foodId),
  }));
  if(!items.length){ toast('Pilih minimal satu makanan'); return; }

  /* Mode menyusun menu: semua bahan masuk ke draf, bukan ke catatan hari. */
  if(foodPick.menuMode){
    if(!menuDraft) menuDraft = { id:null, name:'', slot:'Sarapan', items:[] };
    items.forEach(it => menuDraft.items.push({ foodId: it.foodId, grams: it.grams }));
    renderMenuSheet();
    /* Tanpa toast: baris bahannya langsung terlihat di sheet. */
    return;
  }

  const time = ($('#mealTime') && $('#mealTime').value) || nowTime();
  const slot = ($('#mealSlot') && $('#mealSlot').value) || 'Camilan';
  let totK = 0;
  Store.updateDay(mealDate, d => {
    const stamp = Date.now();
    items.forEach((it, i) => {
      const n = Engine.foodNutrition(it.food, it.grams);
      totK += n.kcal;
      d.meals.push({
        id: 'm' + stamp + Math.random().toString(36).slice(2,6) + i,
        foodId: it.foodId, name: it.food.n, grams: it.grams, time, slot,
        kcal: n.kcal, protein: n.protein, carb: n.carb, fat: n.fat, fiber: n.fiber,
      });
    });
  });
  closeSheet();
  render();
  toast(items.length > 1
    ? `${items.length} makanan ditambahkan · ${num(totK)} kkal`
    : `${items[0].food.n} ditambahkan · ${num(totK)} kkal`);
}

function saveActivity(){
  const a = window.ACTIVITIES.find(x => x.id === $('#actId').value);
  const min = Math.max(1, +$('#actMin').value || 1);
  const p = P();
  const kcal = Engine.burnKcal(a.met, p.weight, min);
  Store.updateDay(mealDate, d => {
    d.activities.push({ id:'a' + Date.now() + Math.random().toString(36).slice(2,6), name:a.n, minutes:min, kcal });
  });
  closeSheet(); render(); toast(a.n + ' · −' + num(kcal) + ' kkal');
}

function saveWeight(){
  const v = parseNumInput($('#weightInput') ? $('#weightInput').value : '');
  if(!v || v < 25 || v > 250){ toast('Berat tidak valid'); return; }
  Store.updateDay(Store.todayKey(), d => { d.weight = v; });
  Store.setProfile({ weight: v });
  closeSheet(); render(); toast('Berat tersimpan: ' + num(v,1) + ' kg');
}

/* ---------- Hapus entri ---------- */

function onDeleteClick(e){
  const dm = e.target.closest('[data-del-meal]');
  if(dm){
    Store.updateDay(mealDate, d => { d.meals = d.meals.filter(m => m.id !== dm.dataset.delMeal); });
    render(); toast('Makanan dihapus'); return;
  }
  const da = e.target.closest('[data-del-act]');
  if(da){
    Store.updateDay(mealDate, d => { d.activities = d.activities.filter(a => a.id !== da.dataset.delAct); });
    render(); toast('Aktivitas dihapus'); return;
  }
}

/* ---------- Edit profil ---------- */

/* Ubah foto pilihan menjadi JPEG kotak 512x512 agar ringan disimpan di profil. */
function resizeProfilePhoto(file){
  return new Promise((resolve, reject) => {
    if(!file || !/^image\//.test(file.type || '')){ reject(new Error('Pilih file gambar.')); return; }
    if(file.size > 12 * 1024 * 1024){ reject(new Error('Ukuran foto terlalu besar (maks 12 MB).')); return; }
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('Gagal membaca foto.'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Foto tidak bisa dibaca.'));
      img.onload = () => {
        try {
          const size = 512;
          const cv = document.createElement('canvas');
          cv.width = size; cv.height = size;
          const ctx = cv.getContext('2d');
          const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          const s = Math.min(w, h);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, size, size);
          resolve(cv.toDataURL('image/jpeg', 0.82));
        } catch(_) { reject(new Error('Foto gagal diproses.')); }
      };
      img.src = String(fr.result || '');
    };
    fr.readAsDataURL(file);
  });
}

function openEditProfile(){
  const prof = Store.getProfile();
  let photo = profilePhoto(prof);
  let sex = prof.sex;
  const fallbackAva = () => Ic(sex === 'male' ? 'pria' : sex === 'female' ? 'wanita' : 'profil', 34);
  openSheet('Ubah profil', 'Perubahan memengaruhi BMR, target kalori, dan proyeksi.', `
    <div class="prof-edit-top">
      <div class="avatar profile-ava prof-edit-ava" id="epAva">${photo
        ? `<img src="${esc(photo)}" alt="Foto profil">`
        : fallbackAva()}</div>
      <div class="prof-edit-side">
        <div class="prof-edit-btns">
          <button type="button" class="btn sm soft" id="epPick">${Ic('ubah',15)} ${photo ? 'Ganti foto' : 'Pilih foto'}</button>
          <button type="button" class="btn sm ghost" id="epDel" ${photo ? '' : 'hidden'}>Hapus</button>
        </div>
        <div class="field-hint">Foto dipotong kotak dan disimpan bersama profilmu (ikut backup &amp; sinkron akun).</div>
        <input type="file" id="epPhoto" accept="image/*" hidden>
      </div>
    </div>
    <div class="field">
      <label class="field-label">Nama</label>
      <input class="input" id="epName" value="${esc(prof.name)}">
    </div>
    <div class="field">
      <label class="field-label">Jenis kelamin</label>
      <div class="seg" id="epSex">
        <button type="button" data-sex="female" class="${prof.sex==='female'?'on':''}">Perempuan</button>
        <button type="button" data-sex="male" class="${prof.sex==='male'?'on':''}">Laki-laki</button>
      </div>
      <div class="field-hint">Tab Siklus hanya tampil untuk profil perempuan. Catatan siklus yang sudah ada tidak dihapus.</div>
    </div>
    <div class="field">
      <label class="field-label">Umur</label>
      <input class="input" id="epAge" type="number" inputmode="numeric" value="${prof.age}">
    </div>
    <div class="field">
      <label class="field-label">Tinggi (cm)</label>
      <input class="input" id="epHeight" type="number" inputmode="decimal" value="${prof.height}">
    </div>
    <div class="field">
      <label class="field-label">Target berat (kg)</label>
      <input class="input" id="epTarget" type="number" inputmode="decimal" step="0.1" value="${prof.targetWeight}">
    </div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-save-profile="1">Simpan</button>
    </div>
  `);

  const avaEl = $('#epAva'), delBtn = $('#epDel'), pickBtn = $('#epPick'), photoInput = $('#epPhoto');
  const paintPhoto = () => {
    avaEl.innerHTML = photo ? `<img src="${esc(photo)}" alt="Foto profil">` : fallbackAva();
    delBtn.hidden = !photo;
    pickBtn.innerHTML = `${Ic('ubah',15)} ${photo ? 'Ganti foto' : 'Pilih foto'}`;
  };
  pickBtn.addEventListener('click', () => photoInput.click());
  delBtn.addEventListener('click', () => { photo = ''; paintPhoto(); });
  photoInput.addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if(!f) return;
    try {
      toast('Memproses foto…');
      photo = await resizeProfilePhoto(f);
      paintPhoto();
      toast('Foto siap disimpan');
    } catch(err) {
      toast((err && err.message) || 'Gagal memuat foto');
    }
  });

  $$('#epSex button').forEach(b => b.addEventListener('click', () => {
    sex = b.dataset.sex;
    $$('#epSex button').forEach(x => x.classList.toggle('on', x === b));
    if(!photo) paintPhoto();
  }));

  $('#sheetBody').querySelector('[data-save-profile]').addEventListener('click', () => {
    const name = $('#epName').value.trim();
    const age = +$('#epAge').value;
    const height = +$('#epHeight').value;
    const target = +$('#epTarget').value;
    if(!name){ toast('Nama wajib diisi'); return; }
    if(!age || age < 12 || age > 90){ toast('Umur tidak valid'); return; }
    if(!height || height < 130 || height > 220){ toast('Tinggi tidak valid'); return; }
    if(!target || target < 25 || target > 250){ toast('Target tidak valid'); return; }
    Store.setProfile({ name, sex, age, height, targetWeight: target, photo });
    closeSheet(); render(); toast('Profil diperbarui');
  });
}

/* ---------- Export / Import ---------- */

function doExport(){
  const data = Store.exportJSON();
  const blob = new Blob([data], { type:'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'syla-' + Store.todayKey() + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  Store.markBackup();
  render();
  toast('Cadangan diekspor');
}

function onImportFile(e){
  const file = e.target.files && e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      Store.importJSON(String(reader.result));
      closeSheet();
      render();
      toast('Data dipulihkan');
    } catch(err){
      toast('Gagal impor: ' + err.message);
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

/* ======================================================================
   SINKRONISASI KE SERVER
   Dijalankan diam-diam setelah perubahan penting, dan bisa dipaksa lewat
   tombol "Sinkronkan sekarang". Konflik diselesaikan dengan aturan
   "yang terbaru menang" berdasarkan cap waktu.
   ====================================================================== */

let syncTimer = null;
let syncing = false;
let syncFail = 0;

function canSync(){
  return !!(window.Cloud && Cloud.loggedIn() && Cloud.online() && !Store.isGuest());
}

function scheduleSync(delay){
  if(!canSync()) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => doSync(false), delay == null ? 2500 : delay);
}

async function doSync(manual){
  if(!canSync()){
    if(manual) toast('Perlu masuk akun & koneksi internet.');
    return;
  }
  if(syncing){
    if(manual) toast('Sedang menyinkronkan…');
    return;
  }

  syncing = true;
  if(manual) toast('Menyinkronkan…');

  try {
    const data = Store.exportJSON();
    const res = await Cloud.push(data, Date.now());

    if(res && res.conflict && res.data){
      /* Server lebih baru: pakai versi server, kecuali pengguna minta kirim. */
      if(manual){
        const pakaiServer = confirm(
          'Data di server lebih baru dari perangkat ini.\n\n' +
          'OK = pakai data server (data di HP diganti)\n' +
          'Batal = kirim data HP ke server'
        );
        if(pakaiServer){
          Store.importJSON(res.data);
          Cloud.setSyncedAt(res.updated_at);
          render();
          toast('Data server dipakai.');
        } else {
          const again = await Cloud.push(Store.exportJSON(), Date.now() + 1);
          if(again && !again.conflict) Cloud.setSyncedAt(again.updated_at);
          toast('Data HP dikirim ke server.');
        }
      } else {
        Store.importJSON(res.data);
        Cloud.setSyncedAt(res.updated_at);
        render();
      }
    } else if(res){
      Cloud.setSyncedAt(res.updated_at);
      syncFail = 0;
      if(manual) toast('Sinkron selesai.');
    }
  } catch(e){
    syncFail++;
    if(manual) toast(e.message || 'Gagal menyinkronkan.');
  } finally {
    syncing = false;
  }
}

/* ======================================================================
   INIT
   ====================================================================== */

function init(){
  Store.load();
  applyTheme();

  /* Tema "Ikut sistem": ganti seketika saat HP berpindah mode gelap/terang. */
  if(window.matchMedia){
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMq = () => {
      try { if(Store.getTheme() === 'auto') applyTheme(); } catch(_){}
    };
    if(mq.addEventListener) mq.addEventListener('change', onMq);
    else if(mq.addListener) mq.addListener(onMq);
  }

  $('#tabbar').addEventListener('click', onTabClick);
  $('#view').addEventListener('click', onViewClick);
  $('#view').addEventListener('click', onDeleteClick);
  $('#onboard').addEventListener('click', onViewClick);
  $('#onboard').addEventListener('input', onObInput);
  $('#onboard').addEventListener('input', onObBmiInput);
  $('#onboard').addEventListener('change', onObBmiInput);
  $('#onboard').addEventListener('touchstart', onObTouchStart, { passive:true });
  $('#onboard').addEventListener('touchend', onObTouchEnd, { passive:true });
  $('#onboard').addEventListener('touchcancel', () => { obTouch = null; }, { passive:true });
  $('#onboard').addEventListener('keydown', e => {
    if(e.key !== 'ArrowLeft') return;
    if(/^(INPUT|SELECT|TEXTAREA)$/.test((e.target.tagName || ''))) return;
    obBack();
  });
  $('#sheet').addEventListener('click', onSheetClick);
  $('#report').addEventListener('click', onViewClick);
  $('#btnBackup').addEventListener('click', doExport);

  /* Kunci aplikasi (PIN) */
  const lockFormEl = $('#lockForm');
  if(lockFormEl) lockFormEl.addEventListener('submit', onLockSubmit);
  const lockPinEl = $('#lockPin');
  if(lockPinEl) lockPinEl.addEventListener('input', () => {
    lockPinEl.value = lockPinEl.value.replace(/\D/g, '').slice(0, 6);
    lockPinEl.classList.remove('bad');
    const er = $('#lockErr'); if(er) er.textContent = '';
  });
  const lockForgotEl = $('#lockForgot');
  if(lockForgotEl) lockForgotEl.addEventListener('click', openForgotPinSheet);
  const btnLockEl = $('#btnLock');
  if(btnLockEl) btnLockEl.addEventListener('click', lockNow);

  /* Gerbang awal + modul komunitas */
  if(window.Gate) Gate.init();

  /* Preunduh Al-Qur'an di latar belakang (pelan-pelan, satu surat tiap
     beberapa saat) supaya saat dibuka sudah siap & bisa dibaca offline. */
  setTimeout(() => quranPreload(), 9000);

  /* Al-Qur'an: overlay penuh, di luar #view */
  const qrEl = $('#quran');
  if(qrEl){
    qrEl.addEventListener('click', onQuranClick);
    qrEl.addEventListener('input', onQuranInput);
    const qrBody = $('#qrBody');
    if(qrBody) qrBody.addEventListener('scroll', onQuranScroll, { passive:true });
  }
  /* Esc menutup pembaca (nyaman di laptop) */
  document.addEventListener('keydown', e => {
    if(e.key !== 'Escape') return;
    const el = $('#quran');
    if(el && !el.hidden) quranClose();
  });

  /* Kartu yang bisa diketuk (mis. cuaca) juga bisa dibuka dengan keyboard. */
  $('#view').addEventListener('keydown', e => {
    if(e.key !== 'Enter' && e.key !== ' ') return;
    const el = e.target.closest('[data-act][role="button"]');
    if(!el) return;
    e.preventDefault();
    handleAction(el.dataset.act, el);
  });

  document.addEventListener('change', e => {
    if(e.target && e.target.id === 'importFile') onImportFile(e);
    if(e.target && e.target.id === 'fastCustomH'){
      const v = Math.max(1, Math.min(48, +e.target.value || 16));
      Store.setSetting('fastTargetH', v);
      e.target.value = v;
    }
    /* Jam pengingat siklus: disimpan begitu dipilih, lalu dijadwalkan ulang. */
    if(e.target && e.target.id === 'cycTime'){
      const v = /^\d{2}:\d{2}$/.test(e.target.value) ? e.target.value : '07:00';
      Store.setSetting('cycleTime', v);
      render();
      toast('Jam pengingat siklus: ' + v);
    }
  });

  window.addEventListener('resize', () => {
    if(currentTab === 'diet') render();
  });

  /* iOS membekukan tab di background. Saat kembali, render ulang supaya
     hitung mundur & data sesi langsung sinkron. Bila kunci PIN aktif,
     layar kunci dipasang saat pindah aplikasi dan dilepas otomatis hanya
     jika kembali sebelum batas waktu. */
  document.addEventListener('visibilitychange', () => {
    if(document.visibilityState === 'hidden'){
      lockOnHidden();
      return;
    }
    if(lockOnVisible()) return;
    if(Store.hasProfile()){
      render();
      if(canSync()) doSync(false);
    }
  });

  /* Kembali online: kirim perubahan yang tertunda. */
  window.addEventListener('online', () => {
    if(canSync()) doSync(false);
  });

  const s = Store.getSettings();

  /* Splash pembuka (index.html + css): "SYLA" muncul dulu, lalu
     "Smart Your Life Assistant". Tampilan asli (aplikasi/gerbang/onboarding)
     baru ditampilkan setelah animasinya selesai supaya tidak terpotong.
     Hormati preferensi "kurangi gerakan". */
  /* Splash pembuka singkat (~0,7 dtk) supaya aplikasi terasa langsung
     terbuka, tetap menghormati preferensi "kurangi gerakan". */
  const bootStart = performance.now();
  const bootMin = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ? 120 : 700;
  bootReveal(() => {
  /* Urutan keputusan:
     1. Ada token akun  → mode lokal, coba ambil data dari server
     2. Ada profil lokal → langsung masuk (pengguna lama)
     3. Belum ada apa-apa → tampilkan gerbang sambutan */
  const hasToken = !!(window.Cloud && Cloud.loggedIn());

  if(Store.hasProfile() && !hasToken){
    const saved = s.lastTab;
    currentTab = (saved === 'puasa' || saved === 'progress') ? 'diet' : (saved || 'hari');
    const qTab = new URLSearchParams(location.search).get('tab');
    if(qTab && TITLES[qTab]) currentTab = qTab;
    $('#onboard').hidden = true;
    $('#boot').hidden = true;
    $('#app').hidden = false;
    render();
    maybeLockOnStart();
    return;
  }

  /* Mode jelajah memakai sessionStorage: bila tab ini masih punya data tamu,
     lanjutkan sesi tanpa mengulang gerbang dari awal. */
  if(!hasToken && !Store.hasProfile()){
    let guestRaw = null;
    try { guestRaw = sessionStorage.getItem('syla.v1'); } catch(_){}
    if(guestRaw){
      Store.setMode('guest');
      Store.load();
      if(Store.hasProfile()){
        const saved = Store.getSettings().lastTab;
        currentTab = (saved === 'puasa' || saved === 'progress') ? 'diet' : (saved || 'hari');
        const qTab = new URLSearchParams(location.search).get('tab');
        if(qTab && TITLES[qTab]) currentTab = qTab;
        $('#onboard').hidden = true;
        $('#boot').hidden = true;
        $('#app').hidden = false;
        render();
        maybeLockOnStart();
        return;
      }
      Store.setMode('local');
    }
  }

  if(hasToken){
    Store.setMode('local');
    Store.load();
    if(Store.hasProfile()){
      const saved = s.lastTab;
      currentTab = (saved === 'puasa' || saved === 'progress') ? 'diet' : (saved || 'hari');
      const qTab = new URLSearchParams(location.search).get('tab');
      if(qTab && TITLES[qTab]) currentTab = qTab;
      $('#onboard').hidden = true;
      $('#boot').hidden = true;
      $('#app').hidden = false;
      render();
      maybeLockOnStart();
      /* tarik data terbaru dari server di latar belakang */
      Cloud.me().then(m => {
        /* Segarkan kartu akun bila nama/email/role berubah di server. */
        if(m && m.user) render();
        if(m && m.has_state && m.updated_at > Cloud.syncedAt()){
          Cloud.pull().then(st => {
            if(st && st.data){
              Store.importJSON(st.data);
              Cloud.setSyncedAt(st.updated_at);
              render();
            }
          }).catch(() => {});
        }
      }).catch(() => {});
      return;
    }
    /* Akun sudah masuk tetapi data awal belum lengkap (mis. aplikasi ditutup
       di tengah pengisian): lanjutkan onboarding, jangan minta login ulang. */
    $('#boot').hidden = true;
    $('#app').hidden = true;
    $('#gate').hidden = true;
    startOnboarding({ fromGate: true });
    return;
  }

  /* Belum punya profil: tampilkan gerbang */
  $('#boot').hidden = true;
  $('#app').hidden = true;
  $('#onboard').hidden = true;
  Gate.show();
  }, Math.max(0, bootMin - (performance.now() - bootStart)));
}

function bootReveal(fn, wait){
  if(wait <= 0){ fn(); return; }
  setTimeout(fn, wait);
}

if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

/* ======================================================================
   Jembatan untuk modul lain (gate, community, admin)
   ====================================================================== */
window.App = {
  start: function(){
    Store.load();
    applySexTheme();
    currentTab = Store.getSettings().lastTab || 'hari';
    const qTab = new URLSearchParams(location.search).get('tab');
    if(qTab && TITLES[qTab]) currentTab = qTab;
    $('#onboard').hidden = true;
    $('#boot').hidden = true;
    $('#app').hidden = false;
    render(true);
    maybeLockOnStart();
  },
  render: function(){ render(); },
  toast: function(m){ toast(m); },
  sheet: function(title, desc, body, after){
    openSheet(title, desc, body);
    if(typeof after === 'function') after();
  },
  closeSheet: function(){ closeSheet(); },
  isGuest: function(){ return Store.isGuest(); },
  setTab: function(t){ if(TITLES[t]){ currentTab = t; render(true); } },
  refreshProfile: function(){ render(); },
  applySexTheme: function(sex){ applySexTheme(sex); },
  startOnboarding: function(opts){
    $('#boot').hidden = true;
    $('#app').hidden = true;
    startOnboarding(opts);
  },
  sync: function(manual){ return doSync(!!manual); },
  esc: esc,
  num: num,
};

})();
