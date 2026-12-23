/* ==========================================================================
   routines.js — Kategori & contoh rutinitas dengan estimasi durasi
   Dipakai untuk mengisi cepat saat menambah to-do / rutinitas.
   `icon` di setiap contoh memakai ikon yang benar-benar mewakili kegiatannya.
   ========================================================================== */

window.TASK_CATS = [
  { id:'diri',  name:'Diri',          icon:'cermin',   color:'violet' },
  { id:'rumah', name:'Rumah',         icon:'rumah',    color:'blue' },
  { id:'sehat', name:'Sehat',         icon:'otot',     color:'green' },
  { id:'dapur', name:'Dapur & makan', icon:'masak',    color:'amber' },
  { id:'kerja', name:'Kerja / belajar', icon:'kerja',  color:'blue' },
  { id:'sosial',name:'Sosial',        icon:'sosial',   color:'green' },
  { id:'lain',  name:'Lainnya',       icon:'pin',      color:'blue' },
];

/* Estimasi durasi realistis (menit) */
window.TASK_PRESETS = [
  /* diri */
  { title:'Mandi & keramas',      dur:20, cat:'diri', icon:'pancuran' },
  { title:'Sikat gigi',           dur:5,  cat:'diri', icon:'sikat-gigi' },
  { title:'Potong kuku',          dur:10, cat:'diri', icon:'bersih' },
  { title:'Cukur / rapikan',      dur:15, cat:'diri', icon:'cermin' },
  { title:'Sisir & rapikan rambut', dur:8, cat:'diri', icon:'sisir' },
  { title:'Cuci muka',            dur:5,  cat:'diri', icon:'sabun' },
  { title:'Rapikan penampilan',   dur:8,  cat:'diri', icon:'cermin' },
  { title:'Siap-siap keluar rumah', dur:10, cat:'diri', icon:'cermin' },
  { title:'Istirahat sejenak',    dur:15, cat:'diri', icon:'kasur' },

  /* rumah */
  { title:'Cuci baju',            dur:60, cat:'rumah', icon:'cuci-baju' },
  { title:'Jemur & lipat baju',   dur:30, cat:'rumah', icon:'cuci-baju' },
  { title:'Setrika',              dur:40, cat:'rumah', icon:'cuci-baju' },
  { title:'Ganti sprei',          dur:20, cat:'rumah', icon:'kasur' },
  { title:'Sapu & pel lantai',    dur:35, cat:'rumah', icon:'bersih' },
  { title:'Bersihkan kamar mandi',dur:30, cat:'rumah', icon:'bersih' },
  { title:'Buang sampah',         dur:10, cat:'rumah', icon:'hapus' },
  { title:'Rapikan meja',         dur:10, cat:'rumah', icon:'rumah' },

  /* dapur */
  { title:'Cuci piring',          dur:20, cat:'dapur', icon:'piring' },
  { title:'Masak makan siang',    dur:45, cat:'dapur', icon:'masak' },
  { title:'Siapkan bekal',        dur:20, cat:'dapur', icon:'bekal' },
  { title:'Belanja bahan makanan',dur:60, cat:'dapur', icon:'bekal' },
  { title:'Belanja',              dur:45, cat:'dapur', icon:'bekal' },
  { title:'Meal prep mingguan',   dur:90, cat:'dapur', icon:'masak' },

  /* sehat */
  { title:'Olahraga ringan',      dur:30, cat:'sehat', icon:'olahraga' },
  { title:'Jalan kaki',           dur:30, cat:'sehat', icon:'jalan' },
  { title:'Angkat beban',         dur:45, cat:'sehat', icon:'otot' },
  { title:'Stretching',           dur:15, cat:'sehat', icon:'senam' },
  { title:'Minum air 500 ml',     dur:5,  cat:'sehat', icon:'air' },
  { title:'Tidur lebih awal',     dur:15, cat:'sehat', icon:'kasur' },

  /* kerja / belajar */
  { title:'Fokus kerja (deep work)', dur:90, cat:'kerja', icon:'kerja' },
  { title:'Balas email / chat',   dur:20, cat:'kerja', icon:'kerja' },
  { title:'Belajar 1 topik',      dur:45, cat:'kerja', icon:'belajar' },
  { title:'Rapat',                dur:60, cat:'kerja', icon:'kerja' },
  { title:'Catat pengeluaran',    dur:10, cat:'kerja', icon:'catatan' },

  /* sosial */
  { title:'Telepon keluarga',     dur:20, cat:'sosial', icon:'sosial' },
  { title:'Kumpul teman',         dur:120, cat:'sosial', icon:'sosial' },
  { title:'Jalan sore',           dur:45, cat:'sosial', icon:'jalan' },
];

/* --------------------------------------------------------------------------
   Pengingat cepat (kartu "Pengingat cepat" di tab Jadwal)
   Sekali ketuk langsung membuka formulir agenda dengan isian yang sudah pas:
   judul, durasi, kategori, pengingat, dan catatan kecil.
   `tone` hanya untuk warna ubin, bukan kategori data.
   -------------------------------------------------------------------------- */
window.QUICK_REMINDERS = [
  { title:'Siap-siap keluar rumah', dur:15, cat:'diri',  icon:'cermin',   tone:'blue',   reminder:10, note:'Berangkat kerja / sekolah' },
  { title:'Mandi & keramas',    dur:20, cat:'diri',  icon:'pancuran', tone:'blue',   reminder:10, note:'' },
  { title:'Olahraga ringan',    dur:30, cat:'sehat', icon:'olahraga', tone:'green',  reminder:10, note:'' },
  { title:'Minum air',          dur:5,  cat:'sehat', icon:'air',      tone:'teal',   reminder:0,  note:'' },
  { title:'Makan siang',        dur:30, cat:'dapur', icon:'masak',    tone:'amber',  reminder:10, note:'' },
  { title:'Cuci piring',        dur:20, cat:'dapur', icon:'piring',   tone:'violet', reminder:0,  note:'' },
  { title:'Belanja',            dur:45, cat:'dapur', icon:'bekal',    tone:'orange', reminder:30, note:'Daftar belanja ada di catatan' },
  { title:'Telepon keluarga',   dur:20, cat:'sosial', icon:'sosial',  tone:'brand',  reminder:10, note:'' },
];

window.REMINDER_OPTIONS = [
  { v:0,   label:'Tepat waktu' },
  { v:5,   label:'5 menit sebelum' },
  { v:10,  label:'10 menit sebelum' },
  { v:15,  label:'15 menit sebelum' },
  { v:30,  label:'30 menit sebelum' },
  { v:60,  label:'1 jam sebelum' },
  { v:null,label:'Tanpa pengingat' },
];
