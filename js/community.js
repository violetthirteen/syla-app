/* ==========================================================================
   community.js — kritik & saran
   Opsional dan hanya jalan bila server tersedia. Kalau offline, formulir
   tetap terbuka tapi mengingatkan bahwa pesan perlu koneksi.
   ========================================================================== */

const Community = (function(){

  let fb = { kind:'saran', wantReply:false, contactType:'email' };
  let busy = false;
  let msg = '';

  function $(s){ return document.querySelector(s); }

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, m => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[m]));
  }

  /* ======================================================================
     KRITIK & SARAN
     ====================================================================== */

  const KINDS = [
    ['saran',   'Saran'],
    ['kritik',  'Kritik'],
    ['bug',     'Laporan bug'],
    ['request', 'Minta fitur'],
    ['pujian',  'Pujian'],
  ];

  function feedbackBody(){
    const kinds = KINDS.map(([v, t]) =>
      `<button type="button" class="fb-kind ${fb.kind === v ? 'on' : ''}" data-fb-kind="${v}">${t}</button>`
    ).join('');

    return `
      <p style="font-size:12.5px;color:var(--ink-2);line-height:1.6;margin-bottom:14px">
        Semua masukan masuk ke database pribadi developer. Tidak ada yang dipublikasikan,
        dan identitasmu tidak diminta kecuali kamu ingin dibalas.
      </p>

      ${msg ? `<div class="gate-err">${esc(msg)}</div>` : ''}

      <div class="fb-kinds">${kinds}</div>

      <div class="field">
        <label class="field-label" for="fbMsg">Pesan</label>
        <textarea class="input" id="fbMsg" rows="5" maxlength="2000"
          placeholder="Ceritakan yang membingungkan, yang kurang, atau ide fitur…"></textarea>
        <div class="field-hint" id="fbCount">0 / 2000</div>
      </div>

      <div class="routine-toggle" style="padding:0;margin:6px 0 12px">
        <div>
          <div style="font-size:13px;font-weight:700">Mau dibalas developer?</div>
          <div style="font-size:11.5px;color:var(--ink-3)">Kalau tidak, pesan tetap dibaca.</div>
        </div>
        <button class="switch ${fb.wantReply ? 'on' : ''}" data-fb-toggle="reply" aria-pressed="${fb.wantReply}"><i></i></button>
      </div>

      <div id="fbContact" ${fb.wantReply ? '' : 'hidden'}>
        <div class="field">
          <label class="field-label" for="fbContactType">Jenis kontak</label>
          <select class="select" id="fbContactType">
            <option value="email" ${fb.contactType === 'email' ? 'selected' : ''}>Email</option>
            <option value="whatsapp" ${fb.contactType === 'whatsapp' ? 'selected' : ''}>WhatsApp</option>
            <option value="instagram" ${fb.contactType === 'instagram' ? 'selected' : ''}>Instagram</option>
            <option value="lain" ${fb.contactType === 'lain' ? 'selected' : ''}>Lainnya</option>
          </select>
        </div>
        <div class="field" style="margin-bottom:0">
          <label class="field-label" for="fbContactVal">Kontak yang bisa dihubungi</label>
          <input class="input" id="fbContactVal" placeholder="email / nomor / @username">
        </div>
      </div>

      <button class="btn wide" style="margin-top:16px" data-fb-send ${busy ? 'disabled' : ''}>
        ${busy ? 'Mengirim…' : 'Kirim masukan'}
      </button>

      <p style="font-size:11px;color:var(--ink-3);line-height:1.55;margin-top:12px;text-align:center">
        ${Cloud.online() ? 'Terkirim ke server developer.' : 'Kamu sedang offline — sambungkan internet dulu.'}
      </p>
    `;
  }

  function openFeedback(){
    fb = { kind:'saran', wantReply:false, contactType:'email' };
    msg = '';
    App.sheet('Kritik & saran', 'Bantu aplikasi ini jadi lebih baik.', feedbackBody(), () => {
      const ta = $('#fbMsg');
      if(ta) ta.addEventListener('input', () => {
        const c = $('#fbCount');
        if(c) c.textContent = ta.value.length + ' / 2000';
      });
    });
  }

  function feedbackClick(e){
    const k = e.target.closest('[data-fb-kind]');
    if(k){ fb.kind = k.dataset.fbKind; refreshFeedback(); return; }

    const tg = e.target.closest('[data-fb-toggle]');
    if(tg){ fb.wantReply = !fb.wantReply; refreshFeedback(); return; }

    const send = e.target.closest('[data-fb-send]');
    if(send){ sendFeedback(); return; }
  }

  function refreshFeedback(){
    const box = document.getElementById('sheetBody');
    if(!box) return;
    const scroll = box.scrollTop;
    const val = ($('#fbMsg') || {}).value || '';
    box.innerHTML = '<h3>Kritik &amp; saran</h3>' +
      '<div class="sheet-desc">Bantu aplikasi ini jadi lebih baik.</div>' + feedbackBody();
    const ta = $('#fbMsg');
    if(ta){
      ta.value = val;
      const c = $('#fbCount');
      if(c) c.textContent = val.length + ' / 2000';
      ta.addEventListener('input', () => {
        const cc = $('#fbCount');
        if(cc) cc.textContent = ta.value.length + ' / 2000';
      });
    }
    box.scrollTop = scroll;
  }

  async function sendFeedback(){
    const ta = $('#fbMsg');
    const text = ta ? ta.value.trim() : '';
    if(text.length < 8){ msg = 'Tulis minimal 8 karakter supaya jelas.'; refreshFeedback(); return; }

    const payload = {
      kind: fb.kind,
      message: text,
      want_reply: fb.wantReply ? 1 : 0,
      app_version: '3.0',
    };

    if(fb.wantReply){
      const ctype = ($('#fbContactType') || {}).value || 'email';
      const cval  = (($('#fbContactVal') || {}).value || '').trim();
      if(!cval){ msg = 'Isi kontak, atau matikan opsi balasan.'; refreshFeedback(); return; }
      payload.contact_type = ctype;
      payload.contact = cval;
    }

    busy = true; msg = '';
    const btn = $('[data-fb-send]');
    if(btn){ btn.disabled = true; btn.textContent = 'Mengirim…'; }

    try {
      await Cloud.sendFeedback(payload);
      busy = false;
      App.closeSheet();
      App.toast('Terima kasih! Masukanmu sudah masuk.');
    } catch(e){
      busy = false;
      msg = e.message || 'Gagal mengirim. Coba lagi.';
      refreshFeedback();
    }
  }

  /* ======================================================================
     Riwayat masukan pengguna (kalau login)
     ====================================================================== */

  async function openMyFeedback(){
    App.sheet('Masukan saya', 'Status dan balasan dari developer.', '<div class="note info">Memuat…</div>');
    try {
      const d = await Cloud.myFeedback();
      const items = d.items || [];
      const body = items.length ? items.map(it => {
        const when = String(it.created_at || '').slice(0, 16).replace(' ', ' · ');
        const st = { baru:'Menunggu', dibaca:'Sudah dibaca', dibalas:'Dibalas', selesai:'Selesai' }[it.status] || it.status;
        return `
          <div class="adm-item">
            <div class="adm-meta">
              <span class="adm-kind ${esc(it.kind)}">${esc(it.kind)}</span>
              <span class="adm-when">${esc(when)}</span>
              <span class="badge ${it.status === 'dibalas' ? 'green' : it.status === 'selesai' ? 'blue' : 'amber'}">${esc(st)}</span>
            </div>
            <div class="adm-msg">${esc(it.message)}</div>
            ${it.admin_reply ? `<div class="adm-reply"><b>Balasan developer:</b><br>${esc(it.admin_reply)}</div>` : ''}
          </div>`;
      }).join('') : '<div class="note info">Belum ada masukan yang kamu kirim.</div>';

      const box = document.getElementById('sheetBody');
      if(box) box.innerHTML = '<h3>Masukan saya</h3><div class="sheet-desc">Status dan balasan dari developer.</div>' + body;
    } catch(e){
      const box = document.getElementById('sheetBody');
      if(box) box.innerHTML = '<h3>Masukan saya</h3><div class="gate-err">' + esc(e.message) + '</div>';
    }
  }

  /* Delegasi global untuk tombol di sheet */
  document.addEventListener('click', e => {
    if(!e.target.closest('#sheet')) return;
    feedbackClick(e);
  });

  return {
    openFeedback, openMyFeedback,
    isFeedbackClick: feedbackClick,
  };
})();

window.Community = Community;
