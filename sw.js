/* ==========================================================================
   sw.js â€” Service worker untuk mode offline
   Strategi: NETWORK-FIRST (selalu ambil versi terbaru saat online),
   fallback ke cache saat offline. Ini mencegah aplikasi nyangkut di versi lama.
   ========================================================================== */

const CACHE = 'syla-v20';

const CORE = [
  './',
  './index.html',
  './css/style.css',
  './fonts/nunito-latin.woff2',
  './fonts/baloo2-latin.woff2',
  './fonts/amiri-quran-arabic.woff2',
  './js/icons.js',
  './js/foods.js',
  './js/foods-more.js',
  './js/plate.js',
  './js/engine.js',
  './js/routines.js',
  './js/schedule.js',
  './js/cycle.js',
  './js/prayer.js',
  './js/hijri.js',
  './js/quran.js',
  './js/places.js',
  './js/weather.js',
  './js/notify.js',
  './js/mascot.js',
  './js/store.js',
  './js/monetra.js',
  './js/cloud.js',
  './js/gate.js',
  './js/community.js',
  './js/admin.js',
  './js/app.js',
  './manifest.webmanifest',
  /* Gambar & pattern dekorasi (motif pita untuk tampilan Perempuan) */
  './img/coquette.svg',
  './img/coquette-soft.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon.svg',
  /* Maskot kawaii (profil Perempuan): 20 gambar PNG di img/mascot/.
     Profil laki-laki memakai tunas SVG sebaris di js/mascot.js. */
  './img/mascot/e11.png', './img/mascot/e12.png', './img/mascot/e13.png', './img/mascot/e14.png', './img/mascot/e15.png',
  './img/mascot/e21.png', './img/mascot/e22.png', './img/mascot/e23.png', './img/mascot/e24.png', './img/mascot/e31.png',
  './img/mascot/e32.png', './img/mascot/e33.png', './img/mascot/e34.png', './img/mascot/e42.png', './img/mascot/e43.png',
  './img/mascot/e54.png', './img/mascot/e53.png', './img/mascot/c22.png', './img/mascot/c31.png', './img/mascot/c32.png',
  /* Plasticine (Icons8) yang dipakai aplikasi */
  './icons8/plasticine/air.png', './icons8/plasticine/alpukat.png', './icons8/plasticine/anggur.png',
  './icons8/plasticine/ayam.png', './icons8/plasticine/bekal.png', './icons8/plasticine/buah.png',
  './icons8/plasticine/burger.png', './icons8/plasticine/catatan.png', './icons8/plasticine/cermin.png',
  './icons8/plasticine/cokelat.png', './icons8/plasticine/donat.png', './icons8/plasticine/eskrim.png',
  './icons8/plasticine/ikan.png', './icons8/plasticine/jadwal.png', './icons8/plasticine/jagung.png',
  './icons8/plasticine/jam.png', './icons8/plasticine/jamur.png', './icons8/plasticine/jeruk.png',
  './icons8/plasticine/kacang-tanah.png', './icons8/plasticine/kasur.png', './icons8/plasticine/keju.png',
  './icons8/plasticine/kentang.png', './icons8/plasticine/kentang-goreng.png', './icons8/plasticine/kiwi.png',
  './icons8/plasticine/kopi.png', './icons8/plasticine/kubis.png', './icons8/plasticine/kue.png',
  './icons8/plasticine/kukis.png', './icons8/plasticine/mie.png', './icons8/plasticine/nasi.png',
  './icons8/plasticine/olahraga.png', './icons8/plasticine/pagi.png', './icons8/plasticine/pancuran.png',
  './icons8/plasticine/pir.png', './icons8/plasticine/pisang.png', './icons8/plasticine/puasa.png',
  './icons8/plasticine/rencana.png', './icons8/plasticine/sabun.png', './icons8/plasticine/salad.png',
  './icons8/plasticine/sayur.png', './icons8/plasticine/semangka.png', './icons8/plasticine/sisir.png',
  './icons8/plasticine/steak.png', './icons8/plasticine/stroberi.png', './icons8/plasticine/susu-botol.png',
  './icons8/plasticine/teh-cup.png', './icons8/plasticine/telur.png', './icons8/plasticine/terong.png',
  './icons8/plasticine/timer.png', './icons8/plasticine/tomat.png', './icons8/plasticine/wortel.png',
  /* Ikon kustom SVG yang dipakai aplikasi */
  './icons/custom/apel.svg', './icons/custom/api.svg', './icons/custom/ayam-goreng.svg', './icons/custom/bakso.svg',
  './icons/custom/bakwan.svg', './icons/custom/belajar.svg', './icons/custom/belanja.svg', './icons/custom/beras.svg', './icons/custom/berawan.svg',
  './icons/custom/berkabut.svg', './icons/custom/bersih.svg',
  './icons/custom/blueberry.svg', './icons/custom/boba.svg', './icons/custom/bubur.svg', './icons/custom/bumbu.svg',
  './icons/custom/cari.svg', './icons/custom/centang.svg', './icons/custom/cerah.svg',
  './icons/custom/cerah-berawan.svg', './icons/custom/checklist.svg',
  './icons/custom/cuci-baju.svg', './icons/custom/cumi.svg', './icons/custom/duku.svg', './icons/custom/gelas.svg',
  './icons/custom/gerimis.svg', './icons/custom/grafik.svg', './icons/custom/gula.svg', './icons/custom/hapus.svg', './icons/custom/hujan.svg',
  './icons/custom/hujan-lebat.svg', './icons/custom/jalan.svg', './icons/custom/jalan-cepat.svg',
  './icons/custom/jus.svg', './icons/custom/kacang.svg', './icons/custom/kebun.svg', './icons/custom/kelapa.svg',
  './icons/custom/keripik.svg', './icons/custom/kerja.svg', './icons/custom/ketupat.svg', './icons/custom/kurma.svg',
  './icons/custom/labu.svg', './icons/custom/lari.svg', './icons/custom/lonceng.svg', './icons/custom/madu.svg',
  './icons/custom/malam.svg', './icons/custom/mangga.svg', './icons/custom/martabak.svg', './icons/custom/masak.svg',
  './icons/custom/melon.svg', './icons/custom/mentega.svg', './icons/custom/minyak.svg', './icons/custom/naik.svg',
  './icons/custom/nanas.svg', './icons/custom/nasi-goreng.svg', './icons/custom/nasi-padang.svg',
  './icons/custom/nugget.svg', './icons/custom/oat.svg', './icons/custom/otot.svg', './icons/custom/pasta.svg',
  './icons/custom/pempek.svg', './icons/custom/pepaya.svg', './icons/custom/peringatan.svg', './icons/custom/petir.svg', './icons/custom/pin.svg',
  './icons/custom/piring.svg', './icons/custom/pizza.svg', './icons/custom/play.svg', './icons/custom/popcorn.svg',
  './icons/custom/pria.svg', './icons/custom/profil.svg', './icons/custom/renang.svg', './icons/custom/rendang.svg',
  './icons/custom/roti.svg', './icons/custom/rumah.svg', './icons/custom/salak.svg', './icons/custom/sate.svg',
  './icons/custom/senam.svg', './icons/custom/sepeda.svg', './icons/custom/siang.svg', './icons/custom/sikat-gigi.svg',
  './icons/custom/singkong.svg', './icons/custom/siomay.svg', './icons/custom/skincare.svg', './icons/custom/soda.svg',
  './icons/custom/sosial.svg', './icons/custom/sosis.svg', './icons/custom/soto.svg', './icons/custom/stop.svg',
  './icons/custom/tahu.svg', './icons/custom/tambah.svg', './icons/custom/tangga.svg', './icons/custom/target.svg',
  './icons/custom/tempe.svg', './icons/custom/timbangan.svg', './icons/custom/timun.svg', './icons/custom/turun.svg',
  './icons/custom/ubah.svg', './icons/custom/ubi.svg', './icons/custom/udang.svg', './icons/custom/ulang.svg',
  './icons/custom/unduh.svg', './icons/custom/unggah.svg', './icons/custom/wanita.svg', './icons/custom/yoga.svg',
  './icons/custom/yogurt.svg',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      /* cache:'reload' memaksa ambil dari server, bukan cache HTTP lama,
         supaya isi cache offline langsung versi terbaru setelah update. */
      .then(c => Promise.allSettled(CORE.map(u => c.add(new Request(new URL(u, self.location.href).href, { cache: 'reload' })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => {
  if(e.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch(_) { return; }
  if(url.origin !== location.origin) return;

  e.respondWith(
    /* cache:'no-cache' = selalu revalidasi ke server (ETag), walau browser
       masih menyimpan salinan dengan max-age; file tak berubah hanya 304. */
    fetch(req, { cache: 'no-cache' })
      .then(res => {
        if(res && res.status === 200 && res.type === 'basic'){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        /* Galat server/proxy (5xx) bukan konten: pakai salinan cache bila ada,
           supaya aplikasi tetap terbaca saat jaringan bermasalah. */
        if(res && res.status >= 500){
          return caches.match(req, { ignoreSearch: true }).then(hit => hit || res);
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then(hit => {
          if(hit) return hit;
          if(req.mode === 'navigate') return caches.match('./index.html');
          return new Response('', { status: 504, statusText: 'Offline' });
        })
      )
  );
});

