/* ==========================================================================
   store.js — Penyimpanan lokal (localStorage) + backup/restore
   Data disimpan di perangkat. iOS kadang menghapus data situs yang lama
   tidak dibuka, jadi tersedia Export/Import JSON.
   ========================================================================== */

const Store = (function(){

  const KEY = 'syla.v1';

  /* ==========================================================================
     MODE PENYIMPANAN
     'local' → localStorage (perangkat sendiri / akun yang sudah masuk)
     'guest' → sessionStorage (mode "lihat dulu": hilang saat tab ditutup)
     ========================================================================== */
  let MODE = 'local';

  function setMode(m){
    MODE = (m === 'guest') ? 'guest' : 'local';
    return MODE;
  }
  function getMode(){ return MODE; }
  function isGuest(){ return MODE === 'guest'; }
  function storage(){
    try {
      return MODE === 'guest' ? window.sessionStorage : window.localStorage;
    } catch(_) {
      return window.localStorage;
    }
  }

  const state = {
    meta: { v: 3 },
    profile: null,
    settings: {
      lastTab:'hari',
      theme:'light',    /* 'light' | 'dark' | 'auto' — tema tampilan (auto = ikut sistem HP) */
      prayer: null,     /* { method, asr, city:{name,lat,lng,tz}, hijriOffset, notify, preMin } */
      mascot: null,     /* { mode:'auto'|'manual', key } */
      lastBackupAt: null,   /* ISO waktu ekspor terakhir */
      backupSnoozeUntil: null, /* 'YYYY-MM-DD' — tunda pengingat backup */
      notifyPrayer: false,  /* notifikasi lokal pengingat sholat */
      notifyTasks: false,   /* notifikasi lokal pengingat agenda berjam */
      notifyCycle: false,   /* notifikasi lokal pengingat fase siklus */
      cycleLeadDays: 2,     /* berapa hari sebelum perkiraan haid (1|2|3|5) */
      cycleTime: '07:00',   /* jam pengingat siklus, 'HH:MM' waktu lokal */
    },
    menus: [],         /* menu tersimpan: { id, name, slot, items:[{foodId,grams}], createdAt, lastUsed } */
    customFoods: [],   /* makanan custom buatan pengguna (resep + gizi per 100 g) */
    days: {},          /* 'YYYY-MM-DD' -> day object (makan, olahraga, air, berat) */
    tasks: {},         /* 'YYYY-MM-DD' -> array tugas/jadwal */
    routines: null,    /* rutinitas berulang; null = belum diisi */
    expanded: {},      /* 'YYYY-MM-DD' -> 1, penanda rutinitas sudah disalin ke tugas */
    fasts: [],         /* sesi puasa: { id, targetH, startAt, endAt } */
    cycles: [],        /* siklus haid: { id, startKey, endKey, flow, note } */
    cycleLogs: {},     /* 'YYYY-MM-DD' -> { mood, energy, symptoms:[], note } */
    ibadah: {},        /* 'YYYY-MM-DD' -> { prayers:{}, sunnah:{}, deeds:{}, pages, fast, note } */
    shopping: [],      /* daftar belanja: { id, name, cat, qty, checked, note, createdAt } */
    finance: defaultFinance(), /* Monetra: transaksi, dompet, anggaran, target tabungan, tagihan rutin */
  };

  function load(){
    try {
      const raw = storage().getItem(KEY);
      if(raw){
        const parsed = JSON.parse(raw);
        const savedFasts = Array.isArray(parsed.fasts) ? parsed.fasts.map(normalizeFast) : [];
        /* Data lama hanya punya days[k].fasting → pindahkan ke daftar sesi
           bila daftar sesi belum pernah dibuat. */
        const legacy = savedFasts.length ? [] : migrateFastings(parsed.days || {});
        const rawProfile = parsed.profile || null;
        Object.assign(state, {
          meta: Object.assign({ v:3 }, parsed.meta || {}),
          profile: (rawProfile && profileComplete(rawProfile)) ? rawProfile : null,
          settings: Object.assign(state.settings, parsed.settings || {}),
          days: parsed.days || {},
          tasks: parsed.tasks || {},
          routines: Array.isArray(parsed.routines) ? parsed.routines : null,
          expanded: parsed.expanded || {},
          fasts: savedFasts.concat(legacy),
          cycles: Array.isArray(parsed.cycles) ? parsed.cycles.map(normalizeCycle).filter(Boolean) : [],
          cycleLogs: normalizeCycleLogs(parsed.cycleLogs),
          ibadah: normalizeIbadahAll(parsed.ibadah),
          menus: normalizeMenus(parsed.menus),
          customFoods: normalizeCustomFoods(parsed.customFoods),
          shopping: normalizeShoppingList(parsed.shopping),
          finance: normalizeFinance(parsed.finance),
        });
        const fixed = sanitizeFasts() || legacy.length > 0;
        if(fixed){
          rebuildMirrors();
          persistNow();
        }
      }
    } catch(e){
      console.warn('Gagal memuat data', e);
    }
    /* Pengguna baru: isi contoh rutinitas awal. Daftar kosong ([]) tetap
       dihormati supaya pengguna bisa menghapus semua rutinitas. */
    if(state.routines === null){
      state.routines = defaultRoutines();
      persistNow();
    }
    return state;
  }

  function persistNow(){
    try {
      storage().setItem(KEY, JSON.stringify(state));
      return true;
    } catch(e){
      console.error('Gagal menyimpan', e);
      return false;
    }
  }

  /* Simpan langsung setiap perubahan. Data hanya puluhan KB sehingga tidak
     terasa lambat, dan perubahan tidak hilang bila aplikasi ditutup mendadak
     (penting di iOS yang bisa membekukan tab kapan saja). */
  function save(){
    return persistNow();
  }

  function saveNow(){
    return persistNow();
  }

  /* ---------- Tanggal ---------- */

  function pad(n){ return String(n).padStart(2,'0'); }
  function dateKey(d){
    const x = d ? new Date(d) : new Date();
    return x.getFullYear() + '-' + pad(x.getMonth()+1) + '-' + pad(x.getDate());
  }
  function todayKey(){ return dateKey(new Date()); }
  function parseKey(k){
    const [y,m,d] = k.split('-').map(Number);
    return new Date(y, m-1, d);
  }
  function weekday(key){ return parseKey(key).getDay(); }

  /* ---------- Profil ---------- */

  function getProfile(){ return state.profile; }
  function hasProfile(){ return !!state.profile; }

  /* Profil dianggap lengkap bila angka wajibnya ada. Data dari server
     bisa saja terpotong/rusak, dan tanpa ini layar akan gagal dirender. */
  function profileComplete(p){
    const x = p || state.profile;
    if(!x) return false;
    const ok = v => typeof v === 'number' && isFinite(v) && v > 0;
    return ok(x.weight) && ok(x.height) && ok(x.age);
  }

  function setProfile(p){
    const isNew = !state.profile;
    state.profile = Object.assign({}, state.profile || {}, p);
    if(isNew){
      state.profile.startWeight = p.weight;
      state.profile.createdAt = new Date().toISOString();
      /* catat berat awal sebagai entri hari ini */
      const d = ensureDay(todayKey());
      if(!d.weight) d.weight = p.weight;
    }
    save();
    return state.profile;
  }

  function getSettings(){ return state.settings; }
  function setSetting(k, v){ state.settings[k] = v; save(); }

  /* Tema tampilan: 'light' | 'dark' | 'auto' (ikut sistem HP).
     Nilai lama/asing dianggap 'light' supaya tampilan tetap normal. */
  function getTheme(){
    const t = state.settings && state.settings.theme;
    return (t === 'dark' || t === 'auto') ? t : 'light';
  }

  /* ==========================================================================
     AL-QUR'AN: posisi terakhir, penanda ayat, tanda khatam, target & log tilawah
     Disimpan di settings.quran supaya ikut backup/restore.
       { last:{s,a}|null, marks:{s:a}, khatam:{s:1}, showLatin, showArti,
         target: ayat/hari (0 = tanpa target), log:{'YYYY-MM-DD': jumlah ayat} }
     ========================================================================== */

  function normalizeQuran(v){
    const okSurah = n => Number.isInteger(n) && n >= 1 && n <= 114;
    const src = (v && typeof v === 'object') ? v : {};

    let last = null;
    const ls = Math.round(+(src.last && src.last.s) || 0);
    if(okSurah(ls)){
      const la = Math.max(1, Math.min(300, Math.round(+(src.last && src.last.a) || 1)));
      last = { s: ls, a: la };
    }

    const marks = {};
    Object.keys(src.marks || {}).forEach(k => {
      const n = Math.round(+k);
      const a = Math.max(1, Math.min(300, Math.round(+src.marks[k] || 0)));
      if(okSurah(n) && a >= 1) marks[n] = a;
    });

    const khatam = {};
    Object.keys(src.khatam || {}).forEach(k => {
      const n = Math.round(+k);
      if(okSurah(n) && src.khatam[k]) khatam[n] = 1;
    });

    /* Target tilawah harian (ayat). Belum diatur → 5 ayat; 0 = target mati. */
    const tRaw = Math.round(+(src.target));
    const target = Number.isFinite(tRaw) && tRaw >= 0 && tRaw <= 300 ? tRaw : 5;

    /* Log ayat dibaca per hari, simpan 180 hari terakhir saja. */
    const log = {};
    Object.keys(src.log || {}).forEach(k => {
      if(!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
      const n = Math.max(0, Math.min(2000, Math.round(+src.log[k] || 0)));
      if(n > 0) log[k] = n;
    });
    const logKeys = Object.keys(log).sort();
    while(logKeys.length > 180) delete log[logKeys.shift()];

    return {
      last, marks, khatam, target, log,
      showLatin: src.showLatin !== false,
      showArti: src.showArti !== false,
    };
  }

  function getQuran(){ return normalizeQuran(state.settings.quran); }

  function setQuran(patch){
    state.settings.quran = normalizeQuran(Object.assign({}, getQuran(), patch || {}));
    save();
    return state.settings.quran;
  }

  /* ---------- Hari ---------- */

  const emptyDay = () => ({
    meals: [],
    activities: [],
    water: 0,
    fasting: null,
    weight: null,
    note: '',
  });

  function ensureDay(key){
    if(!state.days[key]) state.days[key] = emptyDay();
    const d = state.days[key];
    /* jaga-jaga data lama */
    d.meals = d.meals || [];
    d.activities = d.activities || [];
    d.water = d.water || 0;
    return d;
  }

  function getDay(key){ return state.days[key] || null; }
  function getDayOrCreate(key){ const d = ensureDay(key); save(); return d; }

  function updateDay(key, fn){
    const d = ensureDay(key);
    fn(d);
    save();
    return d;
  }

  function daysInRange(fromDate, toDate){
    const out = [];
    const cur = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
    const end = new Date(toDate.getFullYear(), toDate.getMonth(), toDate.getDate());
    while(cur <= end){
      out.push(dateKey(cur));
      cur.setDate(cur.getDate()+1);
    }
    return out;
  }

  function lastNDays(n){
    const out = [];
    const t = new Date();
    for(let i=n-1; i>=0; i--){
      const d = new Date(t);
      d.setDate(t.getDate() - i);
      out.push(dateKey(d));
    }
    return out;
  }

  /* Berat terakhir yang diketahui (untuk grafik & hitungan) */
  function latestWeight(){
    const keys = Object.keys(state.days).sort().reverse();
    for(const k of keys){
      if(state.days[k].weight) return { weight: state.days[k].weight, key: k };
    }
    return state.profile ? { weight: state.profile.weight, key: null } : null;
  }

  function allWeights(){
    return Object.keys(state.days)
      .filter(k => state.days[k].weight)
      .sort()
      .map(k => ({ key: k, weight: state.days[k].weight }));
  }

  /* ==========================================================================
     PUASA: sesi timer + total durasi
     ========================================================================== */

  const FAST_KEY = 'fasts';

  function normalizeFast(f){
    const start = f && f.startAt ? new Date(f.startAt) : new Date();
    const end = f && f.endAt ? new Date(f.endAt) : null;
    const targetH = Math.max(1, Math.min(48, Math.round((+f.targetH || 16) * 10) / 10));
    return {
      id: (f && f.id) || uid('f_'),
      startAt: start.toISOString(),
      endAt: end ? end.toISOString() : null,
      targetH,
      note: String((f && f.note) || ''),
    };
  }

  /* Data lama hanya menyimpan days[key].fasting -> ubah jadi daftar sesi.
     Sesi lama yang tidak pernah dihentikan dianggap selesai sesuai target,
     supaya tidak muncul sebagai timer "berjalan" sejak berhari-hari lalu. */
  function migrateFastings(days){
    const out = [];
    Object.keys(days || {}).forEach(k => {
      const f = days[k] && days[k].fasting;
      if(!f || !f.startAt) return;
      const targetH = f.targetH || 16;
      let endAt = f.endAt || null;
      let note = '';
      const ageH = (Date.now() - new Date(f.startAt).getTime()) / 3600000;
      if(!endAt && ageH > targetH + 8){
        endAt = new Date(new Date(f.startAt).getTime() + targetH * 3600000).toISOString();
        note = 'Sesi lama tanpa tombol selesai — durasi diisi sesuai target.';
      }
      out.push(normalizeFast({ id:'f_led_' + k, startAt:f.startAt, endAt, targetH, note }));
    });
    return out.sort((a,b) => new Date(a.startAt) - new Date(b.startAt));
  }

  /* Sesi yang ditutup mendadak (app dibunuh iOS) bisa tertinggal "berjalan".
     Puasa > 48 jam tidak masuk akal, jadi tutup otomatis sesuai target. */
  function sanitizeFasts(){
    let changed = false;
    state.fasts = state.fasts.map(f => {
      if(f.endAt) return f;
      const start = new Date(f.startAt).getTime();
      if(Date.now() - start <= 48 * 3600000) return f;
      changed = true;
      return Object.assign({}, f, {
        endAt: new Date(start + (f.targetH || 16) * 3600000).toISOString(),
        note: f.note || 'Sesi tanpa tombol selesai — durasi diisi sesuai target.',
      });
    });
    return changed;
  }

  /* Tulis cermin ke hari mulai puasa supaya titik kalender tetap muncul.
     Cermin selalu dibangun ulang dari daftar sesi agar tidak ada titik hantu
     saat sesi dipindah tanggal atau dihapus. */
  function rebuildMirrors(){
    Object.keys(state.days).forEach(k => {
      if(state.days[k]) state.days[k].fasting = null;
    });
    state.fasts.forEach(f => {
      const k = dateKey(new Date(f.startAt));
      const d = ensureDay(k);
      d.fasting = { startAt:f.startAt, endAt:f.endAt, targetH:f.targetH };
    });
  }

  function getFasts(){
    return state.fasts.slice().sort((a,b) => new Date(b.startAt) - new Date(a.startAt));
  }

  function activeFast(){
    return state.fasts.find(f => !f.endAt) || null;
  }

  function startFast(targetH){
    const running = activeFast();
    if(running) endFast(running.id);
    const f = normalizeFast({ startAt:new Date().toISOString(), endAt:null, targetH:targetH || 16 });
    state.fasts.push(f);
    rebuildMirrors();
    save();
    return f;
  }

  function endFast(id){
    const f = id ? state.fasts.find(x => x.id === id) : activeFast();
    if(!f || f.endAt) return null;
    f.endAt = new Date().toISOString();
    rebuildMirrors();
    save();
    return f;
  }

  function updateFast(id, patch){
    state.fasts = state.fasts.map(f => f.id === id ? normalizeFast(Object.assign({}, f, patch)) : f);
    const f = state.fasts.find(x => x.id === id) || null;
    rebuildMirrors();
    save();
    return f;
  }

  function deleteFast(id){
    state.fasts = state.fasts.filter(f => f.id !== id);
    rebuildMirrors();
    save();
  }

  function fastHours(f){
    if(!f || !f.startAt) return 0;
    const end = f.endAt ? new Date(f.endAt) : new Date();
    return Math.max(0, (end - new Date(f.startAt)) / 3600000);
  }

  /* Statistik untuk kartu total: jumlah sesi, total jam, rata-rata, streak. */
  function fastStats(){
    const list = getFasts();
    const done = list.filter(f => f.endAt);
    const today = todayKey();
    const week = lastNDays(7);

    let totalH = 0, todayH = 0, weekH = 0, longestH = 0;
    const daySet = {};
    done.forEach(f => {
      const h = fastHours(f);
      totalH += h;
      if(h > longestH) longestH = h;
      const k = dateKey(new Date(f.endAt));
      daySet[k] = true;
      if(k === today) todayH += h;
      if(week.indexOf(k) >= 0) weekH += h;
    });

    /* Streak: hari berurutan (mulai hari ini atau kemarin) yang punya sesi selesai. */
    let streak = 0;
    const cur = new Date();
    if(!daySet[today]) cur.setDate(cur.getDate() - 1);
    for(let i=0; i<400; i++){
      if(!daySet[dateKey(cur)]) break;
      streak++;
      cur.setDate(cur.getDate() - 1);
    }

    const r = v => Math.round(v * 10) / 10;
    return {
      sessions: done.length,
      totalH: r(totalH),
      todayH: r(todayH),
      weekH: r(weekH),
      avgH: done.length ? r(totalH / done.length) : 0,
      longestH: r(longestH),
      streak,
      active: activeFast(),
    };
  }

  /* ==========================================================================
     JADWAL: tugas per hari + rutinitas berulang
     ========================================================================== */

  function uid(prefix){
    return (prefix || 't') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* reminder: angka = menit sebelum; null = tanpa pengingat; undefined = 10 */
  function normalizeReminder(v){
    if(v === undefined) return 10;
    if(v === null || v === false || v === '') return null;
    const n = Math.round(+v);
    return isNaN(n) ? 10 : Math.max(0, Math.min(240, n));
  }

  function normalizeTask(t){
    const dur = Math.round(+t.dur || 0);
    return {
      id: t.id || uid('t'),
      title: String(t.title || '').trim() || 'Tanpa judul',
      start: t.start ? String(t.start).slice(0,5) : null,   /* null = to-do tanpa jam */
      dur: dur > 0 ? Math.max(5, Math.min(720, dur)) : 30,
      cat: t.cat || 'lain',
      done: !!t.done,
      reminder: normalizeReminder(t.reminder),
      routineId: t.routineId || null,
      note: String(t.note || ''),
    };
  }

  function normalizeRoutine(r){
    const days = (Array.isArray(r.days) ? r.days : [])
      .map(Number).filter(n => n >= 0 && n <= 6);
    return {
      id: r.id || uid('r_'),
      title: String(r.title || '').trim() || 'Rutinitas',
      start: r.start ? String(r.start).slice(0,5) : '19:00',
      dur: Math.max(5, Math.min(720, Math.round(+r.dur || 30))),
      cat: r.cat || 'rumah',
      days: [...new Set(days)].sort(),
      reminder: normalizeReminder(r.reminder),
      active: r.active !== false,
    };
  }

  function defaultRoutines(){
    return [
      { id:'r_pagi',           title:'Rapikan diri pagi',    start:'07:00', dur:10, cat:'diri',   days:[0,1,2,3,4,5,6], reminder:5  },
      { id:'r_malam',          title:'Rapikan diri malam',   start:'21:00', dur:10, cat:'diri',   days:[0,1,2,3,4,5,6], reminder:5  },
      { id:'r_beres',          title:'Beres-beres ringan',   start:'20:00', dur:20, cat:'rumah',  days:[6],              reminder:10 },
      { id:'r_cuci_baju',      title:'Cuci baju',            start:'09:00', dur:60, cat:'rumah',  days:[0],              reminder:15 },
      { id:'r_lipat_baju',     title:'Jemur & lipat baju',   start:'10:30', dur:30, cat:'rumah',  days:[0],              reminder:10 },
      { id:'r_olahraga',       title:'Olahraga ringan',      start:'06:00', dur:30, cat:'sehat',  days:[1,3,5],          reminder:10 },
      { id:'r_bekal',          title:'Siapkan bekal makan',  start:'21:30', dur:20, cat:'dapur',  days:[0,1,2,3,4],      reminder:5  },
    ].map(normalizeRoutine);
  }

  /* ---------- Rutinitas ---------- */

  function getRoutines(){ return state.routines || []; }

  function routinesOn(key){
    const wd = weekday(key);
    return getRoutines().filter(r => r.active && (r.days || []).includes(wd));
  }

  function addRoutine(r){
    const x = normalizeRoutine(Object.assign({}, r, { id: uid('r_') }));
    state.routines = getRoutines().concat([x]);
    save();
    return x;
  }

  function updateRoutine(id, patch){
    state.routines = getRoutines().map(r => r.id === id ? normalizeRoutine(Object.assign({}, r, patch)) : r);
    /* tugas yang belum selesai hari ini & ke depan ikut menyesuaikan */
    Object.keys(state.tasks).forEach(k => {
      if(k < todayKey()) return;
      state.tasks[k] = state.tasks[k].map(t => {
        if(t.routineId !== id || t.done) return t;
        const r = state.routines.find(x => x.id === id);
        if(!r) return t;
        return Object.assign({}, t, { title:r.title, start:r.start, dur:r.dur, cat:r.cat, reminder:r.reminder });
      });
    });
    save();
  }

  function deleteRoutine(id){
    state.routines = getRoutines().filter(r => r.id !== id);
    Object.keys(state.tasks).forEach(k => {
      state.tasks[k] = state.tasks[k].filter(t => !(t.routineId === id && !t.done));
      if(!state.tasks[k].length) delete state.tasks[k];
    });
    save();
  }

  function toggleRoutine(id){
    const r = getRoutines().find(x => x.id === id);
    if(r) updateRoutine(id, { active: !r.active });
  }

  /* Salin rutinitas ke daftar tugas pada tanggal tsb (sekali per tanggal).
     Hanya untuk hari ini & ke depan supaya masa lalu tidak berubah. */
  function expandRoutines(key){
    if(state.expanded[key]) return;
    if(key < todayKey()){ return; }
    const list = state.tasks[key] = state.tasks[key] || [];
    routinesOn(key).forEach(r => {
      if(list.some(t => t.routineId === r.id)) return;
      list.push(normalizeTask({
        id: 'rt_' + r.id + '_' + key,
        title: r.title, start: r.start, dur: r.dur, cat: r.cat,
        reminder: r.reminder, routineId: r.id,
      }));
    });
    state.expanded[key] = 1;
    save();
  }

  /* ---------- Tugas ---------- */

  function sortTasks(list){
    return list.slice().sort((a, b) => {
      if(!a.start && !b.start) return a.title.localeCompare(b.title);
      if(!a.start) return -1;
      if(!b.start) return 1;
      return a.start.localeCompare(b.start);
    });
  }

  function getTasks(key){
    expandRoutines(key);
    return sortTasks(state.tasks[key] || []);
  }

  /* Daftar tugas untuk pratinjau kalender tanpa efek samping:
     gabungan tugas tersimpan + rutinitas yang belum disalin. */
  function previewTasks(key){
    const stored = state.tasks[key] || [];
    const extra = routinesOn(key)
      .filter(r => !stored.some(t => t.routineId === r.id))
      .map(r => normalizeTask({
        id: 'pv_' + r.id, title: r.title, start: r.start, dur: r.dur,
        cat: r.cat, reminder: r.reminder, routineId: r.id,
      }));
    return sortTasks(stored.concat(extra));
  }

  function addTask(key, data){
    const list = state.tasks[key] = state.tasks[key] || [];
    const t = normalizeTask(data);
    list.push(t);
    save();
    return t;
  }

  function updateTask(key, id, patch){
    const list = state.tasks[key] || [];
    state.tasks[key] = list.map(t => t.id === id ? normalizeTask(Object.assign({}, t, patch)) : t);
    save();
    return state.tasks[key].find(t => t.id === id) || null;
  }

  function deleteTask(key, id){
    state.tasks[key] = (state.tasks[key] || []).filter(t => t.id !== id);
    if(!state.tasks[key].length) delete state.tasks[key];
    save();
  }

  function toggleTask(key, id){
    const t = (state.tasks[key] || []).find(x => x.id === id);
    if(t) updateTask(key, id, { done: !t.done });
    return t ? !t.done : false;
  }

  function taskCount(key){
    return previewTasks(key).length;
  }

  /* ==========================================================================
     SIKLUS HAID: catatan periode + log gejala harian
     Perhitungan (ovulasi, fase, PMS) ada di js/cycle.js — store hanya
     menyimpan data mentahnya supaya bisa diekspor/diimpor apa adanya.
     ========================================================================== */

  const isDateKey = k => /^\d{4}-\d{2}-\d{2}$/.test(String(k || ''));

  function normalizeCycle(c){
    if(!c || !isDateKey(c.startKey)) return null;
    const startKey = c.startKey;
    let endKey = isDateKey(c.endKey) ? c.endKey : null;
    if(endKey && endKey < startKey) endKey = startKey;
    return {
      id: (c && c.id) || uid('c_'),
      startKey,
      endKey,
      flow: ['ringan','sedang','deras'].indexOf(c.flow) >= 0 ? c.flow : 'sedang',
      note: String((c && c.note) || '').slice(0, 200),
    };
  }

  function normalizeCycleLog(l){
    if(!l || typeof l !== 'object') return null;
    const mood = +l.mood;
    const energy = +l.energy;
    return {
      mood: mood >= 1 && mood <= 5 ? Math.round(mood) : null,
      energy: energy >= 1 && energy <= 5 ? Math.round(energy) : null,
      symptoms: Array.isArray(l.symptoms) ? l.symptoms.filter(s => typeof s === 'string').slice(0, 12) : [],
      note: String(l.note || '').slice(0, 200),
    };
  }

  function normalizeCycleLogs(obj){
    const out = {};
    Object.keys(obj || {}).forEach(k => {
      if(!isDateKey(k)) return;
      const n = normalizeCycleLog(obj[k]);
      if(!n) return;
      if(!n.mood && !n.energy && !n.symptoms.length && !n.note) return;
      out[k] = n;
    });
    return out;
  }

  /* Urut naik menurut tanggal mulai. */
  function getCycles(){
    return state.cycles.slice().sort((a, b) => a.startKey < b.startKey ? -1 : a.startKey > b.startKey ? 1 : 0);
  }

  /* Tambah periode baru. Bila tanggal mulai sudah ada, perbarui yang lama
     (bukan membuat duplikat) supaya titik kalender tidak dobel. */
  function addCycle(data){
    const c = normalizeCycle(Object.assign({}, data, { id: uid('c_') }));
    if(!c) return null;
    const i = state.cycles.findIndex(x => x.startKey === c.startKey);
    if(i >= 0) state.cycles[i] = Object.assign({}, state.cycles[i], c, { id: state.cycles[i].id });
    else state.cycles.push(c);
    state.cycles.sort((a, b) => a.startKey < b.startKey ? -1 : a.startKey > b.startKey ? 1 : 0);
    save();
    return c;
  }

  function updateCycle(id, patch){
    const i = state.cycles.findIndex(c => c.id === id);
    if(i < 0) return null;
    const merged = normalizeCycle(Object.assign({}, state.cycles[i], patch, { id }));
    if(!merged) return null;
    /* pindah tanggal mulai bisa bentrok dengan catatan lain */
    const clash = state.cycles.findIndex((c, j) => j !== i && c.startKey === merged.startKey);
    if(clash >= 0) state.cycles.splice(clash, 1);
    state.cycles[i] = merged;
    state.cycles.sort((a, b) => a.startKey < b.startKey ? -1 : a.startKey > b.startKey ? 1 : 0);
    save();
    return merged;
  }

  function deleteCycle(id){
    state.cycles = state.cycles.filter(c => c.id !== id);
    save();
  }

  /* Siklus yang mencakup tanggal tertentu (untuk menandai kalender). */
  function cycleOn(key){
    return state.cycles.find(c => {
      if(c.startKey > key) return false;
      const end = c.endKey || c.startKey;
      return key <= end;
    }) || null;
  }

  function getCycleLog(key){ return state.cycleLogs[key] || null; }
  function getCycleLogs(){ return state.cycleLogs; }

  function setCycleLog(key, patch){
    if(!isDateKey(key)) return null;
    const cur = state.cycleLogs[key] || { mood:null, energy:null, symptoms:[], note:'' };
    const next = normalizeCycleLog(Object.assign({}, cur, patch));
    if(!next) return null;
    if(!next.mood && !next.energy && !next.symptoms.length && !next.note) delete state.cycleLogs[key];
    else state.cycleLogs[key] = next;
    save();
    return next;
  }

  function deleteCycleLog(key){
    delete state.cycleLogs[key];
    save();
  }

  /* ==========================================================================
     IBADAH HARIAN: sholat wajib, sholat sunnah, amalan, tilawah
     Struktur satu hari:
       { prayers:{fajr:1,...}, sunnah:{dhuha:1,...}, deeds:{tilawah:1,...},
         pages:0, fast:null|'wajib'|'sunnah'|'qadha', note:'' }
     ========================================================================== */

  const PRAYER_KEYS = ['fajr','dhuhr','asr','maghrib','isha'];

  function normalizeIbadah(v){
    if(!v || typeof v !== 'object') return null;
    const prayers = {}, sunnah = {}, deeds = {};
    PRAYER_KEYS.forEach(k => { if(v.prayers && v.prayers[k]) prayers[k] = 1; });
    ['rawatib','dhuha','tahajud','witir','tarawih','id'].forEach(k => {
      if(v.sunnah && v.sunnah[k]) sunnah[k] = 1;
    });
    Object.keys(v.deeds || {}).forEach(k => {
      if(typeof k === 'string' && k.length <= 24 && v.deeds[k]) deeds[k] = 1;
    });
    const pages = Math.max(0, Math.min(999, Math.round(+v.pages || 0)));
    const fast = ['wajib','sunnah','qadha'].indexOf(v.fast) >= 0 ? v.fast : null;
    const note = String(v.note || '').slice(0, 240);
    return { prayers, sunnah, deeds, pages, fast, note };
  }

  function normalizeIbadahAll(obj){
    const out = {};
    Object.keys(obj || {}).forEach(k => {
      if(!isDateKey(k)) return;
      const n = normalizeIbadah(obj[k]);
      if(!n) return;
      const empty = !Object.keys(n.prayers).length && !Object.keys(n.sunnah).length &&
        !Object.keys(n.deeds).length && !n.pages && !n.fast && !n.note;
      if(empty) return;
      out[k] = n;
    });
    return out;
  }

  function getIbadah(key){
    return state.ibadah[key] || { prayers:{}, sunnah:{}, deeds:{}, pages:0, fast:null, note:'' };
  }

  function setIbadah(key, patch){
    if(!isDateKey(key)) return null;
    const cur = getIbadah(key);
    const p = patch || {};
    /* Grup (prayers/sunnah/deeds) yang dikirim dianggap UTUH: kalau ada di
       patch, isinya menggantikan yang lama. Kalau digabung, menghapus centang
       tidak akan pernah tersimpan. */
    const pick = (name, old) => (p[name] !== undefined ? Object.assign({}, p[name]) : Object.assign({}, old));
    const next = normalizeIbadah(Object.assign({}, cur, p, {
      prayers: pick('prayers', cur.prayers),
      sunnah:  pick('sunnah',  cur.sunnah),
      deeds:   pick('deeds',   cur.deeds),
    }));
    if(!next) return null;
    const empty = !Object.keys(next.prayers).length && !Object.keys(next.sunnah).length &&
      !Object.keys(next.deeds).length && !next.pages && !next.fast && !next.note;
    if(empty) delete state.ibadah[key];
    else state.ibadah[key] = next;
    save();
    return next;
  }

  /* Toggle satu butir (prayers/sunnah/deeds) */
  function toggleIbadah(key, group, id){
    if(['prayers','sunnah','deeds'].indexOf(group) < 0) return null;
    const cur = getIbadah(key);
    const g = Object.assign({}, cur[group]);
    if(g[id]) delete g[id]; else g[id] = 1;
    return setIbadah(key, { [group]: g });
  }

  /* Hari haid: tanggal k dalam rentang haid, profil perempuan, dan pengaturan
     "libur saat haid" tidak dimatikan (default aktif). Hari itu sholat fardhu
     libur — tidak dihitung sebagai bolos. */
  function isHaidKey(k){
    const prof = state.profile || {};
    if(!prof || prof.sex === 'male') return false;
    const ps = (state.settings && state.settings.prayer) || {};
    if(ps.haidLibur === false) return false;
    const list = state.cycles || [];
    if(!list.length) return false;
    return list.some(c => Cycle.isBleedDay(c, k, k));
  }

  /* Statistik ibadah: sholat wajib 5 waktu dalam rentang N hari terakhir.
     Hari haid dikecualikan dari keterisian (bukan "bolos"): tidak menambah
     pembilang maupun penyebut sholat, tapi amalan lain tetap dihitung. */
  function ibadahStats(days){
    const keys = lastNDays(days || 7);
    let prayers = 0, possible = 0, deeds = 0, pages = 0, fasts = 0, sunnah = 0, haid = 0;
    keys.forEach(k => {
      const v = state.ibadah[k];
      if(isHaidKey(k)){
        haid++;
        if(!v) return;
        deeds += Object.keys(v.deeds || {}).length;
        sunnah += Object.keys(v.sunnah || {}).length;
        pages += v.pages || 0;
        if(v.fast) fasts++;
        return;
      }
      if(!v) { possible += 5; return; }
      possible += 5;
      prayers += Object.keys(v.prayers || {}).length;
      deeds += Object.keys(v.deeds || {}).length;
      sunnah += Object.keys(v.sunnah || {}).length;
      pages += v.pages || 0;
      if(v.fast) fasts++;
    });
    return {
      prayers, possible, deeds, pages, fasts, sunnah, haid, days: keys.length,
      rate: possible ? prayers / possible : 0,
    };
  }

  /* Streak amalan: berapa hari berturut-turut ada minimal 1 amalan.
     Dihitung mundur dari hari ini. */
  function ibadahStreak(){
    let n = 0;
    const t = new Date();
    for(let i = 0; i < 400; i++){
      const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - i);
      const k = dateKey(d);
      const v = state.ibadah[k];
      const has = v && (Object.keys(v.prayers || {}).length || Object.keys(v.deeds || {}).length ||
        Object.keys(v.sunnah || {}).length || v.pages || v.fast);
      if(!has){
        /* hari ini belum diisi bukan berarti streak putus — mulai hitung kemarin */
        if(i === 0) continue;
        break;
      }
      n++;
    }
    return n;
  }

  /* ==========================================================================
     MENU TERSIMPAN (favorit)
     Satu menu = kumpulan bahan + gram, supaya sarapan yang sama bisa dicatat
     dengan satu ketukan. Struktur:
       { id, name, slot, items:[{ foodId, grams }], createdAt, usedAt, uses }
     ========================================================================== */

  const MENU_SLOTS = ['Sarapan','Makan Siang','Makan Malam','Camilan','Minuman'];

  function normalizeMenu(m){
    if(!m || typeof m !== 'object') return null;
    const items = (Array.isArray(m.items) ? m.items : [])
      .map(it => {
        const foodId = String((it && it.foodId) || '').trim();
        const grams = Math.round(+((it && it.grams) || 0));
        if(!foodId || !(grams > 0)) return null;
        return { foodId, grams: Math.max(1, Math.min(3000, grams)) };
      })
      .filter(Boolean)
      .slice(0, 40);
    if(!items.length) return null;
    const name = String(m.name || '').trim().slice(0, 48);
    const slot = MENU_SLOTS.indexOf(m.slot) >= 0 ? m.slot : 'Sarapan';
    return {
      id: m.id || uid('mn_'),
      name: name || 'Menu tanpa nama',
      slot,
      items,
      createdAt: m.createdAt || new Date().toISOString(),
      usedAt: m.usedAt || null,
      uses: Math.max(0, Math.round(+m.uses || 0)),
    };
  }

  function normalizeMenus(v){
    return (Array.isArray(v) ? v : []).map(normalizeMenu).filter(Boolean).slice(0, 200);
  }

  function getMenus(){
    return state.menus.slice().sort((a, b) => {
      const au = a.usedAt || '', bu = b.usedAt || '';
      if(au !== bu) return au < bu ? 1 : -1;
      return (a.createdAt || '') < (b.createdAt || '') ? 1 : -1;
    });
  }

  function addMenu(m){
    const x = normalizeMenu(Object.assign({}, m, { id: uid('mn_'), createdAt: new Date().toISOString() }));
    if(!x) return null;
    state.menus.unshift(x);
    state.menus = state.menus.slice(0, 200);
    save();
    return x;
  }

  function updateMenu(id, patch){
    const i = state.menus.findIndex(x => x.id === id);
    if(i < 0) return null;
    const merged = normalizeMenu(Object.assign({}, state.menus[i], patch, { id }));
    if(!merged) return null;
    state.menus[i] = merged;
    save();
    return merged;
  }

  function deleteMenu(id){
    state.menus = state.menus.filter(x => x.id !== id);
    save();
  }

  function touchMenu(id){
    const m = state.menus.find(x => x.id === id);
    if(!m) return;
    m.usedAt = new Date().toISOString();
    m.uses = (m.uses || 0) + 1;
    save();
  }

  /* ==========================================================================
     MAKANAN CUSTOM (resep buatan sendiri)
     Contoh: "Seblak" berisi kerupuk, telur, sosis, sayur, dan bumbu. Tiap
     bahan punya gram & gizi per 100 g; totalnya dikonversi ke per 100 g agar
     bisa dipakai seperti makanan bawaan (pilih porsi, catat, simpan menu).
     Struktur: { id, n, c, k, p, ch, f, fb, u, g, custom:true,
                 ingredients:[{ name, grams, k, p, ch, f }], createdAt }
     ========================================================================== */

  const CF_CATS = ['karbo','protein','nabati','sayur','buah','lemak','jadi','camilan','minum'];

  function cnum(v, lo, hi){
    const n = +v;
    if(!isFinite(n)) return 0;
    return Math.max(lo, Math.min(hi, n));
  }

  function normalizeCustomFood(src){
    if(!src || typeof src !== 'object') return null;
    const name = String(src.n || src.name || '').trim().slice(0, 60);
    if(!name) return null;
    const ingredients = (Array.isArray(src.ingredients) ? src.ingredients : [])
      .map(it => {
        if(!it || typeof it !== 'object') return null;
        const nm = String(it.name || '').trim().slice(0, 40);
        const grams = Math.round(cnum(it.grams, 0, 5000) * 10) / 10;
        if(!nm || !(grams > 0)) return null;
        return {
          name: nm, grams,
          k: Math.round(cnum(it.k, 0, 900) * 10) / 10,
          p: Math.round(cnum(it.p, 0, 100) * 10) / 10,
          ch: Math.round(cnum(it.ch, 0, 100) * 10) / 10,
          f: Math.round(cnum(it.f, 0, 100) * 10) / 10,
        };
      })
      .filter(Boolean)
      .slice(0, 30);

    let k = 0, p = 0, ch = 0, fat = 0, g = 0;
    if(ingredients.length){
      let totG = 0, tk = 0, tp = 0, tc = 0, tf = 0;
      ingredients.forEach(it => {
        const x = it.grams / 100;
        totG += it.grams; tk += it.k * x; tp += it.p * x; tc += it.ch * x; tf += it.f * x;
      });
      if(totG > 0){
        g = Math.round(totG);
        const per = 100 / totG;
        k = Math.round(tk * per * 10) / 10;
        p = Math.round(tp * per * 10) / 10;
        ch = Math.round(tc * per * 10) / 10;
        fat = Math.round(tf * per * 10) / 10;
      }
    } else {
      k = Math.round(cnum(src.k, 0, 900) * 10) / 10;
      p = Math.round(cnum(src.p, 0, 100) * 10) / 10;
      ch = Math.round(cnum(src.ch, 0, 100) * 10) / 10;
      fat = Math.round(cnum(src.f, 0, 100) * 10) / 10;
      g = Math.max(1, Math.round(cnum(src.g, 1, 3000) || 100));
    }
    if(!(g > 0)) g = 100;
    if(!(k > 0) && !ingredients.length) return null;
    return {
      id: String(src.id || '').trim() || uid('cf_'),
      n: name,
      c: CF_CATS.indexOf(src.c) >= 0 ? src.c : 'jadi',
      k, p, ch, f: fat,
      fb: Math.round(cnum(src.fb, 0, 50) * 10) / 10,
      u: 'porsi',
      g,
      custom: true,
      ingredients,
      createdAt: src.createdAt || new Date().toISOString(),
    };
  }

  function normalizeCustomFoods(v){
    return (Array.isArray(v) ? v : []).map(normalizeCustomFood).filter(Boolean).slice(0, 300);
  }

  function getCustomFoods(){
    return state.customFoods.slice().sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  function getCustomFood(id){
    return state.customFoods.find(x => x.id === id) || null;
  }

  function addCustomFood(data){
    const x = normalizeCustomFood(Object.assign({}, data, {
      id: uid('cf_'), createdAt: new Date().toISOString(),
    }));
    if(!x) return null;
    state.customFoods.unshift(x);
    state.customFoods = state.customFoods.slice(0, 300);
    save();
    return x;
  }

  function updateCustomFood(id, patch){
    const i = state.customFoods.findIndex(x => x.id === id);
    if(i < 0) return null;
    const merged = normalizeCustomFood(Object.assign({}, state.customFoods[i], patch, {
      id, createdAt: state.customFoods[i].createdAt,
    }));
    if(!merged) return null;
    state.customFoods[i] = merged;
    save();
    return merged;
  }

  function deleteCustomFood(id){
    state.customFoods = state.customFoods.filter(x => x.id !== id);
    save();
  }

  /* ==========================================================================
     DAFTAR BELANJA
     Satu daftar bebas tanggal: item biasa ditambah sekali, lalu dicentang.
     Struktur: { id, name, cat, qty, checked, note, createdAt }
     `cat` bebas (label + ikon diambil lewat SHOP_CATS di app.js).
     ========================================================================== */

  const SHOP_CATS = ['bahan','dapur','sehat','perawatan','lain'];

  function normalizeShopItem(s){
    if(!s || typeof s !== 'object') return null;
    const name = String(s.name || '').trim();
    if(!name) return null;
    return {
      id: s.id || uid('sh_'),
      name: name.slice(0, 64),
      cat: SHOP_CATS.indexOf(s.cat) >= 0 ? s.cat : 'lain',
      qty: String(s.qty || '').slice(0, 20),
      checked: !!s.checked,
      note: String(s.note || '').slice(0, 200),
      createdAt: s.createdAt || new Date().toISOString(),
    };
  }

  function normalizeShoppingList(v){
    return (Array.isArray(v) ? v : []).map(normalizeShopItem).filter(Boolean).slice(0, 500);
  }

  function getShopping(){
    /* yang belum selesai di atas (urut nama), lalu yang sudah selesai di bawah */
    const open = state.shopping.filter(s => !s.checked).slice().sort((a, b) => a.name.localeCompare(b.name));
    const done = state.shopping.filter(s => s.checked).slice().sort((a, b) => a.name.localeCompare(b.name));
    return { open, done, all: state.shopping };
  }

  function addShoppingItem(data){
    const x = normalizeShopItem(Object.assign({}, data, { id: uid('sh_'), createdAt: new Date().toISOString() }));
    if(!x) return null;
    state.shopping.push(x);
    save();
    return x;
  }

  function updateShoppingItem(id, patch){
    const i = state.shopping.findIndex(x => x.id === id);
    if(i < 0) return null;
    const merged = normalizeShopItem(Object.assign({}, state.shopping[i], patch, { id }));
    if(!merged) return null;
    state.shopping[i] = merged;
    save();
    return merged;
  }

  function deleteShoppingItem(id){
    state.shopping = state.shopping.filter(x => x.id !== id);
    save();
  }

  function toggleShoppingItem(id){
    const x = state.shopping.find(i => i.id === id);
    if(!x) return null;
    x.checked = !x.checked;
    save();
    return x;
  }

  function clearShoppingDone(){
    state.shopping = state.shopping.filter(x => !x.checked);
    save();
  }

  /* ==========================================================================
     MONETRA - catatan uang pribadi
     Struktur state.finance:
       txs      : [{ id, type:'expense'|'income'|'transfer', amount, category,
                     account, toAccount, date:'YYYY-MM-DD', note, createdAt, billId }]
       accounts : [{ id, name, kind:'cash'|'bank'|'ewallet'|'other', initial }]
       budgets  : { kategori: nominal } + '_total' (opsional)
       goals    : [{ id, name, target, deadline, note, createdAt,
                     contributions:[{ id, amount, date, note, createdAt }] }]
       bills    : [{ id, name, amount, category, account, dueDay, active,
                     lastPaidMonth:'YYYY-MM'|'', lastTxId, note, createdAt }]
     ========================================================================== */

  const FIN_ACC_KINDS = ['cash','bank','ewallet','other'];

  function finRound(n){
    const v = Math.round((+n || 0) * 100) / 100;
    return isFinite(v) ? v : 0;
  }
  function finDate(v){
    const s = String(v || '');
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : todayKey();
  }
  function finMonth(v){
    const s = String(v || '');
    return /^\d{4}-\d{2}$/.test(s) ? s : '';
  }

  function defaultFinance(){
    return {
      txs: [],
      accounts: [
        { id:'acc_cash', name:'Tunai', kind:'cash', initial:0 },
        { id:'acc_bank', name:'Bank', kind:'bank', initial:0 },
        { id:'acc_ewallet', name:'E-Wallet', kind:'ewallet', initial:0 },
      ],
      budgets: {},
      goals: [],
      bills: [],
    };
  }

  function normalizeFinAccount(a){
    if(!a || typeof a !== 'object') return null;
    const name = String(a.name || '').trim().slice(0, 40);
    if(!name) return null;
    return {
      id: a.id ? String(a.id) : uid('acc_'),
      name,
      kind: FIN_ACC_KINDS.indexOf(a.kind) >= 0 ? a.kind : 'other',
      initial: finRound(a.initial),
    };
  }

  function normalizeFinAccounts(v){
    const seen = {};
    const list = (Array.isArray(v) ? v : [])
      .map(normalizeFinAccount)
      .filter(Boolean)
      .filter(a => { if(seen[a.id]) return false; seen[a.id] = 1; return true; })
      .slice(0, 30);
    return list.length ? list : defaultFinance().accounts;
  }

  function normalizeFinTx(t, accounts){
    if(!t || typeof t !== 'object') return null;
    const amount = finRound(t.amount);
    if(!(amount > 0)) return null;
    const type = ['expense','income','transfer'].indexOf(t.type) >= 0 ? t.type : 'expense';
    const ids = accounts.map(a => a.id);
    const account = ids.indexOf(t.account) >= 0 ? t.account : ids[0];
    let toAccount = ids.indexOf(t.toAccount) >= 0 ? t.toAccount : (ids[1] || ids[0]);
    if(type === 'transfer'){
      if(toAccount === account) toAccount = ids.find(x => x !== account) || account;
      if(toAccount === account) return null;
    }
    const category = type === 'transfer'
      ? 'transfer'
      : (String(t.category || '').trim().slice(0, 32) || (type === 'income' ? 'lain-in' : 'lain'));
    return {
      id: t.id ? String(t.id) : uid('tx_'),
      type, amount, category,
      account,
      toAccount: type === 'transfer' ? toAccount : null,
      date: finDate(t.date),
      note: String(t.note || '').trim().slice(0, 180),
      createdAt: t.createdAt || new Date().toISOString(),
      billId: t.billId ? String(t.billId) : null,
    };
  }

  function normalizeFinGoal(g){
    if(!g || typeof g !== 'object') return null;
    const name = String(g.name || '').trim().slice(0, 60);
    const target = finRound(g.target);
    if(!name || !(target > 0)) return null;
    const contributions = (Array.isArray(g.contributions) ? g.contributions : [])
      .map(c => {
        if(!c || typeof c !== 'object') return null;
        const amount = finRound(c.amount);
        if(!amount) return null;
        return {
          id: c.id ? String(c.id) : uid('gf_'),
          amount,
          date: finDate(c.date),
          note: String(c.note || '').trim().slice(0, 120),
          createdAt: c.createdAt || new Date().toISOString(),
        };
      })
      .filter(Boolean)
      .slice(-500);
    return {
      id: g.id ? String(g.id) : uid('goal_'),
      name, target,
      deadline: g.deadline && /^\d{4}-\d{2}-\d{2}$/.test(String(g.deadline)) ? String(g.deadline) : '',
      note: String(g.note || '').trim().slice(0, 240),
      createdAt: g.createdAt || new Date().toISOString(),
      contributions,
    };
  }

  function normalizeFinBill(b, accounts){
    if(!b || typeof b !== 'object') return null;
    const name = String(b.name || '').trim().slice(0, 60);
    const amount = finRound(b.amount);
    if(!name || !(amount > 0)) return null;
    const ids = accounts.map(a => a.id);
    return {
      id: b.id ? String(b.id) : uid('bill_'),
      name, amount,
      category: String(b.category || 'tagihan').trim().slice(0, 32) || 'tagihan',
      account: ids.indexOf(b.account) >= 0 ? b.account : ids[0],
      dueDay: Math.max(1, Math.min(31, Math.round(+b.dueDay || 1))),
      active: b.active !== false,
      lastPaidMonth: finMonth(b.lastPaidMonth),
      lastTxId: b.lastTxId ? String(b.lastTxId) : null,
      note: String(b.note || '').trim().slice(0, 160),
      createdAt: b.createdAt || new Date().toISOString(),
    };
  }

  function normalizeFinance(v){
    const src = (v && typeof v === 'object') ? v : {};
    const accounts = normalizeFinAccounts(src.accounts);
    const txs = (Array.isArray(src.txs) ? src.txs : [])
      .map(t => normalizeFinTx(t, accounts))
      .filter(Boolean)
      .slice(-10000);
    const budgets = {};
    const rb = (src.budgets && typeof src.budgets === 'object') ? src.budgets : {};
    Object.keys(rb).forEach(k => {
      if(!(k === '_total' || /^[a-z0-9-]{1,32}$/i.test(k))) return;
      const n = finRound(rb[k]);
      if(n > 0) budgets[k] = n;
    });
    const goals = (Array.isArray(src.goals) ? src.goals : [])
      .map(normalizeFinGoal).filter(Boolean).slice(0, 60);
    const bills = (Array.isArray(src.bills) ? src.bills : [])
      .map(b => normalizeFinBill(b, accounts)).filter(Boolean).slice(0, 100);
    return { txs, accounts, budgets, goals, bills };
  }

  function getFinance(){ return state.finance; }

  /* --- Transaksi --- */
  function addTx(data){
    const x = normalizeFinTx(Object.assign({}, data, { id: uid('tx_'), createdAt: new Date().toISOString() }), state.finance.accounts);
    if(!x) return null;
    state.finance.txs.push(x);
    if(state.finance.txs.length > 10000) state.finance.txs = state.finance.txs.slice(-10000);
    save();
    return x;
  }
  function updateTx(id, patch){
    const i = state.finance.txs.findIndex(x => x.id === id);
    if(i < 0) return null;
    const old = state.finance.txs[i];
    const merged = normalizeFinTx(Object.assign({}, old, patch, { id: old.id, createdAt: old.createdAt, billId: old.billId }), state.finance.accounts);
    if(!merged) return null;
    state.finance.txs[i] = merged;
    save();
    return merged;
  }
  function deleteTx(id){
    const n = state.finance.txs.length;
    state.finance.txs = state.finance.txs.filter(x => x.id !== id);
    if(state.finance.txs.length === n) return false;
    /* Bila transaksi milik tagihan rutin dihapus dari daftar transaksi,
       status lunas tagihan itu ikut dilepas agar bisa dibayar ulang. */
    state.finance.bills.forEach(b => {
      if(b.lastTxId === id){ b.lastPaidMonth = ''; b.lastTxId = null; }
    });
    save();
    return true;
  }

  /* --- Dompet / rekening --- */
  function addAccount(data){
    const accounts = state.finance.accounts;
    if(accounts.length >= 30) return null;
    const a = normalizeFinAccount(Object.assign({}, data, { id: uid('acc_') }));
    if(!a) return null;
    accounts.push(a);
    save();
    return a;
  }
  function updateAccount(id, patch){
    const i = state.finance.accounts.findIndex(a => a.id === id);
    if(i < 0) return null;
    const merged = normalizeFinAccount(Object.assign({}, state.finance.accounts[i], patch, { id }));
    if(!merged) return null;
    state.finance.accounts[i] = merged;
    save();
    return merged;
  }
  function deleteAccount(id){
    const accounts = state.finance.accounts;
    if(accounts.length <= 1 || !accounts.some(a => a.id === id)) return false;
    const other = accounts.find(a => a.id !== id);
    state.finance.accounts = accounts.filter(a => a.id !== id);
    state.finance.txs.forEach(t => {
      if(t.account === id) t.account = other.id;
      if(t.toAccount === id) t.toAccount = other.id;
      if(t.type === 'transfer' && t.toAccount === t.account){
        t.type = 'expense';
        t.category = 'lain';
        t.toAccount = null;
      }
    });
    state.finance.bills.forEach(b => { if(b.account === id) b.account = other.id; });
    save();
    return true;
  }

  /* --- Anggaran --- */
  function setBudgets(obj){
    const clean = {};
    Object.keys(obj || {}).forEach(k => {
      if(!(k === '_total' || /^[a-z0-9-]{1,32}$/i.test(k))) return;
      const n = finRound(obj[k]);
      if(n > 0) clean[k] = n;
    });
    state.finance.budgets = clean;
    save();
    return clean;
  }

  /* --- Target tabungan --- */
  function addGoal(data){
    if(state.finance.goals.length >= 60) return null;
    const g = normalizeFinGoal(Object.assign({}, data, { id: uid('goal_'), createdAt: new Date().toISOString() }));
    if(!g) return null;
    state.finance.goals.push(g);
    save();
    return g;
  }
  function updateGoal(id, patch){
    const i = state.finance.goals.findIndex(g => g.id === id);
    if(i < 0) return null;
    const old = state.finance.goals[i];
    const merged = normalizeFinGoal(Object.assign({}, old, patch, { id: old.id, createdAt: old.createdAt }));
    if(!merged) return null;
    state.finance.goals[i] = merged;
    save();
    return merged;
  }
  function addGoalFund(goalId, amount, date, note){
    const g = state.finance.goals.find(x => x.id === goalId);
    if(!g) return null;
    const amt = finRound(amount);
    if(!amt) return null;
    g.contributions.push({
      id: uid('gf_'), amount: amt, date: finDate(date),
      note: String(note || '').trim().slice(0, 120),
      createdAt: new Date().toISOString(),
    });
    if(g.contributions.length > 500) g.contributions = g.contributions.slice(-500);
    save();
    return g;
  }
  function deleteGoalFund(goalId, contribId){
    const g = state.finance.goals.find(x => x.id === goalId);
    if(!g) return false;
    const n = g.contributions.length;
    g.contributions = g.contributions.filter(c => c.id !== contribId);
    if(g.contributions.length === n) return false;
    save();
    return true;
  }
  function deleteGoal(id){
    state.finance.goals = state.finance.goals.filter(g => g.id !== id);
    save();
  }

  /* --- Tagihan rutin --- */
  function addBill(data){
    if(state.finance.bills.length >= 100) return null;
    const b = normalizeFinBill(Object.assign({}, data, { id: uid('bill_'), createdAt: new Date().toISOString() }), state.finance.accounts);
    if(!b) return null;
    state.finance.bills.push(b);
    save();
    return b;
  }
  function updateBill(id, patch){
    const i = state.finance.bills.findIndex(b => b.id === id);
    if(i < 0) return null;
    const old = state.finance.bills[i];
    const merged = normalizeFinBill(Object.assign({}, old, patch, { id: old.id, createdAt: old.createdAt }), state.finance.accounts);
    if(!merged) return null;
    state.finance.bills[i] = merged;
    save();
    return merged;
  }
  function deleteBill(id){
    state.finance.bills = state.finance.bills.filter(b => b.id !== id);
    save();
  }

  function resetFinance(){
    state.finance = defaultFinance();
    save();
    return state.finance;
  }

  /* ---------- Backup ---------- */

  function markBackup(){
    state.settings.lastBackupAt = new Date().toISOString();
    state.settings.backupSnoozeUntil = null;
    save();
  }
  function exportJSON(){
    return JSON.stringify({
      app: 'SYLA',
      v: 3,
      exportedAt: new Date().toISOString(),
      data: {
        profile: state.profile,
        settings: state.settings,
        days: state.days,
        tasks: state.tasks,
        routines: state.routines,
        expanded: state.expanded,
        fasts: state.fasts,
        cycles: state.cycles,
        cycleLogs: state.cycleLogs,
        ibadah: state.ibadah,
        menus: state.menus,
        customFoods: state.customFoods,
        shopping: state.shopping,
        finance: state.finance,
      },
    }, null, 2);
  }

  function importJSON(text){
    const parsed = JSON.parse(text);
    const d = parsed.data || parsed;
    if(!d || typeof d !== 'object') throw new Error('Format tidak dikenali');
    if(!d.profile && !d.days && !d.tasks) throw new Error('Berkas tidak berisi data aplikasi ini');
    /* Profil setengah jadi (mis. hanya nama & berat) akan membuat layar
       gagal dirender, jadi hanya dipakai bila angka wajibnya lengkap. */
    const prof = d.profile || null;
    if(prof && profileComplete(prof)){
      /* Data yang diimpor selalu menjadi milik perangkat/akun ini,
         bukan lagi mode jelajah. */
      delete prof.guest;
      state.profile = prof;
    } else {
      state.profile = null;
    }
    state.days = d.days || {};
    state.tasks = d.tasks || {};
    state.expanded = d.expanded || {};
    state.routines = Array.isArray(d.routines) ? d.routines.map(normalizeRoutine) : defaultRoutines();
    state.fasts = Array.isArray(d.fasts) ? d.fasts.map(normalizeFast) : migrateFastings(d.days || {});
    state.cycles = Array.isArray(d.cycles) ? d.cycles.map(normalizeCycle).filter(Boolean) : [];
    state.cycleLogs = normalizeCycleLogs(d.cycleLogs);
    state.ibadah = normalizeIbadahAll(d.ibadah);
    state.menus = normalizeMenus(d.menus);
    state.customFoods = normalizeCustomFoods(d.customFoods);
    state.shopping = normalizeShoppingList(d.shopping);
    state.finance = normalizeFinance(d.finance);
    state.settings = Object.assign(state.settings, d.settings || {});
    /* Tema ikut tersalin; nilai yang tidak dikenal dinormalisasi ke 'light'
       oleh getTheme() supaya tampilan tidak pernah rusak. */
    saveNow();
    return true;
  }

  function reset(){
    state.profile = null;
    state.days = {};
    state.tasks = {};
    state.expanded = {};
    state.fasts = [];
    state.cycles = [];
    state.cycleLogs = {};
    state.ibadah = {};
    state.menus = [];
    state.customFoods = [];
    state.shopping = [];
    state.finance = defaultFinance();
    /* mulai bersih, tapi tetap beri contoh rutinitas awal */
    state.routines = defaultRoutines();
    state.settings = { lastTab:'hari' };
    saveNow();
  }

  /* Bersihkan memori tanpa menyentuh penyimpanan (dipakai saat ganti mode
     atau keluar akun, supaya data akun lama tidak menempel di mode tamu). */
  function clearMemory(){
    state.meta = { v: 3 };
    state.profile = null;
    state.days = {};
    state.tasks = {};
    state.expanded = {};
    state.fasts = [];
    state.cycles = [];
    state.cycleLogs = {};
    state.ibadah = {};
    state.menus = [];
    state.customFoods = [];
    state.shopping = [];
    state.finance = defaultFinance();
    state.routines = defaultRoutines();
    state.settings = { lastTab:'hari' };
  }

  /* Hapus penyimpanan mode yang sedang aktif saja. */
  function wipe(){
    try { storage().removeItem(KEY); } catch(_){}
    clearMemory();
  }

  return {
    load, save, saveNow, state,
    setMode, getMode, isGuest, clearMemory, wipe,
    dateKey, todayKey, parseKey, weekday,
    getProfile, hasProfile, setProfile, profileComplete,
    getSettings, setSetting, getTheme,
    getQuran, setQuran, normalizeQuran,
    ensureDay, getDay, getDayOrCreate, updateDay,
    daysInRange, lastNDays, latestWeight, allWeights,
    uid, normalizeTask, normalizeRoutine, defaultRoutines,
    getRoutines, routinesOn, addRoutine, updateRoutine, deleteRoutine, toggleRoutine,
    getTasks, previewTasks, addTask, updateTask, deleteTask, toggleTask, taskCount, sortTasks,
    getFasts, activeFast, startFast, endFast, updateFast, deleteFast, fastHours, fastStats, normalizeFast,
    getCycles, addCycle, updateCycle, deleteCycle, cycleOn, normalizeCycle,
    getCycleLog, getCycleLogs, setCycleLog, deleteCycleLog,
    getIbadah, setIbadah, toggleIbadah, isHaidKey, ibadahStats, ibadahStreak, normalizeIbadah,
    getMenus, addMenu, updateMenu, deleteMenu, touchMenu, normalizeMenu, MENU_SLOTS,
    getCustomFoods, getCustomFood, addCustomFood, updateCustomFood, deleteCustomFood,
    normalizeCustomFood, normalizeCustomFoods,
    getShopping, normalizeShopItem, normalizeShoppingList,
    addShoppingItem, updateShoppingItem, deleteShoppingItem, toggleShoppingItem, clearShoppingDone,
    getFinance, normalizeFinance, resetFinance,
    addTx, updateTx, deleteTx,
    addAccount, updateAccount, deleteAccount,
    setBudgets,
    addGoal, updateGoal, deleteGoal, addGoalFund, deleteGoalFund,
    addBill, updateBill, deleteBill,
    markBackup,
    exportJSON, importJSON, reset,
  };
})();