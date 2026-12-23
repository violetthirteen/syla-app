/* ==========================================================================
   foods.js — Basis data pangan (per 100 gram)
   Nilai gizi mengacu pada pola Tabel Komposisi Pangan Indonesia (TKPI)
   & USDA FoodData Central untuk item yang tidak ada di TKPI.
   PENTING: item bertanda (m) = sudah MATANG, (mt) = MENTAH.
   Nasi matang ~130 kkal/100g, sedangkan beras mentah ~360 kkal/100g.
   ========================================================================== */

window.FOOD_CATS = [
  { id:'karbo',   name:'Karbohidrat',      icon:'nasi' },
  { id:'protein', name:'Protein Hewani',   icon:'ayam' },
  { id:'nabati',  name:'Protein Nabati',   icon:'tempe' },
  { id:'sayur',   name:'Sayur',            icon:'sayur' },
  { id:'buah',    name:'Buah',             icon:'buah' },
  { id:'lemak',   name:'Lemak & Bumbu',    icon:'minyak' },
  { id:'jadi',    name:'Makanan Jadi',     icon:'soto' },
  { id:'camilan', name:'Camilan',          icon:'kukis' },
  { id:'minum',   name:'Minuman',          icon:'gelas' },
];

/* k = kkal/100g, p = protein g, c = karbo g, f = lemak g, fb = serat g */
window.FOODS = [
  /* ---------- KARBOHIDRAT ---------- */
  { id:'nasi-putih',    n:'Nasi putih (m)',            c:'karbo', k:130, p:2.7, ch:28.2, f:0.3, fb:0.4, u:'centong', g:100 },
  { id:'nasi-merah',    n:'Nasi merah (m)',            c:'karbo', k:110, p:2.6, ch:22.8, f:0.9, fb:1.8, u:'centong', g:100 },
  { id:'beras-putih',   n:'Beras putih (mt)',          c:'karbo', k:360, p:6.8, ch:78.9, f:0.7, fb:0.8, u:'gelas', g:180 },
  { id:'nasi-uduk',     n:'Nasi uduk (m)',             c:'karbo', k:165, p:3.4, ch:27.0, f:5.0, fb:0.5, u:'centong', g:100 },
  { id:'nasi-goreng',   n:'Nasi goreng (m)',           c:'karbo', k:187, p:5.4, ch:24.0, f:7.6, fb:0.6, u:'porsi', g:250 },
  { id:'kentang',       n:'Kentang rebus (m)',         c:'karbo', k:87,  p:2.0, ch:19.5, f:0.1, fb:2.6, u:'buah', g:150 },
  { id:'ubi-jalar',     n:'Ubi jalar kukus (m)',       c:'karbo', k:90,  p:1.6, ch:20.7, f:0.1, fb:2.5, u:'buah', g:150 },
  { id:'singkong',      n:'Singkong kukus (m)',        c:'karbo', k:154, p:1.2, ch:36.8, f:0.3, fb:1.8, u:'potong', g:80 },
  { id:'jagung',        n:'Jagung pipil rebus (m)',    c:'karbo', k:108, p:3.4, ch:22.8, f:1.0, fb:2.4, u:'cup', g:130 },
  { id:'roti-tawar',    n:'Roti tawar putih',          c:'karbo', k:264, p:8.6, ch:49.0, f:3.6, fb:2.4, u:'lembar', g:30 },
  { id:'roti-gandum',   n:'Roti gandum utuh',          c:'karbo', k:247, p:13.0, ch:41.0, f:3.4, fb:6.8, u:'lembar', g:32 },
  { id:'oat',           n:'Oat / havermut (mt)',       c:'karbo', k:389, p:16.9, ch:66.3, f:6.9, fb:10.6, u:'sdm', g:10 },
  { id:'mie-instan',    n:'Mie instan (m)',            c:'karbo', k:132, p:2.9, ch:18.0, f:5.2, fb:0.9, u:'bungkus', g:75 },
  { id:'bihun',         n:'Bihun matang (m)',          c:'karbo', k:109, p:2.0, ch:25.0, f:0.1, fb:0.4, u:'cup', g:120 },
  { id:'kwetiau',       n:'Kwetiau matang (m)',        c:'karbo', k:116, p:2.1, ch:26.0, f:0.4, fb:0.9, u:'cup', g:120 },
  { id:'pasta',         n:'Pasta matang (m)',          c:'karbo', k:158, p:5.8, ch:30.9, f:0.9, fb:1.8, u:'cup', g:140 },
  { id:'quinoa',        n:'Quinoa matang (m)',         c:'karbo', k:120, p:4.4, ch:21.3, f:1.9, fb:2.8, u:'cup', g:120 },
  { id:'ketupat',       n:'Ketupat / lontong (m)',     c:'karbo', k:114, p:2.1, ch:24.5, f:0.2, fb:0.5, u:'potong', g:80 },
  { id:'tahu-karbo',    n:'Kentang goreng',            c:'karbo', k:312, p:3.4, ch:41.0, f:15.0, fb:3.8, u:'porsi', g:100 },

  /* ---------- PROTEIN HEWANI ---------- */
  { id:'ayam-dada',     n:'Ayam dada tanpa kulit (m)', c:'protein', k:165, p:31.0, ch:0,   f:3.6, fb:0, u:'potong', g:100 },
  { id:'ayam-paha',     n:'Ayam paha tanpa kulit (m)', c:'protein', k:209, p:26.0, ch:0,   f:10.9, fb:0, u:'potong', g:100 },
  { id:'ayam-goreng',   n:'Ayam goreng (m)',           c:'protein', k:246, p:27.0, ch:3.0, f:13.9, fb:0, u:'potong', g:90 },
  { id:'ayam-bakar',    n:'Ayam bakar (m)',            c:'protein', k:197, p:25.5, ch:2.0, f:9.6, fb:0, u:'potong', g:90 },
  { id:'daging-sapi',   n:'Daging sapi has (m)',        c:'protein', k:217, p:25.9, ch:0,   f:12.2, fb:0, u:'potong', g:100 },
  { id:'daging-giling', n:'Daging sapi giling (m)',     c:'protein', k:250, p:26.0, ch:0,   f:15.0, fb:0, u:'porsi', g:100 },
  { id:'kambing',       n:'Daging kambing (m)',         c:'protein', k:154, p:16.6, ch:0,   f:9.2, fb:0, u:'potong', g:100 },
  { id:'ikan-lele',     n:'Ikan lele (m)',              c:'protein', k:95,  p:16.4, ch:0,   f:3.4, fb:0, u:'ekor', g:100 },
  { id:'ikan-nila',     n:'Ikan nila (m)',              c:'protein', k:96,  p:20.1, ch:0,   f:1.6, fb:0, u:'potong', g:100 },
  { id:'ikan-kembung',  n:'Ikan kembung (m)',           c:'protein', k:103, p:22.0, ch:0,   f:1.0, fb:0, u:'ekor', g:100 },
  { id:'ikan-tongkol',  n:'Ikan tongkol (m)',           c:'protein', k:100, p:13.7, ch:8.0, f:1.5, fb:0, u:'potong', g:100 },
  { id:'ikan-salmon',   n:'Salmon (m)',                 c:'protein', k:208, p:20.4, ch:0,   f:13.4, fb:0, u:'potong', g:100 },
  { id:'udang',         n:'Udang (m)',                  c:'protein', k:99,  p:20.3, ch:0.2, f:1.7, fb:0, u:'porsi', g:100 },
  { id:'cumi',          n:'Cumi-cumi (m)',              c:'protein', k:92,  p:15.6, ch:3.1, f:1.4, fb:0, u:'porsi', g:100 },
  { id:'telur-ayam',    n:'Telur ayam rebus',           c:'protein', k:155, p:12.6, ch:1.1, f:10.6, fb:0, u:'butir', g:55 },
  { id:'telur-putih',   n:'Putih telur',                c:'protein', k:52,  p:10.9, ch:0.7, f:0.2, fb:0, u:'butir', g:33 },
  { id:'telur-kuning',  n:'Kuning telur',               c:'protein', k:322, p:15.9, ch:3.6, f:26.5, fb:0, u:'butir', g:17 },
  { id:'telur-dadar',   n:'Telur dadar',                c:'protein', k:196, p:13.6, ch:1.0, f:15.4, fb:0, u:'butir', g:60 },
  { id:'hati-ayam',     n:'Hati ayam (m)',              c:'protein', k:135, p:21.0, ch:1.7, f:5.1, fb:0, u:'potong', g:60 },
  { id:'susu-uht',      n:'Susu UHT full cream',        c:'protein', k:66,  p:3.3, ch:4.8, f:3.7, fb:0, u:'gelas', g:200 },
  { id:'susu-skm',      n:'Susu kental manis',          c:'protein', k:321, p:7.6, ch:54.4, f:8.5, fb:0, u:'sdm', g:20 },
  { id:'yogurt',        n:'Yogurt tawar',               c:'protein', k:59,  p:10.0, ch:3.6, f:0.4, fb:0, u:'cup', g:150 },
  { id:'keju',          n:'Keju cheddar',               c:'protein', k:403, p:24.9, ch:1.3, f:33.1, fb:0, u:'slice', g:20 },
  { id:'sosis',         n:'Sosis sapi',                 c:'protein', k:301, p:12.1, ch:2.6, f:27.0, fb:0, u:'buah', g:40 },
  { id:'nugget',        n:'Nugget ayam',                c:'protein', k:296, p:15.0, ch:15.0, f:20.0, fb:1.0, u:'buah', g:35 },

  /* ---------- PROTEIN NABATI ---------- */
  { id:'tempe',         n:'Tempe (m)',                  c:'nabati', k:193, p:20.8, ch:7.7, f:10.8, fb:1.4, u:'potong', g:50 },
  { id:'tempe-goreng',  n:'Tempe goreng',               c:'nabati', k:275, p:19.0, ch:7.6, f:19.4, fb:1.4, u:'potong', g:40 },
  { id:'tahu',          n:'Tahu putih (m)',             c:'nabati', k:76,  p:8.1, ch:1.9, f:4.8, fb:0.3, u:'potong', g:60 },
  { id:'tahu-goreng',   n:'Tahu goreng',                c:'nabati', k:166, p:11.6, ch:2.6, f:12.8, fb:0.4, u:'potong', g:40 },
  { id:'oncom',         n:'Oncom (m)',                  c:'nabati', k:187, p:13.0, ch:14.0, f:9.0, fb:3.0, u:'potong', g:50 },
  { id:'kacang-tanah',  n:'Kacang tanah',               c:'nabati', k:567, p:25.8, ch:16.1, f:49.2, fb:8.5, u:'genggam', g:30 },
  { id:'kacang-hijau',  n:'Kacang hijau (m)',           c:'nabati', k:127, p:7.6, ch:23.0, f:0.6, fb:7.5, u:'cup', g:150 },
  { id:'kacang-merah',  n:'Kacang merah (m)',           c:'nabati', k:127, p:8.7, ch:22.8, f:0.5, fb:6.4, u:'cup', g:150 },
  { id:'kacang-kedelai',n:'Kedelai (m)',                c:'nabati', k:173, p:16.6, ch:9.9, f:9.0, fb:6.0, u:'cup', g:150 },
  { id:'edamame',       n:'Edamame',                    c:'nabati', k:121, p:11.9, ch:8.9, f:5.2, fb:5.2, u:'cup', g:150 },
  { id:'susu-kedelai',  n:'Susu kedelai tawar',         c:'nabati', k:43,  p:3.3, ch:2.5, f:2.0, fb:0.5, u:'gelas', g:200 },
  { id:'kacang-almond', n:'Kacang almond',              c:'nabati', k:579, p:21.2, ch:21.6, f:49.9, fb:12.5, u:'genggam', g:28 },

  /* ---------- SAYUR ---------- */
  { id:'bayam',         n:'Bayam (m)',                  c:'sayur', k:23, p:2.9, ch:3.6, f:0.4, fb:2.2, u:'porsi', g:100 },
  { id:'kangkung',      n:'Kangkung tumis',             c:'sayur', k:98, p:2.2, ch:4.0, f:8.3, fb:2.0, u:'porsi', g:100 },
  { id:'brokoli',       n:'Brokoli (m)',                c:'sayur', k:35, p:2.4, ch:7.2, f:0.4, fb:3.3, u:'cup', g:90 },
  { id:'wortel',        n:'Wortel (m)',                 c:'sayur', k:41, p:0.9, ch:9.6, f:0.2, fb:2.8, u:'buah', g:70 },
  { id:'buncis',        n:'Buncis (m)',                 c:'sayur', k:31, p:1.8, ch:7.0, f:0.2, fb:3.4, u:'porsi', g:100 },
  { id:'kol',           n:'Kol (m)',                    c:'sayur', k:25, p:1.3, ch:5.8, f:0.1, fb:2.5, u:'porsi', g:100 },
  { id:'tomat',         n:'Tomat',                      c:'sayur', k:18, p:0.9, ch:3.9, f:0.2, fb:1.2, u:'buah', g:100 },
  { id:'timun',         n:'Timun',                      c:'sayur', k:15, p:0.7, ch:3.6, f:0.1, fb:0.5, u:'buah', g:100 },
  { id:'terong',        n:'Terong (m)',                 c:'sayur', k:35, p:1.0, ch:8.7, f:0.2, fb:2.5, u:'porsi', g:100 },
  { id:'labu-siam',     n:'Labu siam (m)',              c:'sayur', k:26, p:1.2, ch:5.5, f:0.2, fb:2.5, u:'porsi', g:100 },
  { id:'daun-singkong', n:'Daun singkong (m)',          c:'sayur', k:90,  p:6.8, ch:13.0, f:1.2, fb:3.1, u:'porsi', g:100 },
  { id:'sawi',          n:'Sawi hijau (m)',             c:'sayur', k:20, p:1.7, ch:3.4, f:0.3, fb:1.8, u:'porsi', g:100 },
  { id:'tauge',         n:'Tauge (m)',                  c:'sayur', k:34, p:3.2, ch:6.0, f:0.2, fb:2.0, u:'porsi', g:100 },
  { id:'jamur',         n:'Jamur tiram (m)',            c:'sayur', k:33, p:3.3, ch:6.1, f:0.4, fb:2.3, u:'porsi', g:100 },
  { id:'labu-kuning',   n:'Labu kuning (m)',            c:'sayur', k:34, p:1.0, ch:8.0, f:0.3, fb:1.5, u:'porsi', g:100 },

  /* ---------- BUAH ---------- */
  { id:'pisang',        n:'Pisang',                     c:'buah', k:89,  p:1.1, ch:22.8, f:0.3, fb:2.6, u:'buah', g:120 },
  { id:'apel',          n:'Apel',                       c:'buah', k:52,  p:0.3, ch:13.8, f:0.2, fb:2.4, u:'buah', g:180 },
  { id:'jeruk',         n:'Jeruk',                      c:'buah', k:47,  p:0.9, ch:11.8, f:0.1, fb:2.4, u:'buah', g:130 },
  { id:'pepaya',        n:'Pepaya',                     c:'buah', k:43,  p:0.5, ch:10.8, f:0.3, fb:1.7, u:'potong', g:150 },
  { id:'mangga',        n:'Mangga',                     c:'buah', k:60,  p:0.8, ch:15.0, f:0.4, fb:1.6, u:'buah', g:200 },
  { id:'semangka',      n:'Semangka',                   c:'buah', k:30,  p:0.6, ch:7.6, f:0.2, fb:0.4, u:'potong', g:200 },
  { id:'melon',         n:'Melon',                      c:'buah', k:34,  p:0.8, ch:8.2, f:0.2, fb:0.9, u:'potong', g:150 },
  { id:'nanas',         n:'Nanas',                      c:'buah', k:50,  p:0.5, ch:13.1, f:0.1, fb:1.4, u:'potong', g:100 },
  { id:'alpukat',       n:'Alpukat',                    c:'buah', k:160, p:2.0, ch:8.5, f:14.7, fb:6.7, u:'buah', g:150 },
  { id:'anggur',        n:'Anggur',                     c:'buah', k:69,  p:0.7, ch:18.1, f:0.2, fb:0.9, u:'genggam', g:100 },
  { id:'stroberi',      n:'Stroberi',                   c:'buah', k:32,  p:0.7, ch:7.7, f:0.3, fb:2.0, u:'genggam', g:100 },
  { id:'kiwi',          n:'Kiwi',                       c:'buah', k:61,  p:1.1, ch:14.7, f:0.5, fb:3.0, u:'buah', g:75 },
  { id:'salak',         n:'Salak',                      c:'buah', k:77,  p:0.4, ch:20.9, f:0.4, fb:1.0, u:'buah', g:65 },
  { id:'kurma',         n:'Kurma',                      c:'buah', k:282, p:2.5, ch:75.0, f:0.4, fb:8.0, u:'butir', g:8 },
  { id:'blueberry',     n:'Blueberry',                  c:'buah', k:57,  p:0.7, ch:14.5, f:0.3, fb:2.4, u:'genggam', g:100 },

  /* ---------- LEMAK & BUMBU ---------- */
  { id:'minyak-goreng', n:'Minyak goreng',              c:'lemak', k:884, p:0, ch:0, f:100, fb:0, u:'sdm', g:14 },
  { id:'minyak-zaitun', n:'Minyak zaitun',              c:'lemak', k:884, p:0, ch:0, f:100, fb:0, u:'sdm', g:14 },
  { id:'santan',        n:'Santan kental',              c:'lemak', k:230, p:2.3, ch:5.5, f:22.6, fb:0, u:'cup', g:100 },
  { id:'mentega',       n:'Mentega',                    c:'lemak', k:717, p:0.9, ch:0.1, f:81.1, fb:0, u:'sdm', g:14 },
  { id:'margarin',      n:'Margarin',                   c:'lemak', k:717, p:0.2, ch:0.7, f:80.5, fb:0, u:'sdm', g:14 },
  { id:'gula-pasir',    n:'Gula pasir',                 c:'lemak', k:387, p:0, ch:99.9, f:0, fb:0, u:'sdm', g:12 },
  { id:'gula-merah',    n:'Gula merah',                 c:'lemak', k:386, p:0, ch:95.0, f:0, fb:0, u:'sdm', g:15 },
  { id:'madu',          n:'Madu',                       c:'lemak', k:304, p:0.3, ch:82.4, f:0, fb:0.2, u:'sdm', g:21 },
  { id:'kecap-manis',   n:'Kecap manis',                c:'lemak', k:186, p:2.0, ch:44.0, f:0.3, fb:0.5, u:'sdm', g:15 },
  { id:'saus-sambal',   n:'Saus sambal',                c:'lemak', k:95,  p:1.3, ch:21.0, f:0.5, fb:1.0, u:'sdm', g:15 },
  { id:'mayones',       n:'Mayones',                    c:'lemak', k:680, p:1.0, ch:0.6, f:75.0, fb:0, u:'sdm', g:14 },
  { id:'kelapa-parut',  n:'Kelapa parut',               c:'lemak', k:354, p:3.3, ch:15.2, f:33.5, fb:9.5, u:'sdm', g:15 },

  /* ---------- MAKANAN JADI ---------- */
  { id:'soto-ayam',     n:'Soto ayam',                  c:'jadi', k:74,  p:4.8, ch:4.5, f:4.2, fb:0.5, u:'mangkok', g:300 },
  { id:'bakso',         n:'Bakso sapi + kuah',          c:'jadi', k:96,  p:7.4, ch:5.0, f:5.0, fb:0.3, u:'mangkok', g:300 },
  { id:'sate-ayam',     n:'Sate ayam + bumbu',          c:'jadi', k:225, p:20.0, ch:8.0, f:12.5, fb:0.5, u:'tusuk', g:30 },
  { id:'gadogado',      n:'Gado-gado',                  c:'jadi', k:133, p:5.5, ch:11.0, f:7.8, fb:3.0, u:'porsi', g:300 },
  { id:'pecel',         n:'Pecel sayur',                c:'jadi', k:120, p:4.5, ch:12.0, f:6.5, fb:3.2, u:'porsi', g:300 },
  { id:'rendang',       n:'Rendang sapi',               c:'jadi', k:193, p:23.0, ch:4.0, f:9.5, fb:0, u:'porsi', g:100 },
  { id:'ayam-opor',     n:'Ayam opor',                  c:'jadi', k:165, p:18.0, ch:3.5, f:9.0, fb:0.2, u:'potong', g:100 },
  { id:'sambal-goreng', n:'Sambal goreng ati',          c:'jadi', k:190, p:12.0, ch:7.0, f:12.5, fb:1.0, u:'porsi', g:100 },
  { id:'sayur-lodeh',   n:'Sayur lodeh',                c:'jadi', k:88,  p:2.0, ch:6.0, f:6.3, fb:1.8, u:'mangkok', g:200 },
  { id:'capcay',        n:'Capcay',                     c:'jadi', k:75,  p:3.5, ch:8.0, f:3.5, fb:2.0, u:'porsi', g:200 },
  { id:'perkedel',      n:'Perkedel kentang',           c:'jadi', k:148, p:4.0, ch:17.0, f:7.5, fb:1.2, u:'buah', g:50 },
  { id:'tempe-mendoan', n:'Tempe mendoan',              c:'jadi', k:245, p:12.0, ch:20.0, f:13.0, fb:2.0, u:'lembar', g:40 },
  { id:'pisang-goreng', n:'Pisang goreng',              c:'jadi', k:230, p:2.0, ch:33.0, f:10.5, fb:2.0, u:'buah', g:45 },
  { id:'martabak',      n:'Martabak manis',             c:'jadi', k:341, p:6.0, ch:48.0, f:13.5, fb:1.0, u:'potong', g:80 },
  { id:'pizza',         n:'Pizza',                      c:'jadi', k:266, p:11.0, ch:33.0, f:10.0, fb:2.3, u:'slice', g:100 },
  { id:'burger',        n:'Burger ayam',                c:'jadi', k:245, p:13.0, ch:25.0, f:10.0, fb:1.5, u:'buah', g:150 },
  { id:'ayam-kfc',      n:'Ayam goreng tepung',         c:'jadi', k:290, p:20.0, ch:11.0, f:18.5, fb:0.5, u:'potong', g:100 },
  { id:'kentang-goreng',n:'Kentang goreng (fries)',     c:'jadi', k:312, p:3.4, ch:41.0, f:15.0, fb:3.8, u:'porsi', g:110 },
  { id:'nasi-padang',   n:'Nasi padang lengkap',        c:'jadi', k:197, p:8.0, ch:24.0, f:8.0, fb:1.0, u:'porsi', g:400 },
  { id:'nasi-ayam',     n:'Nasi ayam geprek',           c:'jadi', k:210, p:9.0, ch:25.0, f:8.0, fb:0.8, u:'porsi', g:350 },
  { id:'bubur-ayam',    n:'Bubur ayam',                 c:'jadi', k:115, p:5.5, ch:17.0, f:2.5, fb:0.3, u:'mangkok', g:300 },
  { id:'ketoprak',      n:'Ketoprak',                   c:'jadi', k:145, p:6.0, ch:17.0, f:6.0, fb:2.5, u:'porsi', g:300 },
  { id:'siomay',        n:'Siomay / batagor',           c:'jadi', k:175, p:8.0, ch:18.0, f:8.0, fb:1.0, u:'porsi', g:200 },

  /* ---------- CAMILAN ---------- */
  { id:'keripik',       n:'Keripik kentang',            c:'camilan', k:536, p:7.0, ch:53.0, f:34.0, fb:4.0, u:'bungkus', g:50 },
  { id:'biskuit',       n:'Biskuit',                    c:'camilan', k:452, p:6.9, ch:67.0, f:17.0, fb:2.5, u:'buah', g:10 },
  { id:'cokelat',       n:'Cokelat batang',             c:'camilan', k:546, p:5.0, ch:59.0, f:31.0, fb:3.4, u:'blok', g:25 },
  { id:'donat',         n:'Donat',                      c:'camilan', k:421, p:5.0, ch:51.0, f:22.0, fb:1.5, u:'buah', g:60 },
  { id:'kue-basah',     n:'Kue basah (risoles, dll)',   c:'camilan', k:250, p:4.0, ch:35.0, f:10.0, fb:1.0, u:'buah', g:50 },
  { id:'es-krim',       n:'Es krim',                    c:'camilan', k:207, p:3.5, ch:23.6, f:11.0, fb:0.7, u:'scoop', g:65 },
  { id:'popcorn',       n:'Popcorn',                    c:'camilan', k:387, p:12.9, ch:77.8, f:4.5, fb:14.5, u:'cup', g:25 },

  /* ---------- MINUMAN ---------- */
  { id:'air',           n:'Air putih',                  c:'minum', k:0, p:0, ch:0, f:0, fb:0, u:'gelas', g:250 },
  { id:'kopi-hitam',    n:'Kopi hitam tanpa gula',      c:'minum', k:2, p:0.1, ch:0, f:0, fb:0, u:'cangkir', g:200 },
  { id:'kopi-susu',     n:'Kopi susu (es)',             c:'minum', k:56, p:1.2, ch:9.0, f:1.6, fb:0, u:'gelas', g:250 },
  { id:'teh-manis',     n:'Teh manis',                  c:'minum', k:30, p:0, ch:7.5, f:0, fb:0, u:'gelas', g:250 },
  { id:'teh-tawar',     n:'Teh tawar',                  c:'minum', k:1, p:0, ch:0.2, f:0, fb:0, u:'gelas', g:250 },
  { id:'soda',          n:'Minuman soda',               c:'minum', k:41, p:0, ch:10.6, f:0, fb:0, u:'kaleng', g:330 },
  { id:'jus-jeruk',     n:'Jus jeruk',                  c:'minum', k:45, p:0.7, ch:10.4, f:0.2, fb:0.2, u:'gelas', g:250 },
  { id:'es-teh-manis',  n:'Es teh manis',               c:'minum', k:33, p:0, ch:8.3, f:0, fb:0, u:'gelas', g:300 },
  { id:'susu-coklat',   n:'Susu coklat',                c:'minum', k:83, p:3.1, ch:12.0, f:2.5, fb:0.5, u:'kotak', g:200 },
  { id:'air-kelapa',    n:'Air kelapa',                 c:'minum', k:19, p:0.7, ch:3.7, f:0.2, fb:1.1, u:'gelas', g:250 },
];

