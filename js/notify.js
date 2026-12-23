/* ==========================================================================
   notify.js — Notifikasi lokal pengingat sholat
   Catatan jujur soal batasnya:
   · Notifikasi hanya bisa muncul saat aplikasi sedang terbuka (tab aktif atau
     baru saja dibuka). Tanpa push server, tidak ada proses latar belakang.
   · Di iOS, Notifikasi Web hanya tersedia bila PWA sudah dipasang ke Home
     Screen dan izinnya diberikan. Di Android/desktop Chrome juga butuh izin.
   Modul ini tidak pernah memaksa: kalau tidak didukung, ia melapor jujur.
   ========================================================================== */

const Notify = (function(){
  'use strict';

  /* Beberapa jadwal bisa berjalan bersamaan (pengingat sholat + agenda +
     ramalan siklus). Tiap entri punya kunci sendiri; menjadwalkan ulang
     dengan kunci yang sama dibatalkan supaya render() berulang tidak
     membuat timer ganda. */
  const entries = {};   /* key -> timer id */

  function supported(){
    return typeof window !== 'undefined' && 'Notification' in window;
  }

  function permission(){
    if(!supported()) return 'unsupported';
    return Notification.permission;   /* 'default' | 'granted' | 'denied' */
  }

  /* iOS: Safari biasa tidak mendukung; hanya PWA terpasang (standalone). */
  function isIOS(){
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isStandalone(){
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      navigator.standalone === true;
  }
  function iosNeedsInstall(){
    return isIOS() && !isStandalone();
  }

  /* Ringkasan keadaan untuk ditampilkan di pengaturan. */
  function status(){
    const p = permission();
    if(p === 'unsupported') return { ok:false, code:'unsupported', text:'Perangkat ini tidak mendukung notifikasi web.' };
    if(iosNeedsInstall()) return { ok:false, code:'ios-install', text:'Di iPhone, notifikasi hanya aktif setelah aplikasi dipasang ke Home Screen (Bagikan → Tambah ke Layar Utama).' };
    if(p === 'denied') return { ok:false, code:'denied', text:'Izin notifikasi diblokir. Buka pengaturan situs di browser untuk mengizinkan.' };
    if(p === 'default') return { ok:false, code:'prompt', text:'Izin notifikasi belum diberikan.' };
    return { ok:true, code:'granted', text:'Notifikasi diizinkan.' };
  }

  function request(){
    return new Promise(resolve => {
      if(!supported()){ resolve('unsupported'); return; }
      if(Notification.permission !== 'default'){ resolve(Notification.permission); return; }
      try {
        const r = Notification.requestPermission(cb => resolve(cb || Notification.permission));
        if(r && typeof r.then === 'function') r.then(x => resolve(x || Notification.permission));
      } catch(_) { resolve(Notification.permission); }
    });
  }

  function fire(title, body, tag){
    if(permission() !== 'granted') return false;
    try {
      const n = new Notification(title, {
        body,
        tag: tag || 'syla',
        icon: 'icons/icon-192.png',
        badge: 'icons/icon-192.png',
        silent: false,
      });
      n.onclick = () => {
        try { window.focus(); } catch(_) {}
        n.close();
      };
      return true;
    } catch(_) {
      return false;
    }
  }

  /* Jadwalkan satu notifikasi lewat kunci unik.
     `msUntil` 0..6 jam; di luar itu tidak dijadwalkan sekarang. */
  function scheduleAt(key, msUntil, title, body, tag){
    if(!key || !(msUntil >= 0) || msUntil > 6 * 3600000) return false;
    if(permission() !== 'granted') return false;
    if(entries[key]) return false;       /* sudah dijadwalkan (dedupe) */
    entries[key] = setTimeout(() => {
      delete entries[key];
      fire(title, body, tag || 'syla');
    }, msUntil);
    return true;
  }

  /* Hapus jadwal: tanpa argumen = semua; prefix = semua yang mulai dgn prefix. */
  function clear(prefix){
    if(prefix){
      Object.keys(entries).forEach(k => {
        if(k.indexOf(prefix) === 0){ clearTimeout(entries[k]); delete entries[k]; }
      });
      return;
    }
    Object.keys(entries).forEach(k => { clearTimeout(entries[k]); delete entries[k]; });
  }

  /* Jadwalkan satu notifikasi untuk sholat berikutnya.
     `next` = { key, at (menit hari ini), nextDay, inMin } dari Prayer.next().
     Kunci memakai tanggal + sholat + menit pengingat supaya render() ulang
     tidak membuat timer dobel. */
  function schedulePrayer(next, opts){
    if(!next || !opts || !opts.enabled) return false;
    if(permission() !== 'granted') return false;

    const label = opts.label || 'Sholat';
    const timeStr = opts.timeStr || '';
    const preMin = Math.max(0, Math.round(opts.preMin == null ? 10 : opts.preMin));
    const msUntil = (next.inMin - preMin) * 60000;
    /* Prefix 'prayer|' membuat pengingat sholat bisa dihapus tanpa ikut
       menghapus pengingat agenda ('task|') atau siklus ('cycle|'). */
    const key = 'prayer|' + opts.dayKey + '|' + next.key + '|' + preMin;
    const body = preMin > 0
      ? `${timeStr} · ${preMin} menit lagi. Siapkan wudhu dan cari tempat tenang.`
      : `${timeStr} · sudah masuk waktunya.`;
    return scheduleAt(key, msUntil, `${label} ${timeStr}`, body, 'sholat-' + next.key);
  }

  /* Jadwalkan satu notifikasi tahapan siklus (perkiraan haid/ovulasi/PMS).
     `opts` = { key (unik), atMin (menit hari ini dari tengah malam), title,
     body (boleh berisi {days} sbg angka hari lagi), tag }. */
  function scheduleCycle(opts){
    if(!opts || !opts.enabled) return false;
    if(permission() !== 'granted') return false;

    const atMin = Math.max(0, Math.round(+opts.atMin || 0));
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const msUntil = (atMin - nowMin) * 60000;
    return scheduleAt(opts.key, msUntil, opts.title || 'Siklus', opts.body || '', opts.tag || 'syla-siklus');
  }

  /* Kunci yang sedang dijadwalkan (untuk pemeriksaan/debug). */
  function pending(){ return Object.keys(entries); }

  return { supported, permission, request, status, fire, schedulePrayer, scheduleCycle, scheduleAt, clear, pending, isIOS, isStandalone };
})();

window.Notify = Notify;
