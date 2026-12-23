/* ==========================================================================
   foods-more.js — Tambahan basis data pangan (per 100 gram)
   Digabung ke window.FOODS saat halaman dimuat, supaya daftar bahan yang
   bisa dicatat jauh lebih lengkap. Semua nilai tetap per 100 g, jadi rumus
   di engine cukup mengalikan dengan gram/100.

   Sumber acuan: Tabel Komposisi Pangan Indonesia (TKPI, Kemenkes) untuk
   bahan lokal; USDA FoodData Central untuk bahan impor dan olahan.
   Angka dibulatkan dan tetap berupa estimasi.
   ========================================================================== */

(function(){
  const extra = [
    /* ---------------- KARBOHIDRAT ---------------- */
    { id:'nasi-ketan',     n:'Nasi ketan (m)',           c:'karbo', k:163, p:3.0, ch:35.0, f:0.3, fb:0.4, u:'centong', g:100 },
    { id:'bubur-nasi',     n:'Bubur nasi (m)',           c:'karbo', k:82,  p:1.7, ch:17.6, f:0.2, fb:0.3, u:'mangkuk', g:250 },
    { id:'makaroni',       n:'Makaroni rebus (m)',       c:'karbo', k:158, p:5.8, ch:30.7, f:1.4, fb:1.6, u:'mangkuk', g:150 },
    { id:'sohun',          n:'Sohun matang (m)',         c:'karbo', k:91,  p:0.2, ch:22.6, f:0.1, fb:0.3, u:'mangkuk', g:150 },
    { id:'talas',          n:'Talas kukus (m)',          c:'karbo', k:98,  p:1.5, ch:23.0, f:0.2, fb:2.0, u:'buah', g:120 },
    { id:'kentang-goreng', n:'Kentang goreng',           c:'karbo', k:312, p:3.9, ch:41.0, f:15.0, fb:3.8, u:'porsi', g:100 },
    { id:'nasi-jagung',    n:'Nasi jagung (m)',          c:'karbo', k:118, p:2.9, ch:25.0, f:0.7, fb:2.0, u:'centong', g:100 },
    { id:'roti-gandum-lem',n:'Roti tawar gandum',        c:'karbo', k:246, p:9.0, ch:43.0, f:3.5, fb:5.0, u:'lembar', g:30 },
    { id:'bihun-goreng',   n:'Bihun goreng (m)',         c:'karbo', k:206, p:3.8, ch:31.0, f:7.0, fb:0.9, u:'porsi', g:150 },

    /* ---------------- PROTEIN HEWANI ---------------- */
    { id:'telur-ayam',     n:'Telur ayam rebus (m)',     c:'protein', k:154, p:12.5, ch:1.1, f:11.0, fb:0.0, u:'butir', g:55 },
    { id:'telur-putih',    n:'Putih telur (m)',          c:'protein', k:52,  p:10.9, ch:0.7, f:0.2, fb:0.0, u:'butir', g:33 },
    { id:'telur-kuning',   n:'Kuning telur (m)',         c:'protein', k:322, p:15.9, ch:3.6, f:26.5, fb:0.0, u:'butir', g:17 },
    { id:'daging-sapi',    n:'Daging sapi has (m)',      c:'protein', k:207, p:29.0, ch:0.0, f:9.2, fb:0.0, u:'potong', g:100 },
    { id:'ayam-paha',      n:'Ayam paha (m)',            c:'protein', k:217, p:20.0, ch:0.0, f:15.0, fb:0.0, u:'potong', g:120 },
    { id:'ikan-kembung',   n:'Ikan kembung (m)',         c:'protein', k:103, p:21.0, ch:0.0, f:2.0, fb:0.0, u:'ekor', g:100 },
    { id:'ikan-tongkol',   n:'Ikan tongkol (m)',         c:'protein', k:100, p:22.0, ch:0.0, f:1.0, fb:0.0, u:'potong', g:100 },
    { id:'ikan-lele',      n:'Ikan lele (m)',            c:'protein', k:105, p:18.0, ch:0.0, f:3.5, fb:0.0, u:'ekor', g:100 },
    { id:'ikan-salmon',    n:'Ikan salmon (m)',          c:'protein', k:208, p:20.0, ch:0.0, f:13.0, fb:0.0, u:'potong', g:100 },
    { id:'udang',          n:'Udang (m)',                c:'protein', k:92,  p:21.0, ch:0.2, f:0.2, fb:0.0, u:'porsi', g:100 },
    { id:'cumi',           n:'Cumi (m)',                 c:'protein', k:92,  p:16.1, ch:2.4, f:1.0, fb:0.0, u:'porsi', g:100 },
    { id:'hati-ayam',      n:'Hati ayam (m)',            c:'protein', k:123, p:19.0, ch:2.6, f:4.0, fb:0.0, u:'potong', g:100 },
    { id:'daging-kambing', n:'Daging kambing (m)',       c:'protein', k:154, p:26.0, ch:0.0, f:5.5, fb:0.0, u:'potong', g:100 },
    { id:'daging-bebek',   n:'Daging bebek (m)',         c:'protein', k:240, p:19.0, ch:0.0, f:18.0, fb:0.0, u:'potong', g:100 },
    { id:'sosis-ayam',     n:'Sosis ayam',               c:'protein', k:300, p:12.0, ch:8.0, f:24.0, fb:0.0, u:'buah', g:50 },
    { id:'nugget-ayam',    n:'Nugget ayam',              c:'protein', k:290, p:15.0, ch:15.0, f:20.0, fb:0.5, u:'buah', g:40 },

    /* ---------------- PROTEIN NABATI ---------------- */
    { id:'tempe',          n:'Tempe (m)',                c:'nabati', k:193, p:20.8, ch:7.7, f:11.0, fb:1.4, u:'potong', g:50 },
    { id:'tempe-goreng',   n:'Tempe goreng',             c:'nabati', k:340, p:24.0, ch:10.0, f:24.0, fb:1.2, u:'potong', g:45 },
    { id:'tahu-putih',     n:'Tahu putih (m)',           c:'nabati', k:76,  p:8.1, ch:1.9, f:4.8, fb:0.3, u:'potong', g:60 },
    { id:'tahu-goreng',    n:'Tahu goreng',              c:'nabati', k:240, p:17.0, ch:5.0, f:18.0, fb:0.2, u:'potong', g:50 },
    { id:'kacang-hijau',   n:'Kacang hijau rebus (m)',   c:'nabati', k:110, p:6.7, ch:19.0, f:0.5, fb:7.5, u:'mangkuk', g:100 },
    { id:'kacang-merah',   n:'Kacang merah rebus (m)',   c:'nabati', k:127, p:8.7, ch:22.8, f:0.5, fb:6.4, u:'mangkuk', g:100 },
    { id:'kacang-tanah',   n:'Kacang tanah (m)',         c:'nabati', k:525, p:26.0, ch:16.0, f:42.0, fb:8.0, u:'genggam', g:30 },
    { id:'edamame',        n:'Edamame rebus (m)',        c:'nabati', k:122, p:11.0, ch:9.9, f:5.2, fb:5.0, u:'mangkuk', g:100 },
    { id:'kedelai',        n:'Kedelai rebus (m)',        c:'nabati', k:173, p:16.0, ch:9.0, f:9.0, fb:6.0, u:'mangkuk', g:100 },
    { id:'oncom',          n:'Oncom (m)',                c:'nabati', k:187, p:13.0, ch:10.0, f:10.0, fb:3.0, u:'potong', g:50 },

    /* ---------------- SAYUR ---------------- */
    { id:'bayam',          n:'Bayam rebus (m)',          c:'sayur', k:36, p:3.5, ch:6.5, f:0.5, fb:2.2, u:'mangkuk', g:100 },
    { id:'kangkung',       n:'Kangkung tumis (m)',       c:'sayur', k:28, p:3.0, ch:5.0, f:0.3, fb:2.0, u:'mangkuk', g:100 },
    { id:'brokoli',        n:'Brokoli rebus (m)',        c:'sayur', k:34, p:2.8, ch:6.6, f:0.4, fb:2.6, u:'mangkuk', g:100 },
    { id:'wortel',         n:'Wortel rebus (m)',         c:'sayur', k:42, p:0.9, ch:9.6, f:0.2, fb:2.8, u:'buah', g:80 },
    { id:'buncis',         n:'Buncis rebus (m)',         c:'sayur', k:34, p:1.9, ch:7.0, f:0.2, fb:3.2, u:'mangkuk', g:100 },
    { id:'labu-siam',      n:'Labu siam (m)',            c:'sayur', k:26, p:0.6, ch:6.0, f:0.1, fb:1.7, u:'mangkuk', g:100 },
    { id:'terong',         n:'Terong (m)',               c:'sayur', k:24, p:1.0, ch:5.5, f:0.2, fb:3.0, u:'buah', g:100 },
    { id:'kol',            n:'Kol (m)',                  c:'sayur', k:24, p:1.3, ch:5.4, f:0.1, fb:2.5, u:'mangkuk', g:100 },
    { id:'timun',          n:'Timun',                    c:'sayur', k:15, p:0.7, ch:3.6, f:0.1, fb:0.5, u:'buah', g:100 },
    { id:'tomat',          n:'Tomat',                    c:'sayur', k:20, p:0.9, ch:4.2, f:0.2, fb:1.2, u:'buah', g:100 },
    { id:'sawi-hijau',     n:'Sawi hijau (m)',           c:'sayur', k:20, p:1.5, ch:3.5, f:0.3, fb:1.2, u:'mangkuk', g:100 },
    { id:'jamur-tiram',    n:'Jamur tiram (m)',          c:'sayur', k:33, p:2.7, ch:6.1, f:0.3, fb:2.3, u:'mangkuk', g:100 },
    { id:'jagung-manis',   n:'Jagung manis (m)',         c:'sayur', k:90, p:3.3, ch:19.0, f:1.2, fb:2.7, u:'buah', g:120 },
    { id:'daun-singkong',  n:'Daun singkong (m)',        c:'sayur', k:43, p:4.5, ch:6.5, f:0.5, fb:2.0, u:'mangkuk', g:100 },
    { id:'kacang-panjang', n:'Kacang panjang (m)',       c:'sayur', k:44, p:2.7, ch:7.8, f:0.3, fb:3.0, u:'mangkuk', g:100 },
    { id:'labu-kuning',    n:'Labu kuning (m)',          c:'sayur', k:34, p:1.0, ch:7.5, f:0.2, fb:2.0, u:'mangkuk', g:100 },

    /* ---------------- BUAH ---------------- */
    { id:'pisang-ambon',   n:'Pisang ambon',             c:'buah', k:92,  p:1.1, ch:23.4, f:0.3, fb:2.6, u:'buah', g:100 },
    { id:'apel',           n:'Apel',                     c:'buah', k:58,  p:0.3, ch:14.0, f:0.2, fb:2.4, u:'buah', g:180 },
    { id:'jeruk',          n:'Jeruk manis',              c:'buah', k:45,  p:0.9, ch:11.2, f:0.1, fb:2.4, u:'buah', g:120 },
    { id:'mangga',         n:'Mangga',                   c:'buah', k:65,  p:0.6, ch:16.9, f:0.3, fb:1.8, u:'buah', g:150 },
    { id:'pepaya',         n:'Pepaya',                   c:'buah', k:46,  p:0.5, ch:11.4, f:0.3, fb:1.7, u:'potong', g:150 },
    { id:'semangka',       n:'Semangka',                 c:'buah', k:32,  p:0.6, ch:7.5, f:0.2, fb:0.4, u:'potong', g:200 },
    { id:'melon',          n:'Melon',                    c:'buah', k:37,  p:0.6, ch:8.9, f:0.2, fb:0.9, u:'potong', g:150 },
    { id:'anggur',         n:'Anggur',                   c:'buah', k:69,  p:0.7, ch:18.1, f:0.2, fb:0.9, u:'genggam', g:100 },
    { id:'alpukat',        n:'Alpukat',                  c:'buah', k:160, p:2.0, ch:8.5, f:14.7, fb:6.7, u:'buah', g:100 },
    { id:'nanas',          n:'Nanas',                    c:'buah', k:52,  p:0.5, ch:13.7, f:0.1, fb:1.4, u:'potong', g:150 },
    { id:'pir',            n:'Pir',                      c:'buah', k:57,  p:0.4, ch:15.2, f:0.1, fb:3.1, u:'buah', g:170 },
    { id:'stroberi',       n:'Stroberi',                 c:'buah', k:32,  p:0.7, ch:7.7, f:0.3, fb:2.0, u:'genggam', g:100 },
    { id:'salak',          n:'Salak',                    c:'buah', k:77,  p:0.4, ch:20.9, f:0.0, fb:1.1, u:'buah', g:80 },
    { id:'duku',           n:'Duku',                     c:'buah', k:63,  p:1.0, ch:16.0, f:0.2, fb:1.0, u:'genggam', g:100 },
    { id:'kiwi',           n:'Kiwi',                     c:'buah', k:61,  p:1.1, ch:14.7, f:0.5, fb:3.0, u:'buah', g:80 },

    /* ---------------- LEMAK & BUMBU ---------------- */
    { id:'minyak-kelapa',  n:'Minyak goreng',            c:'lemak', k:884, p:0.0, ch:0.0, f:100.0, fb:0.0, u:'sdm', g:10 },
    { id:'mentega',        n:'Mentega',                  c:'lemak', k:717, p:0.9, ch:0.1, f:81.1, fb:0.0, u:'sdm', g:12 },
    { id:'margarin',       n:'Margarin',                 c:'lemak', k:720, p:0.2, ch:0.6, f:80.0, fb:0.0, u:'sdm', g:12 },
    { id:'santan',         n:'Santan kental',            c:'lemak', k:122, p:2.0, ch:5.5, f:10.0, fb:0.0, u:'gelas', g:100 },
    { id:'mayones',        n:'Mayones',                  c:'lemak', k:680, p:1.0, ch:1.0, f:75.0, fb:0.0, u:'sdm', g:15 },
    { id:'keju-cheddar',   n:'Keju cheddar',             c:'lemak', k:403, p:24.9, ch:1.3, f:33.1, fb:0.0, u:'lembar', g:20 },
    { id:'almond',         n:'Kacang almond',            c:'lemak', k:579, p:21.2, ch:21.7, f:49.9, fb:12.5, u:'genggam', g:30 },
    { id:'kacang-mete',    n:'Kacang mete',              c:'lemak', k:553, p:18.2, ch:30.2, f:43.9, fb:3.3, u:'genggam', g:30 },
    { id:'wijen',          n:'Wijen',                    c:'lemak', k:573, p:17.7, ch:23.4, f:49.7, fb:11.8, u:'sdm', g:10 },
    { id:'kelapa-parut',   n:'Kelapa parut',             c:'lemak', k:359, p:3.3, ch:15.2, f:33.5, fb:9.5, u:'sdm', g:20 },

    /* ---------------- MAKANAN JADI ---------------- */
    { id:'nasi-kuning',    n:'Nasi kuning (m)',          c:'jadi', k:165, p:3.4, ch:30.0, f:3.5, fb:0.5, u:'porsi', g:200 },
    { id:'soto-ayam',      n:'Soto ayam',                c:'jadi', k:65,  p:5.0, ch:4.0, f:3.0, fb:0.5, u:'mangkuk', g:300 },
    { id:'rendang',        n:'Rendang daging',           c:'jadi', k:193, p:15.0, ch:5.0, f:12.5, fb:1.0, u:'potong', g:60 },
    { id:'sate-ayam',      n:'Sate ayam',                c:'jadi', k:225, p:20.0, ch:5.0, f:14.0, fb:0.5, u:'tusuk', g:30 },
    { id:'gado-gado',      n:'Gado-gado',                c:'jadi', k:120, p:6.0, ch:12.0, f:6.0, fb:3.0, u:'porsi', g:250 },
    { id:'bakso',          n:'Bakso sapi',               c:'jadi', k:130, p:10.0, ch:8.0, f:7.0, fb:0.3, u:'mangkuk', g:250 },
    { id:'mie-ayam',       n:'Mie ayam',                 c:'jadi', k:180, p:8.0, ch:22.0, f:6.5, fb:1.0, u:'porsi', g:300 },
    { id:'pecel',          n:'Pecel sayur',              c:'jadi', k:115, p:4.5, ch:12.0, f:6.0, fb:3.0, u:'porsi', g:200 },
    { id:'rawon',          n:'Rawon',                    c:'jadi', k:80,  p:6.0, ch:4.0, f:4.5, fb:0.5, u:'mangkuk', g:300 },
    { id:'opor-ayam',      n:'Opor ayam',                c:'jadi', k:180, p:12.0, ch:4.0, f:13.0, fb:0.3, u:'potong', g:100 },
    { id:'bubur-ayam',     n:'Bubur ayam',               c:'jadi', k:95,  p:5.0, ch:12.0, f:3.0, fb:0.3, u:'mangkuk', g:300 },
    { id:'ayam-geprek',    n:'Ayam geprek',              c:'jadi', k:250, p:20.0, ch:8.0, f:16.0, fb:0.5, u:'porsi', g:150 },
    { id:'ayam-bakar',     n:'Ayam bakar',               c:'jadi', k:200, p:24.0, ch:2.0, f:11.0, fb:0.0, u:'potong', g:120 },
    { id:'ikan-bakar',     n:'Ikan bakar',               c:'jadi', k:150, p:22.0, ch:1.0, f:6.5, fb:0.0, u:'ekor', g:120 },
    { id:'siomay',         n:'Siomay',                   c:'jadi', k:130, p:7.0, ch:14.0, f:5.0, fb:1.0, u:'buah', g:40 },
    { id:'pempek',         n:'Pempek',                   c:'jadi', k:180, p:8.0, ch:25.0, f:5.0, fb:0.5, u:'buah', g:80 },
    { id:'ketoprak',       n:'Ketoprak',                 c:'jadi', k:130, p:5.0, ch:16.0, f:5.5, fb:2.0, u:'porsi', g:250 },
    { id:'martabak-telur', n:'Martabak telur',           c:'jadi', k:280, p:12.0, ch:20.0, f:17.0, fb:1.0, u:'potong', g:100 },

    /* ---------------- CAMILAN ---------------- */
    { id:'keripik-kentang',n:'Keripik kentang',          c:'camilan', k:536, p:6.0, ch:53.0, f:34.0, fb:4.0, u:'genggam', g:30 },
    { id:'biskuit',        n:'Biskuit',                  c:'camilan', k:458, p:7.0, ch:66.0, f:18.0, fb:2.5, u:'keping', g:10 },
    { id:'cokelat',        n:'Cokelat batang',           c:'camilan', k:546, p:5.0, ch:60.0, f:31.0, fb:3.5, u:'keping', g:10 },
    { id:'pisang-goreng',  n:'Pisang goreng',            c:'camilan', k:250, p:2.5, ch:35.0, f:11.0, fb:1.5, u:'buah', g:50 },
    { id:'bakwan',         n:'Bakwan sayur',             c:'camilan', k:280, p:5.0, ch:25.0, f:18.0, fb:1.5, u:'buah', g:40 },
    { id:'tahu-isi',       n:'Tahu isi',                 c:'camilan', k:250, p:8.0, ch:24.0, f:14.0, fb:1.0, u:'buah', g:45 },
    { id:'donat',          n:'Donat',                    c:'camilan', k:452, p:5.0, ch:51.0, f:25.0, fb:1.5, u:'buah', g:60 },
    { id:'es-krim',        n:'Es krim',                  c:'camilan', k:207, p:3.5, ch:24.0, f:11.0, fb:0.7, u:'scoop', g:60 },
    { id:'martabak-manis', n:'Martabak manis',           c:'camilan', k:300, p:5.0, ch:45.0, f:11.5, fb:1.0, u:'potong', g:80 },
    { id:'kue-lapis',      n:'Kue lapis',                c:'camilan', k:200, p:2.0, ch:40.0, f:3.5, fb:0.5, u:'potong', g:40 },

    /* ---------------- MINUMAN ---------------- */
    { id:'air-putih',      n:'Air putih',                c:'minum', k:0,  p:0.0, ch:0.0, f:0.0, fb:0.0, u:'gelas', g:250 },
    { id:'teh-tawar',      n:'Teh tawar',                c:'minum', k:1,  p:0.0, ch:0.2, f:0.0, fb:0.0, u:'gelas', g:250 },
    { id:'kopi-hitam',     n:'Kopi hitam',               c:'minum', k:2,  p:0.1, ch:0.0, f:0.0, fb:0.0, u:'cangkir', g:200 },
    { id:'kopi-susu',      n:'Kopi susu',                c:'minum', k:60, p:2.5, ch:8.0, f:2.0, fb:0.0, u:'cangkir', g:200 },
    { id:'susu-skim',      n:'Susu skim',                c:'minum', k:35, p:3.5, ch:5.0, f:0.1, fb:0.0, u:'gelas', g:250 },
    { id:'susu-full',      n:'Susu full cream',          c:'minum', k:61, p:3.2, ch:4.8, f:3.3, fb:0.0, u:'gelas', g:250 },
    { id:'yoghurt',        n:'Yoghurt plain',            c:'minum', k:59, p:3.5, ch:4.7, f:3.3, fb:0.0, u:'cup', g:150 },
    { id:'susu-kedelai',   n:'Susu kedelai',             c:'minum', k:54, p:3.3, ch:4.0, f:2.5, fb:0.5, u:'gelas', g:250 },
    { id:'jus-jeruk',      n:'Jus jeruk',                c:'minum', k:45, p:0.7, ch:10.4, f:0.2, fb:0.2, u:'gelas', g:250 },
    { id:'soda',           n:'Minuman bersoda',          c:'minum', k:40, p:0.0, ch:10.0, f:0.0, fb:0.0, u:'kaleng', g:330 },
    { id:'boba',           n:'Boba / bubble tea',        c:'minum', k:120, p:1.0, ch:26.0, f:2.0, fb:0.0, u:'cup', g:500 },
    { id:'es-teh-manis',   n:'Es teh manis',             c:'minum', k:40, p:0.0, ch:10.0, f:0.0, fb:0.0, u:'gelas', g:250 }
  ];

  const have = new Set(window.FOODS.map(f => f.id));
  extra.forEach(f => { if(!have.has(f.id)) window.FOODS.push(f); });
})();