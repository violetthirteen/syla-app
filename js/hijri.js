/* ==========================================================================
   hijri.js — Kalender Hijriah, hari besar Islam, dan panduan ibadah.

   Perhitungan memakai kalender Hijriah aritmetik (siklus 30 tahun), metode
   yang sama dengan "Calendrical Calculations" (Reingold & Dershowitz).
   Hasilnya deterministik dan bisa dihitung tanpa internet.

   PENTING — kejujuran data:
   Kalender aritmetik bisa berselisih ±1 hari dari tanggal yang diumumkan
   pemerintah (Kemenag) atau Arab Saudi, karena penentuan resmi memakai
   rukyat (pengamatan hilal) yang bergantung cuaca & kriteria masing-masing
   negara. Karena itu ada setelan `offset` ±2 hari supaya pengguna bisa
   menyamakan dengan pengumuman resmi di daerahnya.

   Modul murni hitungan, tanpa DOM.
   ========================================================================== */

(function(){
'use strict';

/* JD pada 0h, 1 Muharram 1 H (16 Juli 622 M, kalender Julian). */
const EPOCH = 1948439.5;

const MONTHS = [
  'Muharram', 'Safar', "Rabi'ul Awal", "Rabi'ul Akhir",
  'Jumadil Awal', 'Jumadil Akhir', 'Rajab', "Sya'ban",
  'Ramadhan', 'Syawal', "Dzulqa'dah", 'Dzulhijjah',
];

/* Nama Arab (untuk tampilan kalender) */
const MONTHS_AR = [
  'مُحَرَّم', 'صَفَر', 'رَبِيع الأَوَّل', 'رَبِيع الآخِر',
  'جُمَادَى الأُولَى', 'جُمَادَى الآخِرَة', 'رَجَب', 'شَعْبَان',
  'رَمَضَان', 'شَوَّال', 'ذُو القَعْدَة', 'ذُو الحِجَّة',
];

const DAYS = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];

/* ---------- Konversi ---------- */

function pad(n){ return String(n).padStart(2, '0'); }

/* Gregorian (y, m 1-12, d) → Julian Day (0h) */
function toJD(y, m, d){
  if(m <= 2){ y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

/* Julian Day → Gregorian { y, m, d } */
function fromJD(jd){
  const z = Math.floor(jd + 0.5);
  let a = z;
  if(z >= 2299161){
    const alpha = Math.floor((z - 1867216.25) / 36524.25);
    a = z + 1 + alpha - Math.floor(alpha / 4);
  }
  const b = a + 1524;
  const c = Math.floor((b - 122.1) / 365.25);
  const d = Math.floor(365.25 * c);
  const e = Math.floor((b - d) / 30.6001);
  const day = b - d - Math.floor(30.6001 * e);
  const month = e < 14 ? e - 1 : e - 13;
  const year = month > 2 ? c - 4716 : c - 4715;
  return { y: year, m: month, d: day };
}

/* Hijriah → Julian Day */
function hijriToJD(hy, hm, hd){
  return hd + Math.ceil(29.5 * (hm - 1)) + (hy - 1) * 354 +
    Math.floor((3 + 11 * hy) / 30) + EPOCH - 1;
}

/* Julian Day → Hijriah */
function jdToHijri(jd){
  const j = Math.floor(jd) + 0.5;
  const hy = Math.floor((30 * (j - EPOCH) + 10646) / 10631);
  let hm = Math.min(12, Math.ceil((j - (29 + hijriToJD(hy, 1, 1))) / 29.5) + 1);
  if(hm < 1) hm = 1;
  const hd = Math.round(j - hijriToJD(hy, hm, 1) + 1);
  return { y: hy, m: hm, d: hd };
}

/* Panjang bulan Hijriah (29 atau 30) */
function monthLength(hy, hm){
  return Math.round(hijriToJD(hy, hm + 1, 1) - hijriToJD(hy, hm, 1));
}

/* 'YYYY-MM-DD' → { hy, hm, hd, ... } */
function fromKey(key, offset){
  const [y, m, d] = String(key).split('-').map(Number);
  const off = offset || 0;
  const jd = toJD(y, m, d) + off;
  const h = jdToHijri(jd);
  return {
    y: h.y, m: h.m, d: h.d,
    monthName: MONTHS[h.m - 1],
    monthAr: MONTHS_AR[h.m - 1],
    length: monthLength(h.y, h.m),
    key,
  };
}

/* Hari ini menurut jam lokal perangkat */
function todayKeyLocal(){
  const n = new Date();
  return n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate());
}

function keyOfJD(jd){
  const g = fromJD(jd);
  return g.y + '-' + pad(g.m) + '-' + pad(g.d);
}

function fmtHijri(h, withYear){
  if(!h) return '';
  return h.d + ' ' + h.monthName + (withYear === false ? '' : ' ' + h.y + ' H');
}

function fmtHijriShort(h){
  if(!h) return '';
  return h.d + ' ' + h.monthName;
}

/* ---------- Hari besar & keutamaan ---------- */

/* `m` = bulan Hijriah, `d` = tanggal. `tone` untuk warna badge.
   `fast` = jenis puasa yang dianjurkan pada hari itu. */
const EVENTS = [
  { m:1,  d:1,  name:'Tahun Baru Hijriah',          tone:'grape', note:'Awal tahun baru Islam. Waktu yang baik untuk muhasabah dan menetapkan niat setahun ke depan.', fast:null },
  { m:1,  d:9,  name:'Puasa Tasu\u2019a',           tone:'teal',  note:'Puasa 9 Muharram, mendahului Asyura. Dianjurkan agar berbeda dari kebiasaan ahli kitab.', fast:'sunnah' },
  { m:1,  d:10, name:'Puasa Asyura',                tone:'teal',  note:'Puasa 10 Muharram. Menghapus dosa setahun yang lalu (HR Muslim). Termasuk hari paling utama untuk puasa sunnah setelah Ramadhan.', fast:'sunnah' },
  { m:2,  d:null, name:'Bulan Safar',               tone:'blue',  note:'Bulan kedua Hijriah. Tidak ada hari sial di dalam Islam — semua takdir baik dan buruk datang dari Allah.', fast:null },
  { m:3,  d:12, name:'Maulid Nabi Muhammad \uFDFA', tone:'pink',  note:'Peringatan kelahiran Rasulullah. Isi dengan membaca sirah, memperbanyak sholawat, dan meneladani akhlaknya.', fast:null },
  { m:7,  d:1,  name:'Awal Bulan Rajab',            tone:'violet',note:'Rajab termasuk bulan haram (mulia). Perbanyak istighfar, puasa sunnah, dan tinggalkan maksiat.', fast:null },
  { m:7,  d:27, name:'Isra\u2019 Mi\u2019raj',      tone:'violet',note:'Perjalanan malam Nabi ke Sidratul Muntaha, saat perintah sholat lima waktu diturunkan. Perbanyak sholat malam.', fast:null },
  { m:8,  d:1,  name:'Awal Bulan Sya\u2019ban',     tone:'violet',note:'Bulan yang sering dilupakan orang. Nabi memperbanyak puasa di bulan ini sebagai persiapan Ramadhan.', fast:null },
  { m:8,  d:15, name:'Nisfu Sya\u2019ban',          tone:'violet',note:'Malam pertengahan Sya\u2019ban. Perbanyak doa, istighfar, dan sholat malam.', fast:'sunnah' },
  { m:9,  d:1,  name:'Awal Ramadhan',               tone:'teal',  note:'Bulan puasa wajib. Perbanyak tilawah Al-Qur\u2019an, tarawih, dan sedekah. Puncak latihan menahan diri sebulan penuh.', fast:'wajib' },
  { m:9,  d:17, name:'Nuzulul Qur\u2019an',         tone:'teal',  note:'Turunnya Al-Qur\u2019an pertama kali kepada Nabi. Perbanyak tilawah dan tadabbur hari ini.', fast:'wajib' },
  { m:9,  d:21, name:'Awal 10 Malam Terakhir',      tone:'teal',  note:'Sepuluh malam terakhir Ramadhan — malam paling berharga. Perbanyak i\u2019tikaf dan doa, cari Lailatul Qadar.', fast:'wajib' },
  { m:9,  d:27, name:'Malam Lailatul Qadar (dugaan)', tone:'teal',note:'Malam yang lebih baik dari seribu bulan. Perbanyak doa: \u201CAllahumma innaka \u2018afuwwun tuhibbul \u2018afwa fa\u2019fu \u2018anni.\u201D', fast:'wajib' },
  { m:10, d:1,  name:'Idul Fitri',                  tone:'pink',  note:'Hari raya setelah Ramadhan. Sholat Id, saling memaafkan, dan berbagi. Ingat puasa 6 hari Syawal yang sangat dianjurkan.', fast:null },
  { m:10, d:null, name:'Bulan Syawal (puasa 6 hari)', tone:'teal',note:'Puasa 6 hari di bulan Syawal — boleh berurutan atau terpisah. Pahalanya seperti puasa setahun penuh (HR Muslim).', fast:'sunnah' },
  { m:12, d:1,  name:'Awal Dzulhijjah',             tone:'amber', note:'Sepuluh hari pertama Dzulhijjah adalah hari-hari paling dicintai Allah untuk beramal. Perbanyak takbir, puasa, dan sedekah.', fast:null },
  { m:12, d:9,  name:'Hari Arafah',                 tone:'amber', note:'Puasa Arafah menghapus dosa setahun lalu & setahun akan datang (HR Muslim). Paling utama bagi yang tidak berhaji.', fast:'sunnah' },
  { m:12, d:10, name:'Idul Adha',                   tone:'pink',  note:'Hari raya kurban. Sholat Id, takbir, dan berbagi daging kurban. Dilarang puasa hari ini.', fast:'haram' },
  { m:12, d:11, name:'Hari Tasyrik (11\u201313)',   tone:'amber', note:'Hari makan, minum, dan dzikir. Dilarang berpuasa pada 11, 12, dan 13 Dzulhijjah.', fast:'haram' },
];

/* Keutamaan tiap bulan (tampil di kartu bulan) */
const MONTH_INFO = {
  1:  'Bulan Muharram disebut \u201Cbulan Allah\u201D. Puasa paling utama setelah Ramadhan adalah puasa di bulan ini.',
  2:  'Bulan Safar. Islam menolak keyakinan sial pada bulan tertentu — yang menentukan hanyalah takwa.',
  3:  'Bulan kelahiran Nabi. Perbanyak sholawat dan pelajari sirahnya.',
  4:  'Bulan Rabi\u2019ul Akhir. Waktu yang tenang untuk memperbaiki kualitas ibadah harian.',
  5:  'Jumadil Awal. Bulan biasa yang tetap bernilai bila diisi istiqamah.',
  6:  'Jumadil Akhir. Persiapan menuju bulan-bulan mulia Rajab dan Sya\u2019ban.',
  7:  'Rajab — bulan haram, bulan menanam. Perbanyak istighfar dan puasa sunnah sebelum Ramadhan.',
  8:  'Sya\u2019ban — bulan yang sering dilupakan. Nabi memperbanyak puasa di sini sebagai latihan.',
  9:  'Ramadhan — bulan Al-Qur\u2019an, bulan puasa wajib. Bulan paling istimewa dalam setahun.',
  10: 'Syawal — bulan peningkatan. Puasa 6 hari Syawal menyempurnakan pahala puasa setahun.',
  11: 'Dzulqa\u2019dah — bulan persiapan haji, salah satu bulan haram yang dimuliakan.',
  12: 'Dzulhijjah — bulan haji dan kurban. Sepuluh hari pertamanya adalah hari amal terbaik.',
};

/* Event yang jatuh tepat pada satu tanggal Hijriah */
function eventsOn(hy, hm, hd){
  return EVENTS.filter(e => e.m === hm && e.d === hd);
}

/* Event yang akan datang dalam N hari ke depan (mulai hari ini).
   return [{ key, hijri, events:[...], inDays }] */
function upcoming(offset, days, fromKey){
  const startKey = fromKey || todayKeyLocal();
  const [y, m, d] = startKey.split('-').map(Number);
  const base = toJD(y, m, d);
  const out = [];
  const n = Math.max(1, Math.min(400, days || 60));
  for(let i = 0; i < n; i++){
    const h = jdToHijri(base + i + (offset || 0));
    const ev = EVENTS.filter(e => e.m === h.m && e.d === h.d);
    if(ev.length){
      out.push({
        key: keyOfJD(base + i),
        hijri: { y: h.y, m: h.m, d: h.d, monthName: MONTHS[h.m - 1] },
        events: ev,
        inDays: i,
      });
    }
  }
  return out;
}

/* Bulan Hijriah yang sedang berjalan + rentang tanggal Gregorian-nya */
function currentMonth(offset, fromKey){
  const key = fromKey || todayKeyLocal();
  const h = fromKey_(key, offset);
  const firstJD = hijriToJD(h.y, h.m, 1) - (offset || 0);
  const len = monthLength(h.y, h.m);
  return {
    y: h.y, m: h.m,
    name: MONTHS[h.m - 1],
    nameAr: MONTHS_AR[h.m - 1],
    length: len,
    today: h.d,
    startKey: keyOfJD(firstJD),
    endKey: keyOfJD(firstJD + len - 1),
    info: MONTH_INFO[h.m] || '',
  };
}

/* selimut nama internal supaya `fromKey` (publik) tidak bentrok */
function fromKey_(k, off){ return fromKey(k, off); }

/* ---------- Grid kalender Hijriah satu bulan ---------- */

/* Senin = 0 (mengikuti kalender aplikasi). return 42 sel. */
function monthCells(hy, hm, offset, todayHd){
  const off = offset || 0;
  const len = monthLength(hy, hm);
  const firstJD = hijriToJD(hy, hm, 1) - off;      /* JD Gregorian dari 1 bulan itu */
  const g = fromJD(firstJD);
  const first = new Date(g.y, g.m - 1, g.d);
  const dow = (first.getDay() + 6) % 7;
  const startJD = firstJD - dow;

  const cells = [];
  for(let i = 0; i < 42; i++){
    const jd = startJD + i;
    const gg = fromJD(jd);
    const hh = jdToHijri(jd + off);
    const inMonth = hh.m === hm && hh.y === hy;
    cells.push({
      key: gg.y + '-' + pad(gg.m) + '-' + pad(gg.d),
      gDay: gg.d,
      hDay: hh.d,
      inMonth,
      today: inMonth && todayHd != null && hh.d === todayHd,
      events: inMonth ? EVENTS.filter(e => e.m === hm && e.d === hh.d) : [],
    });
  }
  return cells;
}

/* ---------- Puasa sunnah mingguan (tidak terikat tanggal Hijriah) ---------- */

/* Senin & Kamis, Ayyamul Bidh (13-15 Hijriah), puasa Daud. */
function weeklyFasts(date, offset){
  const dow = date.getDay();                 /* 0 Ahad, 1 Senin, 4 Kamis */
  const h = fromKey(dateKeyOf(date), offset);
  const out = [];
  if(dow === 1) out.push({ id:'senin', name:'Puasa Senin', note:'Nabi biasa berpuasa Senin–Kamis (HR Tirmidzi).' });
  if(dow === 4) out.push({ id:'kamis', name:'Puasa Kamis', note:'Nabi biasa berpuasa Senin–Kamis (HR Tirmidzi).' });
  if(h.d === 13 || h.d === 14 || h.d === 15){
    out.push({ id:'bidh', name:'Ayyamul Bidh (' + h.d + ')', note:'Puasa hari putih: 13, 14, 15 tiap bulan Hijriah. Pahalanya seperti puasa sebulan penuh.' });
  }
  return out;
}

function dateKeyOf(d){
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/* ---------- Doa & amalan: katalog ---------- */

/* Doa harian singkat + sumbernya. `when` = waktu yang disarankan. */
const DOA = [
  { id:'bangun',  t:'Doa bangun tidur', when:'Pagi',
    ar:'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ',
    id_:'Alhamdulillahil-ladzi ahyana ba\u2019da ma amatana wa ilaihin-nusyur.',
    art:'Segala puji bagi Allah yang menghidupkan kami setelah mematikan kami, dan kepada-Nya kami dibangkitkan.',
    src:'HR Bukhari' },
  { id:'pagi',    t:'Dzikir pagi', when:'Pagi',
    ar:'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ',
    id_:'Ashbahna wa ashbahal-mulku lillah.',
    art:'Kami memasuki waktu pagi dan kerajaan hanya milik Allah.',
    src:'HR Muslim' },
  { id:'petang',  t:'Dzikir petang', when:'Sore',
    ar:'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ',
    id_:'Amsaina wa amsal-mulku lillah.',
    art:'Kami memasuki waktu sore dan kerajaan hanya milik Allah.',
    src:'HR Muslim' },
  { id:'makan',   t:'Doa sebelum makan', when:'Makan',
    ar:'بِسْمِ اللَّهِ وَعَلَى بَرَكَةِ اللَّهِ',
    id_:'Bismillahi wa \u2018ala barakatillah.',
    art:'Dengan nama Allah dan atas berkah Allah.',
    src:'HR Ibnu Sunni' },
  { id:'setelah-makan', t:'Doa setelah makan', when:'Makan',
    ar:'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنَا وَسَقَانَا وَجَعَلَنَا مُسْلِمِينَ',
    id_:'Alhamdulillahil-ladzi ath\u2019amana wa saqana wa ja\u2019alana muslimin.',
    art:'Segala puji bagi Allah yang memberi kami makan dan minum serta menjadikan kami muslim.',
    src:'HR Abu Dawud & Tirmidzi' },
  { id:'keluar',  t:'Doa keluar rumah', when:'Bepergian',
    ar:'بِسْمِ اللَّهِ تَوَكَّلْتُ عَلَى اللَّهِ وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    id_:'Bismillahi tawakkaltu \u2018alallah, wa la hawla wa la quwwata illa billah.',
    art:'Dengan nama Allah aku bertawakal kepada Allah; tiada daya dan kekuatan kecuali dengan pertolongan Allah.',
    src:'HR Abu Dawud & Tirmidzi' },
  { id:'tidur',   t:'Doa sebelum tidur', when:'Malam',
    ar:'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
    id_:'Bismika Allahumma amutu wa ahya.',
    art:'Dengan nama-Mu, ya Allah, aku mati dan aku hidup.',
    src:'HR Bukhari' },
  { id:'susah',   t:'Doa saat gelisah / sedih', when:'Kapan saja',
    ar:'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ',
    id_:'Allahumma inni a\u2019udzu bika minal-hammi wal-hazan.',
    art:'Ya Allah, aku berlindung kepada-Mu dari rasa gelisah dan kesedihan.',
    src:'HR Bukhari' },
  { id:'sakit',   t:'Doa ketika sakit', when:'Kapan saja',
    ar:'أَسْأَلُ اللَّهَ الْعَظِيمَ رَبَّ الْعَرْشِ الْعَظِيمِ أَنْ يَشْفِيَكَ',
    id_:'As\u2019alullahal-\u2018azhima rabbal-\u2018arsyil-\u2018azhimi an yasyfiyak.',
    art:'Aku memohon kepada Allah Yang Maha Agung, Pemilik Arsy yang agung, agar menyembuhkanmu.',
    src:'HR Tirmidzi & Abu Dawud' },
  { id:'rezeki',  t:'Doa memohon rezeki & ilmu', when:'Setelah sholat',
    ar:'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا وَرِزْقًا طَيِّبًا وَعَمَلًا مُتَقَبَّلًا',
    id_:'Allahumma inni as\u2019aluka \u2018ilman nafi\u2019an wa rizqan thayyiban wa \u2018amalan mutaqabbalan.',
    art:'Ya Allah, aku memohon kepada-Mu ilmu yang bermanfaat, rezeki yang baik, dan amal yang diterima.',
    src:'HR Ibnu Majah' },
  { id:'qadar',   t:'Doa malam Lailatul Qadar', when:'Ramadhan',
    ar:'اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي',
    id_:'Allahumma innaka \u2018afuwwun tuhibbul-\u2018afwa fa\u2019fu \u2018anni.',
    art:'Ya Allah, Engkau Maha Pemaaf dan mencintai pemaafan, maka maafkanlah aku.',
    src:'HR Tirmidzi & Ibnu Majah' },
  { id:'istighfar', t:'Sayyidul Istighfar', when:'Pagi & sore',
    ar:'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ',
    id_:'Allahumma anta rabbi la ilaha illa anta, khalaqtani wa ana \u2018abduka\u2026',
    art:'Ya Allah, Engkau Tuhanku, tiada tuhan selain Engkau. Engkau menciptakanku dan aku hamba-Mu\u2026',
    src:'HR Bukhari' },
];

/* Sholat sunnah + panduan singkat */
const SUNNAH_PRAYERS = [
  { id:'rawatib', t:'Sholat Rawatib',  n:'2 rakaat sebelum Subuh · 4 sebelum & 2 sesudah Dzuhur · 2 sesudah Maghrib · 2 sesudah Isya',
    note:'Sholat sunnah yang mengiringi sholat wajib. Yang paling ditekankan adalah 2 rakaat sebelum Subuh.', tone:'pink' },
  { id:'dhuha',   t:'Sholat Dhuha',    n:'2\u201312 rakaat, mulai ±15 menit setelah syuruq sampai sebelum Dzuhur',
    note:'Sedekah bagi 360 persendian tubuh. Waktu terbaik: saat matahari sudah naik dan panas mulai terasa.', tone:'amber' },
  { id:'tahajud', t:'Sholat Tahajud',  n:'Setelah tidur, di sepertiga malam terakhir (sebelum Subuh)',
    note:'Sholat malam yang paling utama setelah sholat wajib. Waktu mustajab untuk berdoa.', tone:'violet' },
  { id:'witir',   t:'Sholat Witir',    n:'Rakaat ganjil (1, 3, 5\u2026) sebagai penutup sholat malam',
    note:'Nabi tidak pernah meninggalkannya, baik saat safar maupun di rumah.', tone:'blue' },
  { id:'tarawih', t:'Sholat Tarawih',  n:'Hanya di bulan Ramadhan, setelah Isya',
    note:'Boleh 8 atau 20 rakaat + witir. Yang penting istiqamah dan khusyuk.', tone:'teal' },
  { id:'id',      t:'Sholat Id',       n:'Idul Fitri (1 Syawal) & Idul Adha (10 Dzulhijjah), pagi hari',
    note:'Sholat berjamaah di lapangan atau masjid, diikuti khutbah. Sunnah mandi & memakai pakaian terbaik sebelumnya.', tone:'grape' },
];

/* Amalan harian yang bisa dicentang */
const DEEDS = [
  { id:'tilawah',   t:'Tilawah Al-Qur\u2019an', s:'Minimal 1 halaman', icon:'catatan',  tone:'teal',   target:'halaman' },
  { id:'ngaji',     t:'Ngaji / belajar ilmu',   s:'Satu bab atau satu hadits', icon:'belajar', tone:'violet' },
  { id:'dzikir-pagi', t:'Dzikir pagi',          s:'Setelah Subuh', icon:'pagi',    tone:'amber' },
  { id:'dzikir-petang', t:'Dzikir petang',      s:'Setelah Ashar', icon:'malam',   tone:'blue' },
  { id:'dzikir-sholat', t:'Dzikir setelah sholat', s:'Tasbih, tahmid, takbir', icon:'checklist', tone:'pink' },
  { id:'istighfar', t:'Istighfar 100×',         s:'Siang atau malam', icon:'rencana', tone:'grape' },
  { id:'sholawat',  t:'Sholawat 100×',          s:'Utamakan hari Jum\u2019at', icon:'sosial',  tone:'pink' },
  { id:'hafalan',   t:'Hafalan / muroja\u2019ah', s:'Ayat atau surat baru', icon:'target',  tone:'teal' },
  { id:'sedekah',   t:'Sedekah',                s:'Sekecil apa pun', icon:'unduh',   tone:'amber' },
  { id:'dhuha',     t:'Sholat Dhuha',           s:'2\u201312 rakaat', icon:'olahraga', tone:'amber' },
  { id:'tahajud',   t:'Sholat Tahajud / Witir', s:'Sepertiga malam terakhir', icon:'kasur', tone:'violet' },
  { id:'olahraga',  t:'Jaga tubuh (olahraga)',  s:'Tubuh adalah amanah', icon:'senam', tone:'teal' },
];

window.Hijri = {
  MONTHS, MONTHS_AR, DAYS, EVENTS, MONTH_INFO, DOA, SUNNAH_PRAYERS, DEEDS,
  toJD, fromJD, hijriToJD, jdToHijri, monthLength,
  fromKey, todayKeyLocal, keyOfJD, fmtHijri, fmtHijriShort,
  eventsOn, upcoming, currentMonth, monthCells, weeklyFasts,
};

})();
