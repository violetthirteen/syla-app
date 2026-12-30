/* ==========================================================================
   gate.js — layar sambutan, mode "lihat dulu", dan akun
   Dipakai sebelum pengguna punya profil. Setelah masuk aplikasi, bagian
   akun tetap bisa dibuka dari Pengaturan.
   ========================================================================== */

const Gate = (function(){

  let step = 'home';       /* home | login | register | admin-login */
  let draft = { name:'', email:'' };
  let errMsg = '';
  let errField = '';
  let touch = null;
  let info = null;         /* hasil /api?config */
  let busy = false;
  let googleLoading = false;

  const $g = () => document.getElementById('gate');

  /* ---------- Util kecil ---------- */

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

  /* ---------- Render ---------- */

  function render(){
    const el = $g();
    if(!el) return;
    el.hidden = false;
    document.getElementById('app').hidden = true;
    document.getElementById('onboard').hidden = true;
    document.getElementById('boot').hidden = true;

    /* Gerbang (sambutan, masuk, daftar) selalu memakai tema netral. */
    if(window.App && App.applySexTheme){
      App.applySexTheme('');
    }

    let inner = '';
    if(step === 'home')         inner = viewHome();
    else if(step === 'login')   inner = viewLogin();
    else if(step === 'register')inner = viewRegister();
    else if(step === 'admin-login') inner = viewAdminLogin();

    el.innerHTML = '<div class="gate-inner">' + inner + '</div>';
    window.scrollTo(0, 0);
    el.scrollTop = 0;

    if(step === 'register' || step === 'login') mountGoogleButton();

    /* Fokus ke isian yang bermasalah (bila ada), lalu ke isian pertama. */
    let first = errField ? document.getElementById(errField) : null;
    if(!first) first = el.querySelector('input:not([type=hidden])');
    if(first && step !== 'home') {
      /* jangan auto-fokus di iOS: memunculkan keyboard & menggeser layar */
      if(!/iPhone|iPad|iPod/.test(navigator.userAgent)) {
        try { first.focus({ preventScroll: true }); } catch(_){ first.focus(); }
      }
    }
    errField = '';
  }

  function mark(){
    /* Logo SYLA netral: wajah emoticon hybrid (senyum ramah) di bingkai bulat. */
    return `<div class="gate-mark">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="24" fill="#ffffff"/>
        <circle cx="24" cy="28.5" r="2.6" fill="#1b2a5e"/>
        <circle cx="40" cy="28.5" r="2.6" fill="#1b2a5e"/>
        <circle cx="23.2" cy="27.6" r=".8" fill="#ffffff" opacity=".9"/>
        <circle cx="39.2" cy="27.6" r=".8" fill="#ffffff" opacity=".9"/>
        <path d="M23 38q9 8 18 0" fill="none" stroke="#1b2a5e" stroke-width="2.8" stroke-linecap="round"/>
        <ellipse cx="18.5" cy="35" rx="4" ry="2.2" fill="#f39bb5" opacity=".6"/>
        <ellipse cx="45.5" cy="35" rx="4" ry="2.2" fill="#f39bb5" opacity=".6"/>
      </svg>
    </div>`;
  }

  function viewHome(){
    return `
      <div class="gate-hero">
        ${mark()}
        <div class="gate-h1"><em>SYLA</em></div>
        <p class="gate-lead">
          Asisten pribadi untuk <b>diet, jadwal, kebiasaan harian, dan pengelolaan uang</b>.
          Semua data tersimpan di HP-mu sendiri.
        </p>
      </div>

      <div class="gate-points">
        ${[
          ['Tanpa iklan, tanpa jualan data', 'M9 12.5l2 2 4-4.5'],
          ['Bisa dipakai offline sepenuhnya', 'M9 12.5l2 2 4-4.5'],
          ['Data tetap di perangkatmu', 'M9 12.5l2 2 4-4.5'],
          ['Catat pengeluaran, anggaran & target tabungan di Monetra', 'M9 12.5l2 2 4-4.5'],
        ].map(([t, d]) => `
          <div class="gate-point">
            <span class="dot"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></span>
            <span>${t}</span>
          </div>`).join('')}
      </div>

      <div class="gate-actions">
        <button class="btn wide" data-gate="login">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/></svg>
          Masuk ke akun
        </button>
        <button class="btn wide ghost" data-gate="quick">
          Lihat dulu tanpa akun
        </button>
      </div>

      <div class="gate-sep">atau</div>

      <div style="text-align:center">
        <button class="btn wide soft" data-gate="register">Buat akun baru</button>
      </div>
    `;
  }

  function viewLogin(){
    const gid = googleClientId();
    return `
      <h1 class="ob-title" style="margin-top:0">Masuk ke akun</h1>
      <p class="ob-desc">Data akunmu akan diambil dari server dan digabung ke perangkat ini. Masuk dengan Google atau email.</p>

      ${errMsg ? `<div class="gate-err">${esc(errMsg)}</div>` : ''}

      <div class="gate-card">
        ${gid
          ? `<div id="gGoogleWrap" class="gate-google"></div>`
          : `<button type="button" class="btn wide ghost gate-google-btn" data-gate="google">
               ${GOOGLE_ICON}
               <span>Masuk dengan Google</span>
             </button>`}

        <div class="gate-or"><span>atau masuk dengan email</span></div>

        <div class="field">
          <label class="field-label" for="gEmail">Email</label>
          <input class="input" id="gEmail" type="email" inputmode="email" autocomplete="username" placeholder="nama@email.com" value="${esc(draft.email || '')}">
        </div>
        <div class="field" style="margin-bottom:0">
          <label class="field-label" for="gPass">Password</label>
          <input class="input" id="gPass" type="password" autocomplete="current-password" placeholder="••••••••">
        </div>
      </div>

      <div class="gate-actions">
        <button class="btn wide" data-gate="do-login" ${busy ? 'disabled' : ''}>${busy ? 'Menghubungkan…' : 'Masuk'}</button>
        <button class="btn wide ghost" data-gate="home">Kembali</button>
      </div>

      <p class="gate-note">
        Belum punya akun? <button type="button" class="gate-link" data-gate="register">Buat akun baru</button>
      </p>
    `;
  }

  const GOOGLE_ICON = `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
  </svg>`;

  function googleClientId(){
    return (info && info.google_client_id) ? String(info.google_client_id).trim() : '';
  }

  function viewRegister(){
    const gid = googleClientId();
    return `
      <h1 class="ob-title" style="margin-top:0">Buat akun baru</h1>
      <p class="ob-desc">Akun menyimpan data SYLA-mu di server, jadi tidak hilang saat ganti HP. Daftar dengan Google atau email.</p>

      ${errMsg ? `<div class="gate-err">${esc(errMsg)}</div>` : ''}

      <div class="gate-card">
        ${gid
          ? `<div id="gGoogleWrap" class="gate-google"></div>`
          : `<button type="button" class="btn wide ghost gate-google-btn" data-gate="google">
               ${GOOGLE_ICON}
               <span>Daftar dengan Google</span>
             </button>`}

        <div class="gate-or"><span>atau daftar dengan email</span></div>

        <div class="field">
          <label class="field-label" for="gRName">Nama</label>
          <input class="input" id="gRName" placeholder="Nama kamu" value="${esc(draft.name)}" autocomplete="name">
        </div>
        <div class="field">
          <label class="field-label" for="gREmail">Email</label>
          <input class="input" id="gREmail" type="email" inputmode="email" autocomplete="email" placeholder="nama@email.com" value="${esc(draft.email || '')}">
        </div>
        <div class="field" style="margin-bottom:0">
          <label class="field-label" for="gRPass">Password</label>
          <input class="input" id="gRPass" type="password" autocomplete="new-password" placeholder="Minimal 8 karakter">
        </div>
      </div>

      <div class="gate-actions">
        <button class="btn wide" data-gate="do-register" ${busy ? 'disabled' : ''}>${busy ? 'Membuat…' : 'Buat akun dengan email'}</button>
        <button class="btn wide ghost" data-gate="home">Kembali</button>
      </div>

      <p class="gate-note">
        Sudah punya akun? <button type="button" class="gate-link" data-gate="login">Masuk di sini</button>
      </p>
    `;
  }

  /* Muat Google Identity Services sekali, lalu tampilkan tombol resmi Google
     di #gGoogleWrap. Bila google_client_id belum diisi, tombol cadangan
     (data-gate="google") yang dipakai. */
  function mountGoogleButton(){
    const wrap = document.getElementById('gGoogleWrap');
    if(!wrap) return;
    const gid = googleClientId();
    if(!gid) return;

    const isLogin = step === 'login';
    const mount = () => {
      try {
        if(!(window.google && google.accounts && google.accounts.id)) return;
        const w = Math.max(220, Math.min(360, Math.round(wrap.clientWidth || 320)));
        google.accounts.id.initialize({
          client_id: gid,
          callback: onGoogleCredential,
          ux_mode: 'popup',
          context: isLogin ? 'signin' : 'signup',
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        wrap.innerHTML = '';
        google.accounts.id.renderButton(wrap, {
          type: 'standard', theme: 'outline', size: 'large',
          shape: 'pill', text: isLogin ? 'signin_with' : 'signup_with', logo_alignment: 'left', width: w,
        });
      } catch(_){}
    };

    if(window.google && google.accounts && google.accounts.id){ mount(); return; }
    if(googleLoading) return;
    googleLoading = true;
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true; s.defer = true;
    s.onload = () => { googleLoading = false; mount(); };
    s.onerror = () => {
      googleLoading = false;
      const w = document.getElementById('gGoogleWrap');
      if(w) w.innerHTML = '<div class="gate-google-fail">Tombol Google tidak bisa dimuat. Periksa koneksi internet lalu muat ulang, atau masuk dengan email.</div>';
    };
    document.head.appendChild(s);
  }

  function onGoogleCredential(resp){
    const cred = resp && resp.credential;
    if(!cred){ errMsg = 'Google tidak mengirim data akun. Coba lagi.'; render(); return; }
    doGoogle(cred);
  }

  function viewAdminLogin(){
    return `
      <h1 class="ob-title" style="margin-top:0">Masuk admin</h1>
      <p class="ob-desc">Untuk memeriksa kritik dan saran yang masuk.</p>

      ${errMsg ? `<div class="gate-err">${esc(errMsg)}</div>` : ''}

      <div class="gate-card">
        <div class="field">
          <label class="field-label" for="gAName">Nama pengguna</label>
          <input class="input" id="gAName" autocomplete="username" placeholder="admin" value="admin">
        </div>
        <div class="field" style="margin-bottom:0">
          <label class="field-label" for="gAPass">Password</label>
          <input class="input" id="gAPass" type="password" autocomplete="current-password" placeholder="••••••••">
        </div>
      </div>

      <div class="gate-actions">
        <button class="btn wide" data-gate="do-admin" ${busy ? 'disabled' : ''}>${busy ? 'Memeriksa…' : 'Masuk'}</button>
        <button class="btn wide ghost" data-gate="home">Kembali</button>
      </div>
    `;
  }

  /* ---------- Aksi ---------- */

  async function doLogin(){
    const email = (document.getElementById('gEmail') || {}).value || '';
    const pass  = (document.getElementById('gPass') || {}).value || '';
    draft.email = email.trim();
    if(!email || !pass){ errMsg = 'Isi email dan password.'; render(); return; }

    busy = true; errMsg = ''; render();
    try {
      const res = await Cloud.login(email.trim(), pass);
      await afterAuth(res, 'login');
    } catch(e){
      errMsg = e.message || 'Gagal masuk.';
      busy = false;
      render();
    }
  }

  async function doRegister(){
    const name  = (document.getElementById('gRName') || {}).value || '';
    const email = (document.getElementById('gREmail') || {}).value || '';
    const pass  = (document.getElementById('gRPass') || {}).value || '';
    const mail = email.trim();
    draft.email = mail;
    if(!mail || !pass){ errMsg = 'Isi email dan password.'; render(); return; }
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)){ errMsg = 'Email tidak valid.'; render(); return; }
    if(pass.length < 8){ errMsg = 'Password minimal 8 karakter.'; render(); return; }

    busy = true; errMsg = ''; render();
    try {
      const res = await Cloud.register(name.trim(), mail, pass);
      await afterAuth(res, 'register');
    } catch(e){
      errMsg = e.message || 'Gagal membuat akun.';
      busy = false;
      render();
    }
  }

  /* Daftar / masuk memakai akun Google: credential (ID token) dari Google
     Identity Services diperiksa server, lalu akun dibuat bila belum ada. */
  async function doGoogle(credential){
    if(busy) return;
    busy = true; errMsg = ''; render();
    try {
      const res = await Cloud.googleAuth(credential);
      await afterAuth(res, 'google');
    } catch(e){
      errMsg = e.message || 'Gagal masuk dengan Google.';
      busy = false;
      render();
    }
  }

  function startGoogle(){
    errMsg = '';
    if(!Cloud.online()){
      errMsg = 'Kamu sedang offline. Sambungkan internet untuk masuk dengan Google.';
      render(); return;
    }
    if(!googleClientId()){
      errMsg = (step === 'login' ? 'Masuk' : 'Daftar') + ' dengan Google belum diaktifkan di server ini. Gunakan email dulu, ya.';
      render(); return;
    }
    mountGoogleButton();
  }

  async function doAdminLogin(){
    const login = (document.getElementById('gAName') || {}).value || 'admin';
    const pass  = (document.getElementById('gAPass') || {}).value || '';
    if(!pass){ errMsg = 'Isi password admin.'; render(); return; }

    busy = true; errMsg = ''; render();
    try {
      await Cloud.adminLogin(login.trim(), pass);
      busy = false;
      hide();
      if(window.Admin) Admin.open();
      else location.reload();
    } catch(e){
      errMsg = e.message || 'Gagal masuk.';
      busy = false;
      render();
    }
  }

  /* Setelah login/daftar: pilih sumber data yang dipakai. */
  async function afterAuth(res, mode){
    /* Kumpulkan data yang ada di perangkat ini sebelum diganti. */
    let localJson = null;
    let localLabel = '';
    try {
      const guest = Store.isGuest();
      const hadAccount = !!Cloud.token();
      const raw = guest
        ? sessionStorage.getItem('syla.v1')
        : (hadAccount ? null : localStorage.getItem('syla.v1'));
      if(raw){
        const g = JSON.parse(raw);
        if(g && g.profile){
          localJson = raw;
          localLabel = guest ? 'data jelajah (tamu)' : 'data di perangkat ini';
        }
      }
    } catch(_){}

    const bringLocal = !!(localJson && confirm(
      'Ada ' + localLabel + ' yang tersimpan.\n\n' +
      'OK = pakai ' + localLabel + ' untuk akun ini\n' +
      'Batal = pakai data akun dari server'
    ));

    Store.clearMemory();
    Store.setMode('local');
    Store.load();

    let pulled = false;
    if(bringLocal){
      try {
        Store.importJSON(localJson);
        pulled = true;
      } catch(_){}
    } else if(res && res.has_state){
      try {
        const st = await Cloud.pull();
        if(st && st.data){
          Store.importJSON(st.data);
          Cloud.setSyncedAt(st.updated_at || Date.now());
          pulled = true;
        }
      } catch(_){}
    }

    /* Data tamu sudah tidak diperlukan setelah dipindahkan. Kunci PIN milik
       mode jelajah juga dilepas; PIN akun bisa diatur ulang di Atur → Keamanan. */
    try { sessionStorage.removeItem('syla.v1'); sessionStorage.removeItem('syla.lock'); } catch(_){}

    busy = false;
    hide();

    /* Akun tanpa profil lengkap: lanjutkan ke pengisian data awal. */
    if(!Store.hasProfile()){
      if(window.App && App.toast) App.toast('Masuk berhasil. Lengkapi data dulu, ya.');
      document.getElementById('app').hidden = true;
      startOnboardingForAccount();
      return;
    }

    document.getElementById('app').hidden = false;
    if(window.App && App.start) App.start();
    else location.reload();

    if(window.App && App.toast){
      App.toast(pulled ? 'Data dimuat.' : 'Masuk berhasil.');
    }
    if(window.App && App.sync) App.sync(false);
  }

  /* Onboarding milik app.js, dibuka dari gerbang. Dipakai untuk pengguna akun
     maupun tamu supaya alur dan isiannya sama persis (termasuk target berat). */
  function startOnboardingFromGate(opts){
    const onb = document.getElementById('onboard');
    if(!onb) return;
    onb.hidden = false;
    const boot = document.getElementById('boot');
    if(boot) boot.hidden = true;
    if(window.App && App.startOnboarding){
      App.startOnboarding(Object.assign({ fromGate: true }, opts || {}));
      return;
    }
    location.reload();
  }
  function startOnboardingForAccount(){ startOnboardingFromGate({ guest: false }); }

  /* "Lihat dulu tanpa akun": tamu memakai onboarding yang sama dengan akun.
     Bedanya hanya penyimpanan — tamu memakai sessionStorage sehingga datanya
     hilang saat tab ditutup / setelah masuk akun. Bila tab ini masih punya
     sesi jelajah yang aktif, lanjutkan saja sesi itu. */
  function startGuestFlow(){
    errMsg = ''; errField = '';
    let guestRaw = null;
    try { guestRaw = sessionStorage.getItem('syla.v1'); } catch(_){}
    if(guestRaw){
      try {
        const g = JSON.parse(guestRaw);
        if(g && g.profile){
          Store.clearMemory();
          Store.setMode('guest');
          Store.load();
          if(Store.hasProfile()){
            hide();
            if(window.App && App.start) App.start();
            else location.reload();
            return;
          }
          Store.setMode('local');
        }
      } catch(_){}
    }
    hide();
    startOnboardingFromGate({ guest: true });
  }

  function goBack(){
    errMsg = ''; errField = '';
    if(step === 'login' || step === 'register' || step === 'admin-login'){
      step = 'home';
      render();
    }
  }

  function hide(){
    const el = $g();
    if(el){ el.hidden = true; el.innerHTML = ''; }
  }

  /* ---------- Event ---------- */

  function onClick(e){
    const b = e.target.closest('[data-gate]');
    if(!b) return;
    const a = b.dataset.gate;

    if(a === 'home'){ step = 'home'; errMsg = ''; errField = ''; render(); }
    else if(a === 'quick'){ startGuestFlow(); }
    else if(a === 'login'){ step = 'login'; errMsg = ''; errField = ''; render(); }
    else if(a === 'register'){ step = 'register'; errMsg = ''; errField = ''; render(); }
    else if(a === 'google'){ startGoogle(); }
    else if(a === 'do-login'){ doLogin(); }
    else if(a === 'do-register'){ doRegister(); }
    else if(a === 'admin-login'){ step = 'admin-login'; errMsg = ''; errField = ''; render(); }
    else if(a === 'do-admin'){ doAdminLogin(); }
  }

  function onKey(e){
    if(e.key !== 'Enter') return;
    if(step === 'login') doLogin();
    else if(step === 'register') doRegister();
    else if(step === 'admin-login') doAdminLogin();
  }

  /* Geser kiri = kembali ke layar sebelumnya. */
  function onTouchStart(e){
    if(e.touches.length !== 1){ touch = null; return; }
    const t = e.touches[0];
    touch = { x:t.clientX, y:t.clientY };
  }
  function onTouchEnd(e){
    if(!touch || !e.changedTouches.length){ touch = null; return; }
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    touch = null;
    if(Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    if(dx < 0) goBack();
  }

  /* ---------- API publik ---------- */

  function show(force){
    if(window.App && App.applySexTheme) App.applySexTheme('');
    step = 'home';
    errMsg = '';
    errField = '';
    render();
    if(!force && Cloud.online()){
      Cloud.getInfo(true).then(v => { info = v; if(step === 'home' || step === 'register' || step === 'login') render(); });
    }
  }

  /* Sumber data Google untuk pengujian / pemanggilan dari luar. */
  function googleEnabled(){
    return !!googleClientId();
  }

  function init(){
    const el = $g();
    if(!el) return;
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKey);
    el.addEventListener('touchstart', onTouchStart, { passive:true });
    el.addEventListener('touchend', onTouchEnd, { passive:true });
    el.addEventListener('touchcancel', () => { touch = null; }, { passive:true });
    Cloud.getInfo().then(v => { info = v; });
  }

  return { init, show, hide, googleEnabled, isOpen: () => { const e = $g(); return !!(e && !e.hidden); } };
})();

window.Gate = Gate;
