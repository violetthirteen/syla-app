/* ==========================================================================
   cycle.js — Mesin perhitungan siklus haid "SYLA"

   Prinsip yang dipakai (bukan tebakan, lihat daftar referensi di bawah):

   1. Panjang siklus = jarak hari pertama haid ke hari pertama haid berikutnya.
      Normal 21–35 hari, median 28 hari.
   2. Fase luteal (ovulasi → haid berikutnya) relatif TETAP: 10–16 hari,
      rata-rata 14 hari. Fase folikular yang berubah-ubah.
      Karena itu ovulasi dihitung MUNDUR dari perkiraan haid berikutnya,
      bukan maju dari hari ke-1. Cara "hari ke-14" hanya benar untuk siklus
      28 hari; untuk siklus 35 hari hasilnya meleset 7 hari.
   3. Ovulasi terjadi ~10–12 jam setelah puncak LH. Sel telur hidup ≤24 jam,
      sperma bertahan ~5 hari → jendela subur = 5 hari sebelum s/d 1 hari
      sesudah ovulasi.
   4. Hanya sekitar 2 dari 3 siklus normal yang benar-benar berovulasi.
      Siklus anovulatori lazim pada 2 tahun pertama setelah menarche dan
      menjelang menopause. Jadi semua angka di sini adalah PERKIRAAN.

   Referensi:
   · Reed BF, Carr BR, Feingold KR (2018). "The Normal Menstrual Cycle and
     the Control of Ovulation". Endotext. PMID 25905282.
   · Prior JC (2020). "The menstrual cycle: its biology in the context of
     silent ovulatory disturbances". Routledge Handbook.
   · Tortora G (2017). Principles of Anatomy & Physiology, hlm. 942–946.
   · Wikipedia, "Menstrual cycle" (fase folikular memendek dengan usia:
     ~14 hari pada usia 18–24, ~10 hari pada usia 40–44).
   ========================================================================== */

