/* ==========================================================================
   cloud.js — jembatan ke server (api/index.php)
   Aplikasi tetap jalan penuh tanpa internet. Bagian ini hanya dipakai bila
   ada server; semua kegagalan jaringan diperlakukan sebagai "offline".
   ========================================================================== */

const Cloud = (function(){

  const API = 'api/index.php';
  const LS_TOKEN = 'syla.token';
  const LS_USER  = 'syla.user';
  const LS_TS    = 'syla.syncedAt';

  let info = null;          /* cache /api?config */
  let infoAt = 0;
  let busy = false;

  /* ---------- Util ---------- */

  function token(){
    try { return localStorage.getItem(LS_TOKEN) || ''; } catch(_) { return ''; }
  }
  function setToken(t){
    try {
      if(t) localStorage.setItem(LS_TOKEN, t);
      else localStorage.removeItem(LS_TOKEN);
    } catch(_){}
  }
  function user(){
    try {
      const raw = localStorage.getItem(LS_USER);
      return raw ? JSON.parse(raw) : null;
    } catch(_) { return null; }
  }
  function setUser(u){
    try {
      if(u) localStorage.setItem(LS_USER, JSON.stringify(u));
      else localStorage.removeItem(LS_USER);
    } catch(_){}
  }
  function syncedAt(){
    const v = parseInt(localStorage.getItem(LS_TS) || '0', 10);
    return isNaN(v) ? 0 : v;
  }
  function setSyncedAt(ts){
    try { localStorage.setItem(LS_TS, String(ts || Date.now())); } catch(_){}
  }

  function online(){ return navigator.onLine !== false; }

  function headers(){
    const h = { 'Accept': 'application/json' };
    const t = token();
    if(t) h['Authorization'] = 'Bearer ' + t;
    return h;
  }

  /* Panggil API. Melempar Error dengan pesan siap tampil. */
  async function call(action, payload, opts){
    const o = opts || {};
    if(!online()) throw new Error('Kamu sedang offline.');

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), o.timeout || 15000);

    let res;
    try {
      res = await fetch(API + '?a=' + encodeURIComponent(action), {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, headers()),
        body: JSON.stringify(payload || {}),
        signal: ctrl.signal,
        credentials: 'same-origin',
        cache: 'no-store',
      });
    } catch(e){
      clearTimeout(timer);
      throw new Error(e && e.name === 'AbortError' ? 'Server terlalu lama menjawab.' : 'Tidak bisa menghubungi server.');
    }
    clearTimeout(timer);

    let data = null;
    try { data = await res.json(); } catch(_) { data = null; }

    if(!res.ok || !data || data.ok === false){
      const msg = (data && data.error) || ('Server menolak (' + res.status + ').');
      const err = new Error(msg);
      err.status = res.status;
      err.field = (data && data.field) || '';
      throw err;
    }
    return data;
  }

  /* ---------- Info publik ---------- */

  async function getInfo(force){
    if(!force && info && (Date.now() - infoAt) < 600000) return info;
    try {
      const d = await call('config', {}, { timeout: 8000 });
      info = d; infoAt = Date.now();
      return d;
    } catch(_){
      return info || { ok:false, registration_open:false, google_client_id:'', instagram:'strawberrymatang' };
    }
  }

  /* ---------- Akun ---------- */

  async function login(email, password){
    const d = await call('login', { email, password });
    setToken(d.token); setUser(d.user);
    return d;
  }

  async function register(name, email, password){
    const d = await call('register', { name, email, password });
    setToken(d.token); setUser(d.user);
    return d;
  }

  /* Daftar / masuk dengan Google: `credential` adalah ID token dari
     Google Identity Services; server yang memeriksa keasliannya. */
  async function googleAuth(credential){
    const d = await call('google', { credential });
    setToken(d.token); setUser(d.user);
    return d;
  }

  async function adminLogin(loginName, password){
    const d = await call('admin_login', { login: loginName, password });
    setToken(d.token); setUser(d.user);
    return d;
  }

  async function logout(){
    try { await call('logout', {}, { timeout: 6000 }); } catch(_){}
    setToken(''); setUser('');
  }

  function loggedIn(){ return !!token(); }

  async function me(){
    if(!token()) return null;
    try {
      const d = await call('me', {}, { timeout: 8000 });
      if(d && d.user) setUser(d.user);
      return d;
    }
    catch(e){
      if(e.status === 401){ setToken(''); setUser(''); }
      return null;
    }
  }

  /* ---------- Sinkronisasi data ---------- */

  /* Kirim data lokal ke server. Mengembalikan:
     { ok, conflict, updated_at, data? } */
  async function push(data, ts){
    return call('sync', { data, ts: ts || Date.now() }, { timeout: 25000 });
  }

  async function pull(){
    return call('state', {}, { timeout: 25000 });
  }

  /* ---------- Kritik & saran ---------- */

  async function sendFeedback(payload){
    return call('feedback', payload, { timeout: 15000 });
  }

  async function myFeedback(){
    return call('my_feedback', {}, { timeout: 12000 });
  }

  /* ---------- Admin ---------- */

  async function adminFeedback(status){
    return call('admin_feedback', { status: status || '' }, { timeout: 20000 });
  }
  async function adminReply(id, reply, status){
    return call('admin_reply', { id, reply, status: status || 'dibalas' });
  }
  async function adminStats(){
    return call('admin_stats', {}, { timeout: 15000 });
  }
  async function adminUsers(q){
    return call('admin_users', { q: q || '' }, { timeout: 20000 });
  }
  async function adminDeleteUser(id){
    return call('admin_delete_user', { id }, { timeout: 15000 });
  }
  async function adminUserLogout(id){
    return call('admin_user_logout', { id }, { timeout: 15000 });
  }

  /* ---------- Penanda sibuk (untuk tombol) ---------- */
  function setBusy(v){ busy = !!v; }
  function isBusy(){ return busy; }

  return {
    API, call, getInfo, login, register, googleAuth, adminLogin, logout, loggedIn, me,
    token, user, setUser, syncedAt, setSyncedAt, online,
    push, pull, sendFeedback, myFeedback,
    adminFeedback, adminReply, adminStats, adminUsers, adminDeleteUser, adminUserLogout,
    setBusy, isBusy,
  };
})();

window.Cloud = Cloud;