/* Latihan / aktivitas: MET × berat(kg) × jam = kkal terbakar */
window.ACTIVITIES = [
  { id:'jalan-santai',  n:'Jalan santai',            met:3.0,  icon:'jalan' },
  { id:'jalan-cepat',   n:'Jalan cepat / brisk walk',met:4.3,  icon:'jalan-cepat' },
  { id:'jogging',       n:'Jogging',                 met:7.0,  icon:'lari' },
  { id:'sepeda',        n:'Bersepeda santai',        met:5.8,  icon:'sepeda' },
  { id:'renang',        n:'Berenang',                met:8.0,  icon:'renang' },
  { id:'angkat-beban',  n:'Angkat beban / gym',      met:5.0,  icon:'otot' },
  { id:'hiit',          n:'HIIT / tabata',           met:8.5,  icon:'api' },
  { id:'yoga',          n:'Yoga',                    met:2.5,  icon:'yoga' },
  { id:'senam',         n:'Senam / aerobik',         met:5.5,  icon:'senam' },
  { id:'naik-tangga',   n:'Naik tangga',             met:8.8,  icon:'tangga' },
  { id:'kerja-rumah',   n:'Bersih-bersih rumah',     met:3.5,  icon:'bersih' },
  { id:'berkebun',      n:'Berkebun',                met:3.8,  icon:'kebun' },
];

