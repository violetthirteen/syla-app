/* ==========================================================================
   admin.js — panel admin: kritik/saran dan statistik ringkas
   Hanya bisa dibuka oleh akun ber-role admin.
   ========================================================================== */

const Admin = (function(){

  let tab = 'feedback';       /* feedback | stats */
  let statusFilter = '';      /* '' = semua */
  let items = [];
  let counts = {};
  let stats = null;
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

  /* ---------- Muat data ---------- */

  async function load(){
    busy = true; render();
    try {
      if(tab === 'feedback'){
        const d = await Cloud.adminFeedback(statusFilter);
        items = d.items || [];
        counts = d.counts || {};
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

  return { open, close };
})();

window.Admin = Admin;
