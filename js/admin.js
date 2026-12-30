/* ==========================================================================
   admin.js — panel admin: kritik/saran dan statistik ringkas
   Hanya bisa dibuka oleh akun ber-role admin.
   ========================================================================== */

const Admin = (function(){

  let tab = 'feedback';       /* feedback | users | stats */
  let statusFilter = '';      /* '' = semua */
  let items = [];
  let counts = {};
  let stats = null;
  let users = [];
  let userTotal = 0;
  let userOnline = 0;
  let userQuery = '';
  let busy = false;
  let msg = '';

  function $(s){ return document.querySelector(s); }

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, m => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[m]));
  }
  function num(n){
    if(n == null || isNaN(n)) return '—';
    return Math.round(n).toLocaleString('id-ID');
  }
  function when(s){
    const v = String(s || '');
    if(!v) return '';
    return v.slice(0, 16).replace(' ', ' · ');
  }
  /* Waktu server disimpan UTC ("YYYY-MM-DD HH:MM:SS"); ubah ke lokal. */
  function toDate(s){
    if(!s) return null;
    const t = Date.parse(String(s).replace(' ', 'T') + 'Z');
    return isNaN(t) ? null : new Date(t);
  }
  function fmtDT(s){
    const d = toDate(s);
    if(!d) return '—';
    return d.toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
  }
  function relAgo(s){
    const d = toDate(s);
    if(!d) return '—';
    const m = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
    if(m < 1) return 'baru saja';
    if(m < 60) return m + ' mnt lalu';
    const h = Math.floor(m / 60);
    if(h < 24) return h + ' jam lalu';
    const dd = Math.floor(h / 24);
    if(dd < 7) return dd + ' hari lalu';
    return fmtDT(s);
  }
  function sizeF(b){
    if(!b || b <= 0) return '0 KB';
    if(b < 1048576) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1048576).toFixed(2) + ' MB';
  }

  /* ---------- Kerangka ---------- */

  function open(){
    msg = '';
    tab = 'feedback';
    statusFilter = '';
    const el = document.getElementById('gate');
    if(!el) return;
    el.hidden = false;
    document.getElementById('app').hidden = true;
    render();
    load();
  }

  function close(){
    const el = document.getElementById('gate');
    if(el){ el.hidden = true; el.innerHTML = ''; }
    if(!Store.hasProfile()){
      /* Admin tanpa profil: kembali ke gerbang, bukan ke aplikasi kosong. */
      if(window.Gate) Gate.show(true);
      return;
    }
    document.getElementById('app').hidden = false;
    if(window.App) App.render();
  }

  function render(){
    const el = document.getElementById('gate');
    if(!el) return;

    const tabs = [
      ['feedback', 'Kritik & saran', counts.baru || 0],
      ['users',    'Pengguna',       0],
      ['stats',    'Statistik',      0],
    ].map(([v, t, n]) => `
      <button class="adm-tab ${tab === v ? 'on' : ''}" data-adm-tab="${v}">
        ${t}${n ? `<span class="n">${n}</span>` : ''}
      </button>`).join('');

    el.innerHTML = `
      <div class="gate-inner">
        <div class="adm-top">
          <div class="adm-t">
            <b>Panel admin</b>
            <span>SYLA · hanya kamu yang bisa lihat</span>
          </div>
          <button class="btn sm ghost" data-adm-close>Tutup</button>
        </div>

        ${msg ? `<div class="gate-err">${esc(msg)}</div>` : ''}

        <div class="adm-tabs">${tabs}</div>
        <div id="admBody">${bodyFor()}</div>
      </div>
    `;
    window.scrollTo(0, 0);
  }

  function bodyFor(){
    if(busy) return '<div class="note info">Memuat…</div>';
    if(tab === 'feedback') return bodyFeedback();
    if(tab === 'users') return bodyUsers();
    return bodyStats();
  }

  function bodyFeedback(){
    if(!items.length){
      return '<div class="note info">Belum ada masukan yang masuk.</div>';
    }

    const filters = [
      ['', 'Semua'], ['baru', 'Baru'], ['dibaca', 'Dibaca'],
      ['dibalas', 'Dibalas'], ['selesai', 'Selesai'],
    ].map(([v, t]) =>
      `<button class="adm-tab ${statusFilter === v ? 'on' : ''}" data-adm-filter="${v}">${t}</button>`
    ).join('');

    const rows = items.map(it => {
      const st = { baru:'baru', dibaca:'dibaca', dibalas:'dibalas', selesai:'selesai' }[it.status] || it.status;
      const badge = { baru:'amber', dibaca:'blue', dibalas:'green', selesai:'green' }[st] || 'amber';
      const contact = it.want_reply
        ? `<div class="adm-contact"><b>Minta dibalas</b> · ${esc(it.contact_type || '—')}: ${esc(it.contact || '—')}</div>`
        : '';

      return `
        <div class="adm-item">
          <div class="adm-meta">
            <span class="adm-kind ${esc(it.kind)}">${esc(it.kind)}</span>
            <span class="badge ${badge}">${esc(st)}</span>
            <span class="adm-when">${esc(when(it.created_at))}</span>
          </div>
          ${it.name ? `<div style="font-size:11.5px;font-weight:800;color:var(--ink-2);margin-bottom:5px">${esc(it.name)}</div>` : ''}
          <div class="adm-msg">${esc(it.message)}</div>
          ${contact}
          ${it.admin_reply ? `<div class="adm-reply"><b>Balasanmu:</b><br>${esc(it.admin_reply)}</div>` : ''}
          <div class="adm-actions">
            <button class="btn sm ghost" data-adm-reply="${it.id}">${it.admin_reply ? 'Ubah balasan' : 'Balas'}</button>
            ${st !== 'selesai'
              ? `<button class="btn sm ghost" data-adm-done="${it.id}">Tandai selesai</button>`
              : `<button class="btn sm ghost" data-adm-reopen="${it.id}">Buka lagi</button>`}
          </div>
        </div>`;
    }).join('');

    return `<div class="adm-tabs" style="margin-bottom:12px">${filters}</div>${rows}`;
  }

  function bodyStats(){
    if(!stats) return '<div class="note info">Memuat…</div>';
    const mb = (stats.db_bytes || 0) / 1048576;
    return `
      <div class="card">
        <div class="kv"><span class="kv-k">Pengguna terdaftar</span><span class="kv-v">${num(stats.users)}</span></div>
        <div class="kv"><span class="kv-k">Total masukan</span><span class="kv-v">${num(stats.feedback)}</span></div>
        <div class="kv"><span class="kv-k">Masukan belum dibaca</span><span class="kv-v" style="color:var(--red)">${num(stats.feedback_new)}</span></div>
        <div class="kv"><span class="kv-k">Pemakaian database</span><span class="kv-v">${mb.toFixed(2)} MB</span></div>
      </div>
      <div class="note warn" style="margin-top:14px">
        Kuota paket hosting 150 MB. Data aplikasi disimpan terkompresi,
        jadi angka di atas jauh lebih kecil dari ukuran sebenarnya di disk.
      </div>
    `;
  }

  /* ---------- Pengguna ---------- */

  function bodyUsers(){
    const rows = users.map(u => {
      const initial = (u.name || u.email || u.login || '?').trim().charAt(0).toUpperCase();
      const act = u.role === 'admin'
        ? '<span class="badge violet">admin</span>'
        : u.online
          ? '<span class="badge green">online</span>'
          : `<span class="badge blue">${u.sessions ? 'sesi aktif' : 'offline'}</span>`;
      return `
        <div class="adm-user ${u.online ? 'online' : ''}">
          <div class="adm-user-top">
            <div class="adm-user-ava">${esc(initial)}</div>
            <div class="adm-user-main">
              <div class="adm-user-name">${esc(u.name || u.login)} ${act}</div>
              <div class="adm-user-mail">${esc(u.email || u.login)}</div>
            </div>
          </div>
          <div class="adm-user-meta">
            <div><b>Login terakhir</b><span>${u.last_login ? relAgo(u.last_login) + ' · ' + fmtDT(u.last_login) : 'Belum pernah'}</span></div>
            <div><b>Aktif terakhir</b><span>${u.last_seen ? relAgo(u.last_seen) + ' · ' + fmtDT(u.last_seen) : 'Belum terdeteksi'}</span></div>
            <div><b>Sesi aktif</b><span>${num(u.sessions)} perangkat</span></div>
            <div><b>Data tersimpan</b><span>${sizeF(u.bytes)}${u.has_state ? '' : ' · kosong'}</span></div>
            ${u.last_ip ? `<div><b>IP terakhir</b><span>${esc(u.last_ip)}</span></div>` : ''}
          </div>
          ${u.role === 'admin'
            ? '<div class="note info" style="font-size:11px;margin-top:10px">Akun admin dilindungi — tidak bisa dikeluarkan atau dihapus dari panel ini.</div>'
            : `<div class="adm-actions">
                ${u.sessions ? `<button class="btn sm ghost" data-adm-user-logout="${u.id}" data-name="${esc(u.name || u.login)}">Keluarkan semua perangkat</button>` : ''}
                <button class="btn sm ghost danger" data-adm-user-del="${u.id}" data-name="${esc(u.name || u.login)}">Hapus akun</button>
              </div>`}
        </div>`;
    }).join('');
    const empty = users.length ? '' : '<div class="note info">Tidak ada akun yang cocok.</div>';

    return `
      <div class="card adm-users-sum">
        <div class="kv"><span class="kv-k">Total akun</span><span class="kv-v">${num(userTotal)}</span></div>
        <div class="kv"><span class="kv-k">Online sekarang (≤ 5 menit)</span><span class="kv-v" style="color:var(--teal)">${num(userOnline)}</span></div>
      </div>
      <form class="adm-user-search" id="admUserForm">
        <div class="adm-user-search-in">
          <input class="input" id="admUserQ" placeholder="Cari nama, email, atau login…" value="${esc(userQuery)}" autocomplete="off">
          ${userQuery ? `<button type="button" class="adm-user-clear" data-adm-user-clear title="Bersihkan pencarian">×</button>` : ''}
        </div>
        <button class="btn sm soft" type="submit">Cari</button>
      </form>
      ${empty}
      ${rows}`;
  }

  function runUserSearch(){
    const inp = $('#admUserQ');
    userQuery = inp ? inp.value.trim().slice(0, 80) : '';
    if(tab !== 'users') return;
    render();
    load();
  }

  async function logoutUser(id, name){
    if(!confirm(`Keluarkan "${name}" dari semua perangkat?\n\nSemua sesi akun ini akan ditutup, tapi datanya tetap aman di server.`)) return;
    try {
      await Cloud.adminUserLogout(id);
      App.toast('Akun dikeluarkan dari semua perangkat.');
      load();
    } catch(e){
      App.toast(e.message || 'Gagal.');
    }
  }

  async function deleteUser(id, name){
    if(!confirm(`Hapus akun "${name}"?\n\nSemua data akun ini di server (profil, catatan, sinkronan) akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.`)) return;
    if(!confirm('Yakin benar? Akun tidak bisa dikembalikan setelah dihapus.')) return;
    try {
      await Cloud.adminDeleteUser(id);
      App.toast('Akun dihapus.');
      load();
    } catch(e){
      App.toast(e.message || 'Gagal.');
    }
  }

  /* ---------- Muat data ---------- */

  async function load(){
    busy = true; render();
    try {
      if(tab === 'feedback'){
        const d = await Cloud.adminFeedback(statusFilter);
        items = d.items || [];
        counts = d.counts || {};
      } else if(tab === 'users'){
        const d = await Cloud.adminUsers(userQuery);
        users = d.items || [];
        userTotal = d.total || 0;
        userOnline = d.online || 0;
      } else {
        stats = await Cloud.adminStats();
      }
      busy = false;
      render();
    } catch(e){
      busy = false;
      msg = e.message || 'Gagal memuat.';
      render();
      if(e.status === 401 || e.status === 403){
        setTimeout(close, 1200);
      }
    }
  }

  /* ---------- Balasan ---------- */

  function openReply(id){
    const it = items.find(x => String(x.id) === String(id));
    if(!it) return;

    const body = `
      <div class="adm-contact" style="margin-bottom:12px">
        <b>Pesan:</b><br>${esc(it.message)}
      </div>
      ${it.want_reply
        ? `<div class="note info" style="margin-bottom:12px">Pengirim minta dibalas lewat <b>${esc(it.contact_type || '—')}</b>: ${esc(it.contact || '—')}</div>`
        : `<div class="note warn" style="margin-bottom:12px">Pengirim tidak minta dibalas. Balasan tetap tersimpan di riwayatnya.</div>`}
      <div class="field">
        <label class="field-label" for="admReply">Balasan</label>
        <textarea class="input" id="admReply" rows="5" placeholder="Tulis balasan…">${esc(it.admin_reply || '')}</textarea>
      </div>
      <button class="btn wide" data-adm-savereply="${it.id}">Simpan balasan</button>
      <button class="btn wide ghost" style="margin-top:8px" data-close="1">Batal</button>
    `;
    App.sheet('Balas masukan', 'Hanya pengirim yang bisa melihat balasan ini.', body);
  }

  async function saveReply(id){
    const ta = $('#admReply');
    const text = ta ? ta.value.trim() : '';
    const btn = $('[data-adm-savereply]');
    if(btn){ btn.disabled = true; btn.textContent = 'Menyimpan…'; }

    try {
      await Cloud.adminReply(id, text, text ? 'dibalas' : 'dibaca');
      App.closeSheet();
      App.toast('Balasan tersimpan.');
      load();
    } catch(e){
      if(btn){ btn.disabled = false; btn.textContent = 'Simpan balasan'; }
      App.toast(e.message || 'Gagal menyimpan.');
    }
  }

  async function setStatus(id, status){
    try {
      await Cloud.adminReply(id, '', status);
      App.toast('Status diperbarui.');
      load();
    } catch(e){
      App.toast(e.message || 'Gagal.');
    }
  }

  /* ---------- Event ---------- */

  function onClick(e){
    const el = document.getElementById('gate');
    if(!el || el.hidden) return;
    if(!el.querySelector('.adm-top')) return;   /* bukan panel admin */

    if(e.target.closest('[data-adm-close]')){ close(); return; }

    const tb = e.target.closest('[data-adm-tab]');
    if(tb){
      tab = tb.dataset.admTab;
      if(tab !== 'feedback') statusFilter = '';
      render();
      load();
      return;
    }

    const uc = e.target.closest('[data-adm-user-clear]');
    if(uc){
      userQuery = '';
      render();
      load();
      return;
    }
    const lo = e.target.closest('[data-adm-user-logout]');
    if(lo){ logoutUser(lo.dataset.admUserLogout, lo.dataset.name || 'akun ini'); return; }
    const del = e.target.closest('[data-adm-user-del]');
    if(del){ deleteUser(del.dataset.admUserDel, del.dataset.name || 'akun ini'); return; }

    const fl = e.target.closest('[data-adm-filter]');
    if(fl){
      statusFilter = fl.dataset.admFilter;
      render();
      load();
      return;
    }

    const rp = e.target.closest('[data-adm-reply]');
    if(rp){ openReply(rp.dataset.admReply); return; }

    const sv = e.target.closest('[data-adm-savereply]');
    if(sv){ saveReply(sv.dataset.admSavereply); return; }

    const dn = e.target.closest('[data-adm-done]');
    if(dn){ setStatus(dn.dataset.admDone, 'selesai'); return; }

    const ro = e.target.closest('[data-adm-reopen]');
    if(ro){ setStatus(ro.dataset.admReopen, 'dibaca'); return; }
  }

  document.addEventListener('click', onClick);
  document.addEventListener('submit', e => {
    if(e.target && e.target.id === 'admUserForm'){
      e.preventDefault();
      runUserSearch();
    }
  });
  document.addEventListener('keydown', e => {
    if(e.key === 'Enter' && e.target && e.target.id === 'admUserQ'){
      e.preventDefault();
      runUserSearch();
    }
  });

  return { open, close };
})();

window.Admin = Admin;