const Cycle = (function(){
'use strict';

const DAY = 86400000;

/* ---------- Parameter fisiologi ---------- */
const P = {
  defaultLen: 28,      /* median panjang siklus */
  luteal: 14,          /* rata-rata fase luteal (rentang 10–16) */
  lutealMin: 10,
  lutealMax: 16,
  fertileBefore: 5,    /* sperma bertahan ~5 hari */
  fertileAfter: 1,     /* ovum hidup ≤24 jam */
  pmsDays: 5,          /* jendela PMS: 5 hari terakhir sebelum haid */
  normalMin: 21,
  normalMax: 35,
  defaultBleed: 5,     /* lama haid rata-rata */
  maxBleed: 10,
  minLen: 15,          /* batas data yang masih masuk akal */
  maxLen: 60,
};

/* ---------- Meta tiap fase (dipakai UI) ---------- */
const PHASES = {
  menstruasi: {
    name: 'Menstruasi', short: 'Haid', tone: 'red',
    color: '#c2606f', soft: '#fae5ea',
    what: 'Estrogen dan progesteron berada di titik terendah. Dinding rahim meluruh dan keluar sebagai darah haid.',
    feel: 'Kram perut, kadang menjalar ke punggung dan paha. Biasanya paling terasa di 1–3 hari pertama.',
    signs: 'Darah haid itu sendiri. Suhu tubuh basal tetap rendah. Lendir serviks biasanya tidak terlihat.',
    do: 'Perbanyak makanan kaya zat besi (hati, daging, bayam, kacang) dan air putih. Jalan kaki ringan justru membantu meredakan kram.',
  },
  folikular: {
    name: 'Folikular', short: 'Folikular', tone: 'teal',
    color: '#5aa39b', soft: '#e5f4f2',
    what: 'FSH merangsang beberapa folikel di ovarium. Satu folikel dominan tumbuh sambil memproduksi estrogen, dan dinding rahim menebal lagi.',
    feel: 'Energi dan mood biasanya paling stabil di fase ini. Tubuh sedang membangun, bukan membongkar.',
    signs: 'Lendir serviks mulai ada, awalnya lengket lalu makin cair. Suhu basal masih rendah dan datar.',
    do: 'Waktu terbaik untuk latihan beban atau intensitas tinggi — pemulihan dan tenaga sedang bagus.',
  },
  ovulasi: {
    name: 'Ovulasi', short: 'Ovulasi', tone: 'pink',
    color: '#5368c9', soft: '#e6eafb',
    what: 'LH melonjak, folikel pecah dan melepas sel telur sekitar 10–12 jam setelah puncak LH. Ini satu-satunya momen sel telur bisa dibuahi.',
    feel: 'Sebagian perempuan merasa nyeri ringan di satu sisi perut (mittelschmerz) dan lendir serviks seperti putih telur.',
    signs: 'Lendir bening, licin, dan melar seperti putih telur — tanda paling berguna. Suhu basal naik sekitar 0,3 °C setelah ovulasi, tapi baru terlihat keesokan harinya.',
    do: 'Lendir bening seperti putih telur adalah tanda masa subur sedang dekat — bukan patokan pasti ovulasi sudah terjadi.',
  },
  luteal: {
    name: 'Luteal', short: 'Luteal', tone: 'violet',
    color: '#a97fc4', soft: '#f5ecfa',
    what: 'Korpus luteum memproduksi progesteron. Suhu tubuh basal naik sedikit dan dinding rahim disiapkan untuk kemungkinan implantasi.',
    feel: 'Nafsu makan sering meningkat, badan terasa lebih hangat, dan mudah lelah. Ini efek hormon, bukan kurang disiplin.',
    signs: 'Suhu basal tetap tinggi dan datar. Lendir mengering dan mengental. Kulit bisa lebih berminyak.',
    do: 'Timbangan bisa naik 0,5–1,5 kg karena retensi air — itu bukan lemak. Jangan panik dan jangan memotong kalori drastis.',
  },
  pms: {
    name: 'PMS', short: 'PMS', tone: 'amber',
    color: '#d98a5a', soft: '#fde9df',
    what: 'Estrogen dan progesteron turun tajam menjelang haid. Penurunan inilah yang memicu gejala fisik dan mood.',
    feel: 'Mood naik-turun, payudara nyeri, kembung, dan mudah tersinggung. Dialami banyak orang — bukan kelemahan.',
    signs: 'Suhu basal turun lagi saat progesteron habis. Lendir kering. Kembung dan payudara terasa lebih penuh.',
    do: 'Kurangi garam dan kafein, tidur cukup, dan jalan kaki 10 menit. Kalau gejalanya mengganggu hidup sehari-hari, itu layak dibicarakan dengan dokter.',
  },
};

/* ---------- Util tanggal (aman terhadap DST & zona waktu) ---------- */

function pad(n){ return String(n).padStart(2, '0'); }
function isKey(k){ return /^\d{4}-\d{2}-\d{2}$/.test(String(k || '')); }
function fromParts(k){
  const [y, m, d] = String(k).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
function keyOf(ms){
  const d = new Date(ms);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}
function addDays(k, n){ return keyOf(fromParts(k) + n * DAY); }
function daysBetween(a, b){ return Math.round((fromParts(b) - fromParts(a)) / DAY); }
function todayKeyLocal(){
  const d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function cl(v, a, b){ return Math.max(a, Math.min(b, v)); }

/* ---------- Normalisasi & urutan ---------- */

function normalize(c){
  if(!c || !isKey(c.startKey)) return null;
  const startKey = c.startKey;
  let endKey = isKey(c.endKey) ? c.endKey : null;
  if(endKey && fromParts(endKey) < fromParts(startKey)) endKey = startKey;
  /* batas wajar: haid 1–10 hari */
  if(endKey){
    const span = daysBetween(startKey, endKey) + 1;
    if(span > P.maxBleed) endKey = addDays(startKey, P.maxBleed - 1);
  }
  return {
    id: c.id || ('c_' + startKey),
    startKey,
    endKey,
    flow: ['ringan', 'sedang', 'deras'].indexOf(c.flow) >= 0 ? c.flow : 'sedang',
    note: String(c.note || '').slice(0, 200),
  };
}

/* Urutkan naik, buang duplikat tanggal mulai, dan buang yang mustahil. */
function sorted(cycles){
  const seen = {};
  const out = [];
  (Array.isArray(cycles) ? cycles : []).forEach(c => {
    const n = normalize(c);
    if(!n) return;
    if(seen[n.startKey]) return;
    seen[n.startKey] = 1;
    out.push(n);
  });
  out.sort((a, b) => fromParts(a.startKey) - fromParts(b.startKey));
  return out;
}

/* Lama haid sebuah siklus.
   · Sudah ditutup (ada endKey) → pakai itu, dibatasi maksimal 10 hari.
   · Belum ditutup & siklus ini masih berjalan (mulai ≤ 10 hari lalu) →
     hitung sampai hari ini, karena perdarahan mungkin masih berlangsung.
   · Belum ditutup tapi sudah lama → anggap selesai di lama haid rata-rata,
     karena pengguna hanya lupa menekan "selesai". Tanpa aturan ini, haid
     lama-lama tampak 10 hari dan menelan fase folikular. */
function bleedEnd(c, today){
  if(!c) return null;
  if(c.endKey) return c.endKey;
  const t = today || todayKeyLocal();
  const run = daysBetween(c.startKey, t);
  /* Haid yang belum ditutup memakai perkiraan 5 hari. Bila hari ini masih
     berada di dalam rentang wajar haid (≤10 hari), ikutkan sampai hari ini
     supaya kalender tidak menandai haid yang masih berjalan sebagai selesai. */
  let len = P.defaultBleed;
  if(run >= 0 && run < P.maxBleed) len = Math.max(P.defaultBleed, run + 1);
  return addDays(c.startKey, cl(len, 1, P.maxBleed) - 1);
}

function bleedOf(c, today){
  if(!c) return P.defaultBleed;
  const end = bleedEnd(c, today);
  return cl(daysBetween(c.startKey, end) + 1, 1, P.maxBleed);
}

function isBleedDay(c, key, today){
  if(!c || !isKey(key) || key < c.startKey) return false;
  return key <= bleedEnd(c, today);
}

/* ---------- Statistik ---------- */

function median(arr){
  if(!arr.length) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function stats(cycles){
  const list = sorted(cycles);
  const lens = [];
  for(let i = 1; i < list.length; i++){
    const d = daysBetween(list[i - 1].startKey, list[i].startKey);
    /* siklus < 15 hari hampir pasti salah catat; > 60 hari bukan siklus biasa */
    if(d >= P.minLen && d <= P.maxLen) lens.push(d);
  }
  const recent = lens.slice(-6);

  const mean = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : P.defaultLen;
  const med = recent.length ? median(recent) : P.defaultLen;
  /* Median dipakai bila sudah ada ≥3 data: lebih tahan terhadap satu siklus
     yang kebetulan panjang/pendek dibanding rata-rata biasa. */
  const typical = Math.round(recent.length >= 3 ? med : mean) || P.defaultLen;

  let sd = 0;
  if(recent.length >= 2){
    const m = mean;
    sd = Math.sqrt(recent.reduce((a, b) => a + (b - m) * (b - m), 0) / recent.length);
  }

  const inRange = lens.filter(d => d >= P.normalMin && d <= P.normalMax);
  const outside = lens.length - inRange.length;

  let regular;
  if(recent.length < 2) regular = { label: 'Belum cukup data', tone: 'blue' };
  else if(sd <= 2) regular = { label: 'Sangat teratur', tone: 'green' };
  else if(sd <= 4.5) regular = { label: 'Cukup teratur', tone: 'green' };
  else if(sd <= 7) regular = { label: 'Cenderung tidak teratur', tone: 'amber' };
  else regular = { label: 'Tidak teratur', tone: 'red' };

  const n = lens.length;
  let confidence;
  if(n === 0) confidence = { level: 0, label: 'Perkiraan awal', tone: 'blue', note: 'Belum ada satu pun siklus utuh yang terukur. Prediksi memakai panjang siklus rata-rata 28 hari.' };
  else if(n <= 2) confidence = { level: 1, label: 'Rendah', tone: 'amber', note: 'Baru ' + n + ' panjang siklus terukur. Catat 2–3 siklus lagi supaya prediksi makin tajam.' };
  else if(n <= 5) confidence = { level: 2, label: 'Sedang', tone: 'green', note: n + ' siklus sudah terukur. Prediksi cukup bisa dipegang, tapi tetap perkiraan.' };
  else confidence = { level: 3, label: 'Tinggi', tone: 'green', note: n + ' siklus sudah terukur. Pola siklusmu terbaca cukup jelas.' };

  return {
    list, lens, recent, mean, median: med, typical, sd,
    min: lens.length ? Math.min.apply(null, lens) : null,
    max: lens.length ? Math.max.apply(null, lens) : null,
    count: list.length,
    measured: n,
    outside,
    regular, confidence,
  };
}

/* ---------- Fase pada satu tanggal ---------- */

/* Bangun objek fase dari satu titik awal siklus. */
function build(startKey, cycleLen, bleedDays, recorded, k, openBleed){
  if(!(cycleLen >= P.minLen && cycleLen <= 90)) cycleLen = P.defaultLen;
  const bleed = cl(bleedDays || P.defaultBleed, 1, Math.min(P.maxBleed, cycleLen - 2));
  /* Ovulasi = haid berikutnya − 14 hari. Inilah inti perhitungannya. */
  const ovDay = Math.max(bleed + 1, cycleLen - P.luteal);
  const dayNo = daysBetween(startKey, k) + 1;
  const late = Math.max(0, dayNo - cycleLen - 1);

  const fertileFrom = Math.max(1, ovDay - P.fertileBefore);
  const fertileTo = Math.min(cycleLen, ovDay + P.fertileAfter);
  const pmsFrom = Math.max(1, cycleLen - P.pmsDays + 1);

  let phase;
  if(dayNo <= bleed) phase = 'menstruasi';
  else if(dayNo < ovDay) phase = 'folikular';
  else if(dayNo <= ovDay + 1) phase = 'ovulasi';
  else phase = 'luteal';

  /* Di dalam luteal, 5 hari terakhir ditandai sebagai jendela PMS. */
  const inPms = dayNo >= pmsFrom && dayNo <= cycleLen;
  const inFertile = dayNo >= fertileFrom && dayNo <= fertileTo;

  return {
    startKey,
    nextKey: addDays(startKey, cycleLen),
    cycleLen,
    bleedDays: bleed,
    dayNo,
    late,
    phase,
    inPms,
    inFertile,
    ovDay,
    ovKey: addDays(startKey, ovDay - 1),
    fertileFrom: addDays(startKey, fertileFrom - 1),
    fertileTo: addDays(startKey, fertileTo - 1),
    pmsFrom: addDays(startKey, pmsFrom - 1),
    pmsTo: addDays(startKey, cycleLen - 1),
    /* Jarak ke hari pertama haid berikutnya. Hari ini = hari ke-N, jadi
       haid berikutnya mulai N+1 → jaraknya cycleLen - dayNo + 1. */
    daysToNext: cycleLen - dayNo + 1,
    daysToOv: ovDay - dayNo,
    progress: cl(dayNo / cycleLen, 0, 1),
    recorded: !!recorded,
    /* true bila siklus ini belum punya tanggal terakhir haid (masih berjalan). */
    openBleed: !!openBleed,
    /* Berapa hari sudah lewat dari perkiraan mulai haid berikutnya.
       0 = belum lewat. Dipakai UI untuk jujur bilang "perkiraan lewat".
       Perkiraan haid berikutnya jatuh pada hari ke-(cycleLen+1), jadi pada
       hari itu belum dihitung terlambat; keesokan harinya baru "1 hari". */
    lateDays: Math.max(0, dayNo - cycleLen - 1),
    dateKey: k,
  };
}

/* Fase untuk tanggal apa pun — termasuk beberapa siklus ke depan.
   Tanggal sebelum siklus pertama yang tercatat mengembalikan null.

   Aturan:
   · Tanggal di dalam siklus yang sudah tercatat → pakai panjang sebenarnya.
   · Tanggal setelah siklus terakhir → diproyeksikan maju memakai panjang khas,
     dan ditandai `predicted`. Ini yang membuat kalender masa depan tetap
     menampilkan perkiraan fase, bukan "luteal abadi".
   · Untuk "hari ini" dipakai Cycle.now() yang lebih jujur soal keterlambatan. */
function phaseAt(k, cycles){
  const list = sorted(cycles);
  if(!list.length || !isKey(k)) return null;
  const st = stats(list);
  const t = fromParts(k);
  const first = fromParts(list[0].startKey);
  if(t < first) return null;

  const last = list[list.length - 1];
  const lastStart = fromParts(last.startKey);

  if(t <= lastStart){
    let idx = 0;
    for(let i = 0; i < list.length; i++){
      if(fromParts(list[i].startKey) <= t) idx = i;
      else break;
    }
    const cur = list[idx];
    if(idx + 1 < list.length){
      const len = daysBetween(cur.startKey, list[idx + 1].startKey);
      return build(cur.startKey, len, bleedOf(cur), true, k, !cur.endKey);
    }
    /* Tanggal di dalam siklus terakhir yang tercatat: panjangnya belum pasti,
       jadi pakai panjang khas. */
    return build(cur.startKey, st.typical, bleedOf(cur), true, k, !cur.endKey);
  }

  /* Proyeksi maju. Siklus ke-0 = siklus terakhir yang tercatat (bila tanggalnya
     masih di dalam jendela siklus itu), siklus ke-n = ramalan berikutnya. */
  const dayNo = daysBetween(last.startKey, k) + 1;
  const n = Math.floor((dayNo - 1) / st.typical);
  const startKey = addDays(last.startKey, n * st.typical);
  const p = build(startKey, st.typical, bleedOf(last), n === 0, k, n === 0 && !last.endKey);
  p.predicted = n > 0;
  return p;
}

/* Kondisi "hari ini" yang jujur.
   phaseAt() sengaja memproyeksikan maju supaya kalender masa depan punya
   perkiraan fase. Tapi untuk HARI INI, aplikasi tidak boleh berpura-pura
   tahu bahwa siklus baru sudah dimulai hanya karena tanggalnya sudah lewat.
   Jadi bila perkiraan haid sudah lewat dan belum ada catatan baru, kita
   tetap tampilkan siklus terakhir sebagai "terlambat N hari". */
function now(cycles, today){
  const list = sorted(cycles);
  if(!list.length) return null;
  const st = stats(list);
  const k = today || todayKeyLocal();
  if(!isKey(k)) return null;
  if(fromParts(k) < fromParts(list[0].startKey)) return null;

  const last = list[list.length - 1];
  const dayNo = daysBetween(last.startKey, k) + 1;
  if(dayNo < 1) return null;

  /* Hari ke-(typical+1) adalah tanggal perkiraan haid berikutnya: belum
     terlambat, hanya "diharapkan hari ini". build() memberi lateDays 0 di situ. */
  if(dayNo <= st.typical + 1){
    return build(last.startKey, st.typical, bleedOf(last), true, k, !last.endKey);
  }

  /* Lewat perkiraan tapi belum dicatat. Batas 60 hari: lebih dari itu
     kemungkinan pengguna memang berhenti mencatat, jadi proyeksikan ulang
     daripada menampilkan "terlambat 200 hari". */
  if(dayNo <= st.typical + 60){
    const p = build(last.startKey, st.typical, bleedOf(last), true, k, !last.endKey);
    /* build() sudah menghitung lateDays (1 pada hari setelah perkiraan). */
    p.daysToNext = 1;
    p.predicted = false;
    return p;
  }
  return phaseAt(k, list);
}

/* Fase untuk satu sel kalender, dengan aturan yang sama seperti now():
   tanggal yang sudah lewat memakai data jujur (bisa "terlambat"), tanggal
   ke depan memakai proyeksi. `late` menandai sel di jendela terlambat. */
function calendarAt(k, cycles, today){
  const t = today || todayKeyLocal();
  if(k <= t) return now(cycles, k);
  return phaseAt(k, cycles);
}

/* ---------- Pembagian zona untuk peta siklus ---------- */

function zones(p){
  if(!p) return [];
  const L = p.cycleLen, b = p.bleedDays, ov = p.ovDay, pms = L - P.pmsDays + 1;
  const out = [];

  out.push({ id: 'menstruasi', from: 1, to: Math.min(b, L) });

  const fFrom = b + 1, fTo = Math.min(ov - 1, L);
  if(fTo >= fFrom) out.push({ id: 'folikular', from: fFrom, to: fTo });

  const oFrom = Math.max(fFrom, ov), oTo = Math.min(ov + 1, L);
  if(oTo >= oFrom) out.push({ id: 'ovulasi', from: oFrom, to: oTo });

  const lFrom = oTo + 1, lTo = Math.min(pms - 1, L);
  if(lTo >= lFrom) out.push({ id: 'luteal', from: lFrom, to: lTo });

  const pFrom = Math.max(lFrom, pms), pTo = L;
  if(pTo >= pFrom) out.push({ id: 'pms', from: pFrom, to: pTo });

  return out;
}

/* ---------- Ramalan beberapa siklus ke depan ----------

   Ramalan selalu dimulai dari perkiraan haid yang BELUM lewat, supaya tidak
   ada tanggal lampau di daftar "3 siklus ke depan". Bila perkiraan sudah
   terlambat, item pertama memakai tanggal hari ini dan ditandai `overdue`. */
function forecast(cycles, n, today){
  const list = sorted(cycles);
  const st = stats(list);
  if(!list.length) return { st, items: [] };
  const last = list[list.length - 1];
  const t = today || todayKeyLocal();
  const items = [];
  const bleed = bleedOf(last, t);
  const ovDay = Math.max(bleed + 1, st.typical - P.luteal);
  const L = st.typical;

  /* Perkiraan haid berikutnya menurut pola. */
  const dueKey = addDays(last.startKey, L);
  const overdue = daysBetween(dueKey, t) > 0;

  /* Cari indeks siklus pertama yang perkiraan haidnya belum lewat. */
  let k = 1;
  while(k < 400 && addDays(last.startKey, L * k) < t) k++;
  const nextSchedKey = addDays(last.startKey, L * k);

  /* Bila sudah terlambat, tampilkan satu item "seharusnya sudah mulai"
     pada hari ini, lalu lanjutkan dengan jadwal berikutnya. Item ini tidak
     memakan slot jadwal, supaya tanggal siklus berikutnya tidak bergeser.
     Bila jadwal berikutnya hanya tinggal ≤2 hari lagi, item ini dilewati
     agar dua entri bertanggal nyaris sama tidak membingungkan. */
  const showOverdue = overdue && daysBetween(t, nextSchedKey) > 2;
  if(showOverdue){
    const ovKey = addDays(t, ovDay - 1);
    const pmsFrom = addDays(t, -P.pmsDays);
    items.push({
      index: 0,
      startKey: t,
      endKey: addDays(t, bleed - 1),
      cycleLen: L,
      ovKey,
      fertileFrom: addDays(ovKey, -P.fertileBefore),
      fertileTo: addDays(ovKey, P.fertileAfter),
      pmsFrom,
      pmsTo: addDays(t, -1),
      pmsPassed: pmsFrom < t,
      overdue: true,
    });
  }

  const want = Math.max(1, (n || 3) - items.length);
  for(let i = 0; i < want; i++){
    const idx = k + i;
    const startKey = addDays(last.startKey, L * idx);
    const ovKey = addDays(startKey, ovDay - 1);
    const pmsFrom = addDays(startKey, -P.pmsDays);
    items.push({
      index: idx,
      startKey,
      endKey: addDays(startKey, bleed - 1),
      cycleLen: L,
      ovKey,
      fertileFrom: addDays(ovKey, -P.fertileBefore),
      fertileTo: addDays(ovKey, P.fertileAfter),
      pmsFrom,
      pmsTo: addDays(startKey, -1),
      pmsPassed: pmsFrom < t,
      overdue: false,
    });
  }
  return { st, items, overdue, dueKey };
}
/* ---------- Kurva hormon (skema, bukan hasil tes) ---------- */

function gauss(x, mu, sigma){
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
}

function curves(p, steps){
  const L = (p && p.cycleLen) || P.defaultLen;
  const ovDay = (p && p.ovDay) || Math.max(1, L - P.luteal);
  const ox = cl((ovDay - 1) / L, 0.1, 0.85);
  const N = steps || 72;
  const est = [], prog = [];
  for(let i = 0; i <= N; i++){
    const x = i / N;
    const e = 0.10 + 0.95 * gauss(x, ox - 0.055, 0.075) + 0.34 * gauss(x, ox + 0.24, 0.10);
    const pr = 0.04 + 0.96 * gauss(x, ox + 0.27, 0.105);
    est.push([x, cl(e, 0, 1)]);
    prog.push([x, cl(pr, 0, 1)]);
  }
  return { est, prog, ovX: ox };
}

/* ---------- Pola pribadi: gejala mana muncul di fase mana ---------- */

/* logs: { 'YYYY-MM-DD': { mood, energy, symptoms:[...] } }
   Hasil: untuk tiap gejala, fase tersering + jumlahnya. */
function pattern(logs, cycles){
  const list = sorted(cycles);
  if(!list.length) return { rows: [], mood: [], total: 0 };
  const bySym = {};
  const moodByPhase = {};
  let total = 0;

  Object.keys(logs || {}).forEach(k => {
    const log = logs[k];
    if(!log) return;
    const p = phaseAt(k, list);
    if(!p) return;
    /* PMS dipisah dari luteal supaya "masa badmood" terlihat sendiri */
    const zone = p.phase === 'luteal' && p.inPms ? 'pms' : p.phase;
    total++;
    (log.symptoms || []).forEach(s => {
      bySym[s] = bySym[s] || {};
      bySym[s][zone] = (bySym[s][zone] || 0) + 1;
    });
    if(log.mood){
      moodByPhase[zone] = moodByPhase[zone] || [];
      moodByPhase[zone].push(+log.mood);
    }
  });

  const rows = Object.keys(bySym).map(sym => {
    let best = null;
    Object.keys(bySym[sym]).forEach(z => {
      const n = bySym[sym][z];
      if(!best || n > best.n) best = { zone: z, n };
    });
    const totalSym = Object.keys(bySym[sym]).reduce((a, z) => a + bySym[sym][z], 0);
    return { sym, zone: best ? best.zone : null, n: best ? best.n : 0, total: totalSym };
  }).sort((a, b) => b.total - a.total || b.n - a.n);

  const mood = Object.keys(moodByPhase).map(z => {
    const arr = moodByPhase[z];
    return { zone: z, avg: arr.reduce((a, b) => a + b, 0) / arr.length, n: arr.length };
  }).sort((a, b) => a.avg - b.avg);

  return { rows, mood, total };
}

/* ---------- Ekspor ---------- */

return {
  P, PHASES,
  normalize, sorted, stats, phaseAt, now, calendarAt, zones, forecast, curves, pattern,
  bleedOf, bleedEnd, isBleedDay, median,
  addDays, daysBetween, keyOf, fromParts, isKey, todayKeyLocal,
};
})();