/* Varian diet — dipakai mesin untuk menyusun rencana */
window.DIET_PLANS = [
  {
    id:'seimbang', name:'Defisit Seimbang', tag:'Paling aman', icon:'salad',
    deficit:400, proteinPerKg:1.6, carbPct:45, fatPct:30,
    fasting:null,
    desc:'Defisit sedang 400 kkal/hari, pembagian gizi seimbang. Cocok untuk pemula dan untuk jangka panjang.',
    cocok:'Baru pertama kali diet, ingin turun pelan tapi konsisten, atau mudah lemas kalau defisitnya besar.',
    pro:['Paling mudah dijalani','Otot terjaga','Tidak bikin lemas'],
    con:['Turun relatif pelan (±0,4 kg/minggu)']
  },
  {
    id:'moderat', name:'Defisit Moderat', tag:'Seimbang cepat', icon:'piring',
    deficit:550, proteinPerKg:1.8, carbPct:40, fatPct:30,
    fasting:null,
    desc:'Defisit 550 kkal/hari. Lebih cepat dari seimbang, masih cukup nyaman kalau protein dijaga.',
    cocok:'Sudah terbiasa diet, disiplin makan, dan ingin progres lebih cepat dari rencana seimbang.',
    pro:['Turun ±0,5 kg/minggu','Nuansa makan masih normal'],
    con:['Butuh disiplin lebih','Rentan lapar sore']
  },
  {
    id:'if168', name:'IF 16:8', tag:'Populer', icon:'timer',
    deficit:400, proteinPerKg:1.8, carbPct:40, fatPct:30,
    fasting:{ start:'12:00', end:'20:00', label:'16 jam puasa' },
    desc:'Jendela makan 8 jam (12.00–20.00), puasa 16 jam. Defisit datang dari berkurangnya kesempatan makan.',
    cocok:'Sibuk pagi dan tidak biasa sarapan, ingin aturan makan sederhana; bukan penderita maag parah.',
    pro:['Jadwal makan sederhana','Banyak testimoni positif','Fleksibel jamnya'],
    con:['Awal-awal pusing','Tidak cocok kalau punya maag parah','Sulit sarapan bareng keluarga']
  },
  {
    id:'if186', name:'IF 18:6', tag:'Lebih ketat', icon:'jam',
    deficit:450, proteinPerKg:1.9, carbPct:38, fatPct:30,
    fasting:{ start:'13:00', end:'19:00', label:'18 jam puasa' },
    desc:'Jendela makan 6 jam (13.00–19.00). Untuk yang sudah terbiasa puasa dan ingin progres lebih cepat.',
    cocok:'Sudah terbiasa puasa atau IF 16:8 dan tidak masalah makan dalam jendela yang pendek.',
    pro:['Defisit lebih mudah tercapai','Ritme makan jelas'],
    con:['Susah untuk makan banyak dalam 6 jam','Butuh adaptasi 1–2 minggu']
  },
  {
    id:'if1410', name:'IF 14:10', tag:'Ramah pemula', icon:'pagi',
    deficit:350, proteinPerKg:1.7, carbPct:45, fatPct:28,
    fasting:{ start:'09:00', end:'19:00', label:'14 jam puasa' },
    desc:'Jendela makan 10 jam (09.00–19.00). Versi paling ringan dari puasa intermiten.',
    cocok:'Baru pertama kali mencoba IF, masih ingin sarapan, atau gampang lapar kalau puasa terlalu lama.',
    pro:['Paling mudah diadaptasi','Masih bisa sarapan','Bagus untuk pemula IF'],
    con:['Progres lebih lambat']
  },
  {
    id:'lowcarb', name:'Rendah Karbo', tag:'Karbo rendah', icon:'steak',
    deficit:450, proteinPerKg:2.0, carbPct:20, fatPct:45,
    fasting:null,
    desc:'Karbohidrat diturunkan ke ±20% kalori, protein & lemak naik. Membantu kontrol nafsu makan.',
    cocok:'Sensitif gula atau mudah ngantuk setelah nasi, jarang makan di luar, bukan atlet intensitas tinggi.',
    pro:['Cepat kenyang','Cocok kalau sensitif gula','Bisa turun cepat di awal'],
    con:['Sulit makan di luar','Bisa lemas saat olahraga berat','Awal bisa pusing (flu karbo)']
  },
  {
    id:'highprotein', name:'Tinggi Protein', tag:'Jaga otot', icon:'otot',
    deficit:450, proteinPerKg:2.2, carbPct:38, fatPct:30,
    fasting:null,
    desc:'Protein dinaikkan ±2,2 g/kg supaya otot tetap terjaga saat defisit. Cocok kalau rutin angkat beban.',
    cocok:'Rutin latihan beban atau olahraga kekuatan, ingin menjaga otot, dan tidak masalah makan banyak protein.',
    pro:['Otot terjaga maksimal','Paling kenyang','Metabolisme terbantu'],
    con:['Butuh banyak sumber protein','Biaya makan naik']
  },
  {
    id:'52', name:'Puasa 5:2', tag:'Fleksibel', icon:'malam',
    deficit:0, proteinPerKg:1.7, carbPct:45, fatPct:28,
    fasting:null, fasting52:true,
    desc:'5 hari makan normal, 2 hari dibatasi ±500–600 kkal. Rata-rata defisit mingguan ±300–400 kkal/hari.',
    cocok:'Tidak mau menghitung kalori tiap hari, butuh fleksibilitas saat acara sosial, dan kuat menjalani hari puasa.',
    pro:['Tidak perlu hitung tiap hari','Fleksibel untuk sosial','Cocok yang benci hitungan harian'],
    con:['Hari puasa berat','Sulit kalau kerja fisik','Perlu perencanaan hari puasa']
  },
];