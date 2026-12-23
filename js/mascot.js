/* ==========================================================================
   mascot.js — Memilih ekspresi maskot & kalimatnya dari DATA NYATA.

   Prinsip:
   · Tidak ada ekspresi yang muncul tanpa alasan. Tiap aturan membaca data
     yang memang tersimpan (siklus, mood, olahraga, kalori, air, waktu, ibadah).
   · Urutan aturan = prioritas. Yang paling "penting hari ini" menang.
   · Kalimat ditulis spesifik dengan angka, bukan pujian kosong.

   Modul ini murni logika (tanpa DOM), supaya bisa diuji terpisah.
   app.js menyiapkan `ctx` lalu memanggil Mascot.resolve(ctx).
   ========================================================================== */

(function(){
'use strict';

const DIR = 'img/mascot/';

/* Daftar ekspresi. Kunci = nama yang dipakai kode & disimpan di setelan.
   `tone` menentukan warna badge di kartu. */
const FACES = {
  ceria:    { f:'e11', label:'Ceria',        tone:'happy' },
  senang:   { f:'e12', label:'Senang',       tone:'happy' },
  manis:    { f:'e13', label:'Ramah',        tone:'happy' },
  tenang:   { f:'e14', label:'Tenang',       tone:'calm'  },
  kagum:    { f:'e15', label:'Kagum',        tone:'happy' },
  marah:    { f:'e21', label:'Marah',        tone:'bad'   },
  kesal:    { f:'e22', label:'Kesal',        tone:'bad'   },
  sedih:    { f:'e23', label:'Sedih',        tone:'sad'   },
  nangis:   { f:'e24', label:'Nangis',       tone:'sad'   },
  murung:   { f:'e31', label:'Murung',       tone:'sad'   },
  kaget:    { f:'e32', label:'Kaget',        tone:'warn'  },
  bingung:  { f:'e33', label:'Bingung',      tone:'warn'  },
  ngantuk:  { f:'e34', label:'Ngantuk',      tone:'calm'  },
  pusing:   { f:'e42', label:'Pusing',       tone:'warn'  },
  cemberut: { f:'e43', label:'Cemberut',     tone:'bad'   },
  lelah:    { f:'e54', label:'Lelah',        tone:'tired' },
  sayang:   { f:'e53', label:'Hangat',       tone:'happy' },
  boba:     { f:'c22', label:'Minum',        tone:'calm'  },
  tepuk:    { f:'c31', label:'Tepuk tangan', tone:'happy' },
  ketawa:   { f:'c32', label:'Ketawa',       tone:'happy' },
};

/* Urutan tampil di pemilih (Atur). */
const ORDER = ['ceria','senang','manis','ketawa','tepuk','kagum','sayang','tenang',
               'boba','ngantuk','lelah','pusing','bingung','kaget','kesal','cemberut',
               'marah','sedih','murung','nangis'];

function file(key){
  const f = FACES[key] || FACES.tenang;
  return DIR + f.f + '.png';
}
function meta(key){ return FACES[key] || FACES.tenang; }

/* Pilih satu dari daftar secara deterministik per hari, supaya kalimat
   berganti tiap hari tapi tidak berubah-ubah saat halaman di-render ulang. */
function pickDay(arr, seed){
  if(!arr || !arr.length) return '';
  return arr[Math.abs(seed) % arr.length];
}

function fmt(n){ return Math.round(n).toLocaleString('id-ID'); }
function fmt1(n){ return (Math.round(n * 10) / 10).toLocaleString('id-ID'); }

/* Aturan yang bukan soal diet (ibadah, siklus, mood). Di menu Diet aturan ini
   dilewati, supaya saat mengecek progres diet maskot tidak membahas sholat,
   haid, atau amalan — hanya makan, air, olahraga, dan berat. */
const NON_DIET = [
  'sholat-dekat', 'telat', 'pms', 'haid', 'sholat-terlewat', 'puasa',
  'mood-rendah', 'amalan-lengkap', 'mood-baik', 'sholat-lengkap', 'sunnah',
];

/* ---------------------------------------------------------------------------
   Aturan. Tiap aturan: { when(ctx), face, kicker, title(ctx), text(ctx) }
   Diperiksa berurutan; yang pertama cocok dipakai.
   --------------------------------------------------------------------------- */
function rules(){
  return [
    /* 0. Sebentar lagi adzan. Paling mendesak: waktu sholat terbatas.
       Dilewati bila kartu pengingat sudah menampilkan hal yang sama. */
    {
      id: 'sholat-dekat',
      when: c => c.prayer && !c.prayer.nearShown && c.prayer.inMin != null && c.prayer.inMin <= 25 && c.prayer.inMin >= 0 && !c.prayer.done[c.prayer.nextKey],
      face: c => c.prayer.inMin <= 10 ? 'sayang' : 'tenang',
      kicker: c => c.prayer.inMin <= 10 ? 'Sudah dekat adzan' : 'Bentar lagi adzan',
      title: c => `${c.prayer.nextLabel} ${c.prayer.inMin <= 1 ? 'sudah masuk' : 'dalam ' + Math.round(c.prayer.inMin) + ' menit'}`,
      text: c => `Jangan lupa sholat ${c.prayer.nextLabel}${c.prayer.nextDay ? ' (besok)' : ''}. Kalau sedang di jalan, cari masjid atau mushola terdekat — sholat tetap bisa dikerjakan di mana saja yang suci.`,
    },

    /* 1. Perkiraan haid sudah lewat tapi belum dicatat. */
    {
      id: 'telat',
      when: c => c.cycle && c.cycle.lateDays > 0,
      face: 'bingung',
      kicker: 'Menunggu haid',
      title: () => 'Haid belum datang',
      text: c => `Perkiraan haid sudah lewat ${c.cycle.lateDays} hari. Bisa karena stres, kurang tidur, atau berat badan berubah — bukan berarti ada yang salah. Catat begitu mulai.`,
    },

    /* 2. Jendela PMS. */
    {
      id: 'pms',
      when: c => c.cycle && c.cycle.inPms && !c.cycle.lateDays,
      face: 'kesal',
      kicker: 'Masa PMS',
      title: () => 'Sedikit bad mood itu wajar',
      text: c => `Kamu di masa PMS (sekitar ${c.cycle.daysToNext} hari sebelum haid). Progesteron sedang turun, jadi mood naik-turun itu hormon — bukan kamu yang berubah. Kurangi garam & kafein, tidur cukup.`,
    },

    /* 3. Hari-hari awal menstruasi. */
    {
      id: 'haid',
      when: c => c.cycle && c.cycle.phase === 'menstruasi' && c.cycle.dayNo <= 3,
      face: 'lelah',
      kicker: 'Hari haid',
      title: () => 'Pelan-pelan saja hari ini',
      text: c => `Hari ke-${c.cycle.dayNo} haid. Energi biasanya paling rendah di 1–3 hari pertama. Perbanyak zat besi (hati, bayam, kacang) dan air; jalan kaki ringan justru membantu kram.`,
    },

    /* 4. Sholat wajib sudah lewat tapi belum ditandai. Hanya untuk yang
       sudah mulai menandai hari ini — pengguna baru jangan langsung
       dituduh meninggalkan sholat. */
    {
      id: 'sholat-terlewat',
      when: c => c.prayer && c.prayer.missed && c.prayer.missed.length >= 2 && c.prayersDone > 0,
      face: 'cemberut',
      kicker: 'Jadwal sholat',
      title: () => 'Ada sholat yang belum ditandai',
      text: c => `${c.prayer.missed.length} waktu sholat sudah lewat dan belum kamu tandai. Kalau memang tertinggal, bisa diqadha sekarang — jangan ditunda sampai lupa.`,
    },

    /* 5. Puasa hari ini (Senin/Kamis, Ayyamul Bidh, atau puasa wajib). */
    {
      id: 'puasa',
      when: c => c.fastToday,
      face: 'tenang',
      kicker: 'Hari puasa',
      title: () => 'Semoga puasamu diterima',
      text: () => 'Perbanyak air saat berbuka, jangan makan berlebihan, dan jaga lisan. Puasa sunnah yang paling ringan pun bernilai bila dilakukan dengan niat ikhlas.',
    },

    /* 6. Olahraga jauh di atas kebiasaan. */
    {
      id: 'olahraga-berat',
      when: c => c.exMin >= 40 && (c.exAvg < 20 || c.exMin >= c.exAvg * 1.7),
      face: 'lelah',
      kicker: 'Habis gerak',
      title: () => 'Tubuhmu kerja keras tadi',
      text: c => `Olahraga ${fmt(c.exMin)} menit hari ini${c.exAvg >= 5 ? `, padahal biasanya sekitar ${fmt(c.exAvg)} menit` : ''}. Bagus! Sekarang yang penting: protein cukup, air, dan tidur. Pemulihan itu bagian dari latihan.`,
    },

    /* 7. Kalori jauh melewati anggaran. */
    {
      id: 'kalori-lewat',
      when: c => c.budget > 0 && c.intake > c.budget * 1.12,
      face: 'kaget',
      kicker: 'Catatan kalori',
      title: () => 'Hari ini agak melebihi',
      text: c => `Masuk ${fmt(c.intake)} kkal dari anggaran ${fmt(c.budget)} kkal (lebih ${fmt(c.intake - c.budget)}). Tidak perlu puasa balas dendam — cukup kembali normal besok dan jalan kaki 20–30 menit.`,
    },

    /* 8. Mood tercatat rendah. */
    {
      id: 'mood-rendah',
      when: c => c.mood != null && c.mood <= 2,
      face: 'sedih',
      kicker: 'Catatan mood',
      title: () => 'Hari yang berat, ya',
      text: c => `Kamu menandai mood ${c.mood}/5 hari ini. Tidak apa-apa. Coba satu hal kecil: minum air, keluar 10 menit, atau tidur lebih awal. Kalau beratnya bertahan lama, itu layak diceritakan ke orang yang kamu percaya.`,
    },

    /* 9. Amalan hari ini lengkap. */
    {
      id: 'amalan-lengkap',
      when: c => c.deedsTotal > 0 && c.deedsDone >= Math.ceil(c.deedsTotal * 0.75),
      face: 'tepuk',
      kicker: 'Amalan',
      title: () => 'Amalanmu hari ini penuh',
      text: c => `${c.deedsDone} dari ${c.deedsTotal} amalan sudah kamu centang${c.streak > 1 ? `, dan ${c.streak} hari berturut-turut` : ''}. Istiqamah yang kecil lebih dicintai daripada amal besar yang putus.`,
    },

    /* 10. Target berat tercapai. */
    {
      id: 'target',
      when: c => c.prog && c.prog.reached,
      face: 'kagum',
      kicker: 'Target tercapai',
      title: () => 'Targetmu sudah tercapai!',
      text: c => `Beratmu ${fmt(c.weight*10)/10} kg — sudah di target. Sekarang tugasnya bergeser: menjaga, bukan mengejar. Pertahankan protein & gerak supaya yang turun tetap lemak, bukan otot.`,
    },

    /* 10b. Khusus menu Diet: berat naik sedikit karena siklus, bukan lemak. */
    {
      id: 'pms-diet',
      when: c => c.scope === 'diet' && c.cycle && (c.cycle.inPms || (c.cycle.phase === 'menstruasi' && c.cycle.dayNo <= 3)),
      face: 'tenang',
      kicker: 'Timbangan & siklus',
      title: () => 'Naik 1–2 kg sekarang itu wajar',
      text: c => `Kamu di ${c.cycle.phase === 'menstruasi' ? 'hari ke-' + c.cycle.dayNo + ' haid' : 'masa PMS'}. Hormon menahan air & garam, jadi timbangan bisa naik 1–2 kg — itu bukan lemak. Tetap di defisit, jangan panik, dan nilai hasilnya setelah siklus selesai.`,
    },

    /* 11. Progres ke target menggembirakan. */
    {
      id: 'progres-bagus',
      when: c => c.prog && c.prog.pct >= 60 && c.prog.pct < 100,
      face: 'tepuk',
      kicker: 'Progres',
      title: () => 'Sudah jauh, lho',
      text: c => `${fmt(c.prog.pct)}% perjalanan ke target ${fmt(c.prog.tgt*10)/10} kg sudah kamu tempuh. Yang menentukan hasil bukan hari sempurna, tapi hari-hari biasa yang kamu ulangi.`,
    },

    /* 12. Mood tercatat bagus. */
    {
      id: 'mood-baik',
      when: c => c.mood != null && c.mood >= 4,
      face: 'senang',
      kicker: 'Catatan mood',
      title: () => 'Mood bagus hari ini',
      text: c => `Kamu menandai mood ${c.mood}/5. Bagus — catat juga apa yang kamu lakukan hari ini, supaya nanti tahu kebiasaan mana yang bikin kamu merasa baik.`,
    },

    /* 13. Sholat wajib sudah lengkap 5 waktu. */
    {
      id: 'sholat-lengkap',
      when: c => c.prayer && Object.keys(c.prayer.done || {}).length >= 5,
      face: 'manis',
      kicker: 'Sholat',
      title: () => 'Lima waktu, lengkap',
      text: () => 'Semua sholat wajib hari ini sudah kamu tandai. Jaga ritmenya — sholat di awal waktu itu yang paling utama.',
    },

    /* 15. Air minum masih jauh dari target (sore/malam). */
    {
      id: 'air',
      when: c => c.waterTarget > 0 && c.water < c.waterTarget * 0.45 && c.hour >= 13,
      face: 'murung',
      kicker: 'Air minum',
      title: () => 'Airnya masih kurang',
      text: c => `Baru ${fmt(c.water)} ml dari target ±${fmt(c.waterTarget)} ml. Kurang air sering terasa seperti lapar atau lelah. Isi gelas sekarang.`,
    },

    /* 15. Protein masih rendah (setelah makan siang, sebelum malam). */
    {
      id: 'protein',
      when: c => c.hour >= 14 && c.hour < 22 && c.intake > 200 && c.proteinTarget > 0 && c.protein < c.proteinTarget * 0.5,
      face: 'bingung',
      kicker: 'Protein',
      title: () => 'Protein masih kurang',
      text: c => `Baru ${fmt(c.protein)} g dari target ${fmt(c.proteinTarget)} g. Tambah telur, tempe, ayam, ikan, atau yogurt — ini yang menjaga otot saat defisit.`,
    },

    /* 16. Timer puasa (IF) sedang berjalan. Ditaruh sebelum "belum ada
       catatan" supaya saat berpuasa maskot tidak menyuruh mencatat makan. */
    {
      id: 'timer-puasa',
      when: c => c.fast && c.fast.active,
      face: c => c.fast.done ? 'tepuk' : 'tenang',
      kicker: c => c.fast.done ? 'Target puasa lewat' : (c.fast.elapsedH < 0.2 ? 'Puasa dimulai' : 'Timer puasa'),
      title: c => c.fast.done
        ? `${fmt1(c.fast.elapsedH)} jam — target ${fmt1(c.fast.targetH)} jam`
        : c.fast.elapsedH < 0.2
          ? `Target ${fmt1(c.fast.targetH)} jam`
          : `Sisa ${fmt1(c.fast.leftH)} jam lagi`,
      text: c => c.fast.done
        ? `Kamu sudah berpuasa ${fmt1(c.fast.elapsedH)} jam, melewati target ${fmt1(c.fast.targetH)} jam. Saatnya berbuka dengan protein dan sayur dulu — jangan balas dengan makan berlebihan.`
        : c.fast.elapsedH < 0.2
          ? `Timer baru berjalan. Targetmu ${fmt1(c.fast.targetH)} jam — selama itu air, teh, atau kopi tanpa gula tetap boleh. Kalau lemas berlebihan, lebih baik hentikan puasa.`
          : `Sudah ${fmt1(c.fast.elapsedH)} jam dari target ${fmt1(c.fast.targetH)} jam. Sisa ${fmt1(c.fast.leftH)} jam. Air, teh, atau kopi tanpa gula tetap boleh. Kalau lemas berlebihan, lebih baik hentikan puasa.`,
    },

    /* 17. Belum ada catatan sama sekali (siang ke atas). */
    {
      id: 'kosong',
      when: c => c.intake === 0 && c.hour >= 11,
      face: 'manis',
      kicker: 'Belum ada catatan',
      title: () => 'Catat dulu, yuk',
      text: () => 'Belum ada makanan tercatat hari ini. Mencatat 1 menit sekarang membuat sisa kalori & analisis jadi akurat sepanjang hari.',
    },

    /* 18. Larut malam. */
    {
      id: 'malam',
      when: c => c.hour >= 22,
      face: 'ngantuk',
      kicker: 'Sudah malam',
      title: () => 'Waktunya istirahat',
      text: () => 'Kurang tidur menaikkan hormon lapar dan bikin besok lebih berat. Tidur 7–8 jam itu bagian dari rencana, bukan kemewahan.',
    },

    /* 19. Ada sholat sunnah yang ditandai hari ini. Ditaruh setelah
       pengingat air/protein dan jam malam supaya hal yang masih bisa
       diperbaiki hari ini tampil lebih dulu. */
    {
      id: 'sunnah',
      when: c => c.sunnahDone > 0,
      face: 'manis',
      kicker: 'Sholat sunnah',
      title: c => `${c.sunnahDone} sholat sunnah hari ini`,
      text: c => `${c.sunnahNames} sudah kamu tandai. Sholat sunnah menambal kekurangan sholat wajib — ringan dikerjakan, besar nilainya.`,
    },

    /* 20. Pagi. */
    {
      id: 'pagi',
      when: c => c.hour < 11,
      face: 'ceria',
      kicker: 'Pagi',
      title: () => 'Selamat pagi!',
      text: c => `Hari ke-${c.dayNum} perjalananmu. Mulai dengan segelas air dan sarapan berprotein — itu menentukan seberapa stabil energimu sampai sore.`,
    },
  ];
}

const RULES = rules();

/* ---------------------------------------------------------------------------
   resolve(ctx) → { key, file, tone, kicker, title, text, rule }
   ctx yang dipakai (semua opsional, aman bila kosong):
     scope ('diet' = hanya bahas diet, aturan ibadah dilewati),
     hour, dayNum, seed, weight, prog{start,cur,tgt,pct,reached},
     intake, budget, protein, proteinTarget, water, waterTarget,
     exMin, exAvg, mood, cycle{phase,inPms,lateDays,dayNo,daysToNext},
     prayer{nextKey,nextLabel,inMin,nextDay,done,missed,nearShown},
     deedsDone, deedsTotal, sunnahDone, sunnahNames, fastToday, streak,
     fast{active,targetH,elapsedH,leftH,done}
   --------------------------------------------------------------------------- */
function resolve(ctx){
  const c = ctx || {};
  const seed = c.seed != null ? c.seed : 1;
  for(const r of RULES){
    /* Di menu Diet maskot hanya membahas diet. */
    if(c.scope === 'diet' && NON_DIET.indexOf(r.id) !== -1) continue;
    let ok = false;
    try { ok = !!r.when(c); } catch(_) { ok = false; }
    if(ok){
      const face = typeof r.face === 'function' ? r.face(c) : r.face;
      return {
        key: face,
        tone: meta(face).tone,
        label: meta(face).label,
        kicker: typeof r.kicker === 'function' ? r.kicker(c) : r.kicker,
        title: typeof r.title === 'function' ? r.title(c) : r.title,
        text: typeof r.text === 'function' ? r.text(c) : r.text,
        rule: r.id,
      };
    }
  }
  /* Cadangan: semua data hari ini netral. Tetap beri satu kalimat berarti,
     berganti tiap hari supaya tidak terasa template. Di menu Diet, cadangan
     juga hanya membahas makan & berat. */
  const face = c.hour != null && c.hour >= 22 ? 'ngantuk' : 'tenang';
  const calm = c.scope === 'diet' ? [
    ['Ringkasan', 'Semua angka sudah rapi', 'Belum ada yang perlu dikejar hari ini. Catat makan seperti biasa, dan timbang di jam yang sama besok pagi.'],
    ['Pelan-pelan', 'Defisit kecil tetap defisit', 'Tidak perlu memangkas makan drastis. Yang bertahan lama justru perubahan kecil yang kamu ulangi.'],
    ['Diet', 'Fokus hari ini', 'Protein di tiap makan, sayur di separuh piring, air cukup. Tiga hal itu sudah mengurus sebagian besar hasil.'],
    ['Pengingat', 'Timbangan bukan segalanya', 'Berat bisa naik-turun karena air dan garam. Lihat tren beberapa minggu, bukan satu angka pagi ini.'],
  ] : [
    ['Semangat', 'Satu hari lagi', 'Tidak perlu sempurna. Cukup satu langkah kecil yang kamu ulangi.'],
    ['Tenang', 'Tidak semua harus dicatat', 'Kalau hari ini terasa biasa saja, itu juga bagian dari perjalanan. Besok kita mulai lagi dari satu gelas air.'],
    ['Pelan-pelan', 'Hari yang tenang itu bagus', 'Tidak ada yang perlu dikejar hari ini. Jaga makan, minum, dan tidur — tiga hal itu sudah cukup.'],
    ['Pengingat kecil', 'Tubuhmu bekerja diam-diam', 'Jantung, napas, dan pencernaan bekerja tanpa kamu minta. Beri dia air dan istirahat yang layak.'],
  ];
  const pick = calm[Math.abs(seed) % calm.length];
  return {
    key: face, tone: meta(face).tone, label: meta(face).label,
    kicker: pick[0], title: pick[1], text: pick[2],
    rule: 'default',
  };
}

/* Ekspresi pilihan manual (dipakai bila pengguna mengunci ekspresi). */
function manual(key){
  const k = FACES[key] ? key : 'tenang';
  const m = FACES[k];
  return { key:k, tone:m.tone, label:m.label, manual:true };
}

/* ---------------------------------------------------------------------------
   Dua gaya maskot menurut jenis kelamin profil:

   - Perempuan  : maskot kawaii asli SYLA/Sekar berupa 20 gambar PNG di
                  img/mascot/ (tiap ekspresi punya gambarnya sendiri).
   - Laki-laki / netral : emoticon hybrid berupa SVG sebaris — 20 ekspresi
                  berbeda sesuai keadaan (tanpa tanaman, tanpa berkas gambar).
   Ekspresi mengikuti `key`/`tone` dari aturan yang sama di kedua gaya.
   --------------------------------------------------------------------------- */

const HY = {
  ink:'#1b2a5e', mouth:'#7b2f45', tongue:'#f07f99', blush:'#f39bb5',
  tear:'#7fb9ea', heart:'#ec6f8f', star:'#f5b23f', rim:'#ecd2bd', peri:'#8296d6',
};

function hyEye(x, y, r){
  r = r || 4.2;
  return `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${(r * 1.18).toFixed(2)}" fill="${HY.ink}"/>` +
    `<circle cx="${(x - r * 0.32).toFixed(2)}" cy="${(y - r * 0.45).toFixed(2)}" r="${(r * 0.34).toFixed(2)}" fill="#fff" opacity=".9"/>`;
}
function hyStroke(d, w, color){
  return `<path d="${d}" fill="none" stroke="${color || HY.ink}" stroke-width="${w || 3.2}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
function hyBlush(o, y){
  o = o == null ? 0.5 : o; y = y || 74;
  return `<ellipse cx="36" cy="${y}" rx="7" ry="4" fill="${HY.blush}" opacity="${o}"/>` +
    `<ellipse cx="84" cy="${y}" rx="7" ry="4" fill="${HY.blush}" opacity="${o}"/>`;
}
function hySpark(cx, cy, r, fill){
  return `<path d="M${cx} ${cy - r} Q${cx + r * 0.25} ${cy - r * 0.25} ${cx + r} ${cy} Q${cx + r * 0.25} ${cy + r * 0.25} ${cx} ${cy + r} Q${cx - r * 0.25} ${cy + r * 0.25} ${cx - r} ${cy} Q${cx - r * 0.25} ${cy - r * 0.25} ${cx} ${cy - r}Z" fill="${fill || HY.peri}"/>`;
}
function hyStar5(cx, cy, r, fill){
  const pts = [];
  for(let i = 0; i < 10; i++){
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push((cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1));
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill || HY.star}" stroke="${HY.ink}" stroke-width="1.6" stroke-linejoin="round"/>`;
}
function hyHeart(cx, cy, sz, fill){
  return `<path d="M${cx} ${cy + sz * 0.95} C${cx - sz * 1.5} ${cy + sz * 0.05} ${cx - sz * 1.05} ${cy - sz * 1.05} ${cx} ${cy - sz * 0.32} C${cx + sz * 1.05} ${cy - sz * 1.05} ${cx + sz * 1.5} ${cy + sz * 0.05} ${cx} ${cy + sz * 0.95}Z" fill="${fill || HY.heart}"/>`;
}
function hyDrop(x, y, sz, fill){
  sz = sz || 5;
  return `<path d="M${x} ${y - sz} C${x + sz * 0.9} ${y - sz * 0.1} ${x + sz * 0.8} ${y + sz * 0.75} ${x} ${y + sz * 0.85} C${x - sz * 0.8} ${y + sz * 0.75} ${x - sz * 0.9} ${y - sz * 0.1} ${x} ${y - sz}Z" fill="${fill || HY.tear}"/>`;
}
function hySpiral(cx, cy, r, color){
  let d = '';
  for(let i = 0; i <= 36; i++){
    const a = i * 0.56, rr = (r * i) / 36;
    d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1);
  }
  return `<path d="${d}" fill="none" stroke="${color || HY.ink}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
}
function hyOpenMouth(w, tongue){
  const x1 = 60 - w, x2 = 60 + w;
  return `<path d="M${x1} 74 Q60 ${74 + w * 1.35} ${x2} 74 Z" fill="${HY.mouth}"/>` +
    (tongue === false ? '' : `<ellipse cx="60" cy="${74 + w * 0.62}" rx="${w * 0.42}" ry="${w * 0.23}" fill="${HY.tongue}"/>`);
}

function hySvg(label, inner){
  return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Emoticon hybrid ${label}">
    <defs>
      <linearGradient id="hyBg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f6f8fe"/><stop offset="1" stop-color="#dfe6f8"/>
      </linearGradient>
      <linearGradient id="hyFace" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff6e8"/><stop offset="1" stop-color="#ffe2c9"/>
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="112" height="112" rx="30" fill="url(#hyBg)"/>
    <circle cx="60" cy="62" r="38" fill="url(#hyFace)" stroke="${HY.rim}" stroke-width="1.5"/>
    ${inner}
  </svg>`;
}

/* Gambar tiap ekspresi emoticon hybrid. Semua koordinat di kanvas 120×120. */
function hyInner(key){
  let o = '';
  switch(key){
    case 'ceria':
      o = hyBlush(0.55) + hyEye(45, 57) + hyEye(75, 57) + hyOpenMouth(15)
        + hySpark(99, 27, 6) + hySpark(102, 42, 3.4, '#f0a9c0') + hySpark(21, 32, 4, '#b9c3ee');
      break;

    case 'senang':
      o = hyBlush(0.55) + hyStroke('M38 59 q7 -9 14 0') + hyStroke('M68 59 q7 -9 14 0') + hyOpenMouth(15)
        + hySpark(98, 30, 4.6, '#f5b23f') + hySpark(23, 34, 3.6, '#f0a9c0');
      break;

    case 'manis':
      o = hyBlush(0.6) + hyEye(45, 57) + hyEye(75, 57) + hyStroke('M48 76 q12 9 24 0')
        + hyHeart(97, 33, 4.4, '#f0a9c0') + hySpark(24, 34, 3.4, '#b9c3ee');
      break;

    case 'tenang':
      o = hyBlush(0.42) + hyStroke('M39 59 q6 5 12 0') + hyStroke('M69 59 q6 5 12 0')
        + hyStroke('M53 79 q7 4 14 0', 3);
      break;

    case 'kagum':
      o = hyBlush(0.5) + hyStar5(45, 57, 8.5) + hyStar5(75, 57, 8.5)
        + hyStroke('M37 45 q8 -5 16 -1', 2.6) + hyStroke('M67 44 q8 -4 16 1', 2.6)
        + `<ellipse cx="60" cy="80" rx="5" ry="6.5" fill="${HY.mouth}"/>`
        + hySpark(23, 30, 5, '#b9c3ee') + hySpark(99, 28, 6, '#f5b23f');
      break;

    case 'marah':
      o = `<circle cx="60" cy="62" r="38" fill="#f28b8b" opacity=".16"/>`
        + hyStroke('M36 47 L52 55', 3.6) + hyStroke('M84 47 L68 55', 3.6)
        + hyBlush(0.45) + hyEye(46, 60, 3.6) + hyEye(74, 60, 3.6)
        + hyStroke('M48 85 Q60 75 72 85', 3.4)
        + hyStroke('M94 19 q7 2 5 10', 2.6, '#e0566a') + hyStroke('M106 24 q-7 2 -9 10', 2.6, '#e0566a')
        + hyStroke('M95 42 q7 -2 5 -10', 2.6, '#e0566a');
      break;

    case 'kesal':
      o = hyBlush(0.32)
        + hyStroke('M36 49 L51 53', 3) + hyStroke('M84 49 L69 53', 3)
        + hyStroke('M37 57 h15', 3) + hyStroke('M68 57 h15', 3)
        + hyEye(45, 62, 3.2) + hyEye(75, 62, 3.2)
        + hyStroke('M50 83 Q60 79 70 81', 3) + hyDrop(95, 44, 5);
      break;

    case 'sedih':
      o = hyBlush(0.35)
        + hyStroke('M36 51 L51 56', 3) + hyStroke('M84 51 L69 56', 3)
        + hyEye(45, 60, 4) + hyEye(75, 60, 4)
        + hyStroke('M49 85 Q60 76 71 85', 3) + hyDrop(45, 72, 4.4);
      break;

    case 'nangis':
      o = hyBlush(0.35)
        + hyStroke('M38 55 l9 6 -9 6') + hyStroke('M82 55 l-9 6 9 6')
        + hyStroke('M42 65 q-5 10 -2 20', 4.6, HY.tear) + hyStroke('M78 65 q5 10 2 20', 4.6, HY.tear)
        + `<path d="M48 85 Q60 74 72 85 Q60 90 48 85Z" fill="${HY.mouth}"/>`
        + hyDrop(27, 82, 4) + hyDrop(93, 82, 4);
      break;

    case 'murung':
      o = hyBlush(0.3)
        + hyStroke('M37 57 h15', 3) + hyStroke('M68 57 h15', 3)
        + hyEye(45, 62, 3.4) + hyEye(75, 62, 3.4)
        + hyStroke('M53 84 q7 -5 14 0', 2.8)
        + `<circle cx="89" cy="27" r="5" fill="#b9c3ee"/><circle cx="97" cy="23" r="6" fill="#b9c3ee"/><circle cx="105" cy="28" r="5" fill="#b9c3ee"/><rect x="87" y="27" width="21" height="6" rx="3" fill="#b9c3ee"/>`
        + hyDrop(93, 40, 2.6) + hyDrop(101, 41, 2.2, '#a9c6e8');
      break;

    case 'kaget':
      o = hyBlush(0.25)
        + hyStroke('M37 45 q8 -5 15 -2', 2.6) + hyStroke('M68 43 q7 -3 15 2', 2.6)
        + `<ellipse cx="45" cy="58" rx="7" ry="8" fill="#fff" stroke="${HY.ink}" stroke-width="2.2"/><circle cx="45" cy="58" r="2.8" fill="${HY.ink}"/>`
        + `<ellipse cx="75" cy="58" rx="7" ry="8" fill="#fff" stroke="${HY.ink}" stroke-width="2.2"/><circle cx="75" cy="58" r="2.8" fill="${HY.ink}"/>`
        + `<ellipse cx="60" cy="82" rx="5.5" ry="7" fill="${HY.mouth}"/>`
        + hyStroke('M21 27 v11', 3.4, HY.peri) + `<circle cx="21" cy="43" r="2.1" fill="${HY.peri}"/>`
        + hyStroke('M99 27 v11', 3.4, HY.peri) + `<circle cx="99" cy="43" r="2.1" fill="${HY.peri}"/>`;
      break;

    case 'bingung':
      o = hyBlush(0.4)
        + hyStroke('M36 52 L50 48', 3.2) + hyStroke('M70 49 L84 50', 3.2)
        + hyEye(45, 59, 4.2) + hyEye(75, 61, 3.2)
        + hyStroke('M48 82 q6 -6 12 0 t12 0', 3)
        + hyStroke('M91 24 q0 -9 9 -9 q9 0 9 8 q0 6 -8 8 v4', 3.2, HY.peri)
        + `<circle cx="101" cy="42" r="2.2" fill="${HY.peri}"/>`;
      break;

    case 'ngantuk':
      o = hyBlush(0.35)
        + hyStroke('M38 57 q7 6 14 0') + hyStroke('M68 57 q7 6 14 0')
        + `<ellipse cx="60" cy="81" rx="4.4" ry="5.6" fill="${HY.mouth}"/>`
        + hyStroke('M85 21 h9 l-9 9 h9', 2.6, HY.peri)
        + hyStroke('M99 33 h6 l-6 6 h6', 2.2, HY.peri)
        + hyStroke('M83 35 h5 l-5 5 h5', 1.9, HY.peri);
      break;

    case 'pusing':
      o = hyBlush(0.4)
        + hySpiral(45, 58, 8.5) + hySpiral(75, 58, 8.5)
        + hyStroke('M49 83 q5 -5 10 0 t10 0', 3)
        + hyStar5(28, 29, 4.6, '#f5b23f') + hyStar5(60, 18, 4, HY.peri) + hyStar5(94, 29, 4.6, '#f0a9c0');
      break;

    case 'cemberut':
      o = `<ellipse cx="34" cy="76" rx="9" ry="6.5" fill="#f8a9bd" opacity=".6"/><ellipse cx="86" cy="76" rx="9" ry="6.5" fill="#f8a9bd" opacity=".6"/>`
        + hyStroke('M36 50 L51 55', 3.2) + hyStroke('M84 50 L69 55', 3.2)
        + hyEye(45, 60, 3.6) + hyEye(75, 60, 3.6)
        + hyStroke('M55 82 q5 -5 5 0 q0 5 5 0', 2.8)
        + hyStroke('M45 88 l-5 2', 2, '#d8a2ae') + hyStroke('M75 88 l5 2', 2, '#d8a2ae');
      break;

    case 'lelah':
      o = hyBlush(0.25)
        + hyStroke('M37 58 h15', 3.2) + hyStroke('M68 58 h15', 3.2)
        + hyEye(45, 63, 3.4) + hyEye(75, 63, 3.4)
        + hyStroke('M39 70 q6 4 12 0', 2, '#c9a2a2') + hyStroke('M69 70 q6 4 12 0', 2, '#c9a2a2')
        + `<path d="M53 82 q7 6 14 0 Z" fill="${HY.mouth}"/>` + hyDrop(93, 42, 5.2);
      break;

    case 'sayang':
      o = hyBlush(0.6) + hyHeart(45, 57, 7) + hyHeart(75, 57, 7)
        + hyStroke('M48 76 q12 9 24 0')
        + hyHeart(97, 32, 4.6, '#f0a9c0') + hyHeart(22, 34, 4, '#f39bb5');
      break;

    case 'boba':
      o = hyBlush(0.5)
        + hyStroke('M38 58 q7 -8 14 0') + hyStroke('M68 58 q7 -8 14 0')
        + `<ellipse cx="58" cy="79" rx="4.4" ry="5" fill="${HY.mouth}"/>`
        + `<path d="M78 88 h22 l-3 17 a4 4 0 0 1 -4 3 h-8 a4 4 0 0 1 -4 -3Z" fill="#fde9d9" stroke="${HY.ink}" stroke-width="2" stroke-linejoin="round"/>`
        + `<circle cx="85" cy="102" r="2.2" fill="#3b2a2a"/><circle cx="91" cy="104" r="2.2" fill="#3b2a2a"/><circle cx="95" cy="100" r="2.1" fill="#3b2a2a"/><circle cx="89" cy="98" r="2" fill="#3b2a2a"/>`
        + `<rect x="76" y="84.5" width="26" height="5.5" rx="2.7" fill="${HY.peri}"/>`
        + hyStroke('M62 80 L89 85', 4.4, HY.peri) + hyStroke('M62 80 L89 85', 1.4, '#c9d2f2')
        + hySpark(24, 32, 4, '#b9c3ee');
      break;

    case 'tepuk':
      o = hyBlush(0.55)
        + hyStroke('M38 58 q7 -8 14 0') + hyStroke('M68 58 q7 -8 14 0') + hyOpenMouth(15)
        + `<g transform="rotate(-20 26 88)"><rect x="15" y="79" width="22" height="16" rx="8" fill="#ffd9b8" stroke="${HY.ink}" stroke-width="2"/><path d="M22 83v7M28 83v7" stroke="${HY.ink}" stroke-width="1.6" stroke-linecap="round"/></g>`
        + `<g transform="rotate(20 94 88)"><rect x="83" y="79" width="22" height="16" rx="8" fill="#ffd9b8" stroke="${HY.ink}" stroke-width="2"/><path d="M92 83v7M98 83v7" stroke="${HY.ink}" stroke-width="1.6" stroke-linecap="round"/></g>`
        + hyStroke('M11 72 l-4 -3', 2.2, HY.peri) + hyStroke('M12 99 l-4 3', 2.2, HY.peri)
        + hyStroke('M109 72 l4 -3', 2.2, HY.peri) + hyStroke('M108 99 l4 3', 2.2, HY.peri);
      break;

    case 'ketawa':
      o = hyBlush(0.6)
        + hyStroke('M38 56 l9 6 -9 6') + hyStroke('M82 56 l-9 6 9 6')
        + `<path d="M42 72 Q60 99 78 72 Z" fill="${HY.mouth}"/><ellipse cx="60" cy="86" rx="8" ry="4" fill="${HY.tongue}"/>`
        + hyDrop(30, 58, 4.4) + hyDrop(90, 58, 4.4)
        + hyStroke('M20 40 l-5 -3', 2.2, HY.peri) + hyStroke('M100 40 l5 -3', 2.2, HY.peri);
      break;

    default:
      o = hyBlush(0.45) + hyEye(45, 57) + hyEye(75, 57) + hyStroke('M53 78 q7 5 14 0', 3);
  }
  return o;
}

function hybridArt(key){
  const k = FACES[key] ? key : 'tenang';
  return hySvg(FACES[k].label, hyInner(k));
}

/* Emoticon hybrid (SVG). Hanya untuk profil laki-laki / tampilan netral.
   Parameter `tone` dipetakan ke salah satu ekspresi utama. */
function art(tone){
  const map = { happy:'ceria', calm:'tenang', bad:'kesal', sad:'sedih', warn:'kaget', tired:'lelah' };
  return hybridArt(map[tone] || 'tenang');
}

/* Media maskot sesuai jenis kelamin profil.
   sex === 'female' -> gambar kawaii sesuai ekspresi (faceKey)
   selain itu       -> emoticon hybrid SVG (laki-laki; netral bila belum dipilih) */
function media(faceKey, sex){
  const key = FACES[faceKey] ? faceKey : 'tenang';
  const f = FACES[key];
  if(sex === 'female'){
    return `<img src="${DIR}${f.f}.png" alt="Maskot ${f.label}" width="160" height="160" decoding="async">`;
  }
  return hybridArt(key);
}

window.Mascot = {
  DIR, FACES, ORDER,
  file, meta, resolve, manual, art, media,
  list: () => ORDER.map(k => ({ key:k, label:FACES[k].label, file:file(k), tone:FACES[k].tone })),
};

})();
