/* ==========================================================================
   plate.js — Animasi piring penyajian
   Menampilkan bentuk makanan yang sederhana (bukan foto) di atas piring:
   gundukan nasi, potongan lauk, sayuran, buah, gelas minuman, dan seterusnya.
   Semua digambar dengan elemen + CSS, jadi ringan dan tetap tajam di layar
   beresolusi tinggi. Tidak butuh gambar/aset eksternal.
   ========================================================================== */

(function(){
  'use strict';

  /* Nada warna per kategori makanan. `dot` untuk aksen, `tint` untuk latar. */
  const TONE = {
    karbo:   { a:'#fffdf5', b:'#f5eddb', c:'#e4dcc4', dot:'#c98a08', tint:'#fdf3dc' },
    protein: { a:'#ffcbb0', b:'#eb9a6d', c:'#c76c3c', dot:'#dd5c34', tint:'#fdece6' },
    nabati:  { a:'#fdf3d9', b:'#e8cb92', c:'#cfae6e', dot:'#a67c1a', tint:'#f8f1de' },
    sayur:   { a:'#e8f9e9', b:'#aee0a0', c:'#7cc06b', dot:'#3f9d4f', tint:'#e9f7ec' },
    buah:    { a:'#ffe9f1', b:'#f9b3cd', c:'#ee8fb1', dot:'#e0558a', tint:'#fdecf3' },
    lemak:   { a:'#fdf1d8', b:'#eccf92', c:'#d3ad63', dot:'#a06a3c', tint:'#f7efe7' },
    jadi:    { a:'#ffe9cf', b:'#f3bd87', c:'#e09451', dot:'#e07a1f', tint:'#fdf0e2' },
    camilan: { a:'#f4ebff', b:'#d9c0f7', c:'#bd9bee', dot:'#8b5cf6', tint:'#f1ecfe' },
    minum:   { a:'#e4f3ff', b:'#a9d6f8', c:'#6fb8ee', dot:'#2b8fd6', tint:'#e8f4fd' }
  };

  /* Beberapa bahan punya warna khas yang lebih pas daripada warna kategorinya. */
  const OVERRIDE = {
    'nasi-goreng':  { a:'#fdf0d2', b:'#f0cf90', c:'#d9ab5f' },
    'nasi-uduk':    { a:'#fdf8ec', b:'#f2e4c4', c:'#e0cb9d' },
    'nasi-kuning':  { a:'#fff6c9', b:'#f4dc8b', c:'#e2c25c' },
    'roti-tawar':   { a:'#f9e7c4', b:'#ecca95', c:'#d5ac6f' },
    'roti-gandum':  { a:'#f0dcb9', b:'#d9ba8b', c:'#bd9a6d' },
    'roti-gandum-lem': { a:'#f0dcb9', b:'#d9ba8b', c:'#bd9a6d' },
    'cokelat':      { a:'#c4956a', b:'#8d5a35', c:'#5f3a20' },
    'martabak-manis': { a:'#f5dcb2', b:'#d9ab6f', c:'#b98a46' },
    'ikan-salmon':  { a:'#ffd9c4', b:'#f79d78', c:'#e2734c' },
    'alpukat':      { a:'#e9f6cd', b:'#bcdd80', c:'#94bf58' },
    'semangka':     { a:'#ffd9de', b:'#f78b9a', c:'#e85f75' },
    'anggur':       { a:'#eadcfa', b:'#c39be8', c:'#a377d6' },
    'stroberi':     { a:'#ffdbe4', b:'#f78ba4', c:'#e25f7e' },
    'yoghurt':      { a:'#fdfbf4', b:'#f3ecd8', c:'#e2d8bd' },
    'susu-skim':    { a:'#fdfbf4', b:'#f2ece0', c:'#ddd3c2' },
    'susu-full':    { a:'#fffaf0', b:'#f6ecd6', c:'#e3d4b8' },
    'kopi-hitam':   { a:'#c49a74', b:'#8a5f40', c:'#5c3b26' },
    'kopi-susu':    { a:'#edd6b8', b:'#c9a17a', c:'#a3794f' },
    'soda':         { a:'#fdf0cf', b:'#f0c96a', c:'#dca93a' },
    'es-teh-manis': { a:'#fceccd', b:'#edc078', c:'#d69b45' },
    'boba':         { a:'#f4e5d0', b:'#d9b591', c:'#b58b62' }
  };

  function hash(str){
    let h = 2166136261;
    for(let i = 0; i < str.length; i++){
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h % 100000) / 100000;
  }

  function rnd(seed, i){
    const x = Math.sin((seed + i * 0.137) * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  }

  function toneFor(cat){
    return TONE[cat] || TONE.jadi;
  }

  function toneOfFood(food){
    const base = toneFor(food.c);
    const ov = OVERRIDE[food.id];
    return ov ? { ...base, ...ov } : base;
  }

  /* Satu potongan makanan: <i> dengan posisi relatif terhadap pusat piring. */
  function bite(cls, x, y, w, h, delay, rot){
    return '<i class="bite ' + cls + '" style="left:calc(50% + ' + x + 'px);top:calc(50% + ' + y + 'px);' +
      'width:' + w + 'px;height:' + h + 'px;--d:' + (delay || 0) + 's;' +
      (rot ? '--r:' + rot + 'deg;' : '') + '"></i>';
  }

  function shapesFor(food){
    const seed = hash(food.id);
    const j = k => (rnd(seed, k) - 0.5) * 6;

    switch(food.c){
      case 'karbo':
        return [
          bite('mound rice', 0, 5, 72, 48, 0.02),
          bite('dot', -40 + j(1), 22 + j(2), 7, 6, 0.2),
          bite('dot', 39 + j(3), 26 + j(4), 6, 5, 0.26),
          bite('dot', -30 + j(5), 34 + j(6), 5, 4, 0.32)
        ].join('');

      case 'protein':
        return [
          bite('patty', -6, 7, 68, 42, 0.02),
          bite('patty', 27 + j(1), 22 + j(2), 26, 19, 0.14),
          bite('dot', -27 + j(3), 26 + j(4), 7, 5, 0.24),
          bite('dot', 4, 29, 5, 4, 0.28)
        ].join('');

      case 'nabati':
        return [
          bite('cube', -21, 14, 29, 27, 0.02, -9),
          bite('cube', 3, 1, 31, 29, 0.1, 7),
          bite('cube', 15, 21, 25, 23, 0.18, 15)
        ].join('');

      case 'sayur':
        return [
          bite('leaf', -15, 7, 43, 25, 0.02, -27),
          bite('leaf', 13, 2, 41, 24, 0.1, 23),
          bite('leaf', -7, 21, 41, 23, 0.18, 8),
          bite('leaf', 17, 20, 35, 21, 0.26, -15)
        ].join('');

      case 'buah':
        return [
          bite('sphere', -13, 10, 35, 33, 0.02),
          bite('sphere', 17, 17, 27, 26, 0.12),
          bite('sphere', 2, -11, 23, 22, 0.2)
        ].join('');

      case 'lemak':
        return [
          bite('dollop', -2, 8, 53, 37, 0.02),
          bite('sphere', 21, 21, 18, 17, 0.16)
        ].join('');

      case 'jadi':
        return [
          bite('mound', 0, 9, 69, 44, 0.02),
          bite('leaf', -13, -4, 31, 19, 0.16, -29),
          bite('leaf', 13, -6, 27, 17, 0.22, 25),
          bite('dot', -15, 23, 8, 8, 0.28),
          bite('dot', 17, 25, 7, 7, 0.32)
        ].join('');

      case 'camilan':
        return [
          bite('disc', 0, 17, 51, 16, 0.02),
          bite('disc', 0, 4, 47, 15, 0.1),
          bite('disc', 0, -8, 41, 14, 0.18)
        ].join('');

      case 'minum':
        return [
          bite('glass', 0, 2, 42, 60, 0.02)
        ].join('');

      default:
        return bite('mound', 0, 8, 65, 43, 0.02);
    }
  }

  function portionFor(grams){
    const g = Math.max(1, +grams || 100);
    return (0.9 + Math.min(g, 300) / 300 * 0.26).toFixed(3);
  }

  /* ---------- Ikon makanan ----------
     Setiap makanan dipetakan ke nama ikon (Plasticine atau kustom).
     Pencocokan per kata utuh supaya "Bayam" tidak dianggap "ayam". */

  const KEYWORDS = [
    /* Masakan & olahan lebih dulu: kalau panjangnya sama, yang di depan menang
       (mis. "Soto ayam" → soto, bukan ayam). */
    ['nasi goreng','nasi-goreng'], ['bihun goreng','nasi-goreng'], ['bubur','bubur'],
    ['soto','soto'], ['rawon','soto'], ['sayur lodeh','soto'], ['opor','soto'],
    ['rendang','rendang'], ['sate','sate'], ['gado-gado','salad'], ['pecel','salad'],
    ['ketoprak','salad'], ['capcay','salad'], ['geprek','ayam-goreng'],
    ['bakso','bakso'], ['siomay','siomay'], ['batagor','siomay'],
    ['pempek','pempek'], ['martabak','martabak'], ['es krim','eskrim'],
    ['nasi padang','nasi-padang'], ['nasi kuning','nasi'],
    ['jus','jus'], ['air putih','air'], ['boba','boba'], ['soda','soda'],
    ['es teh','teh-cup'], ['teh','teh-cup'], ['kopi','kopi'], ['susu','susu-botol'],
    ['yoghurt','yogurt'], ['yogurt','yogurt'], ['air kelapa','kelapa'],

    ['nasi','nasi'], ['beras','beras'], ['ketupat','ketupat'], ['lontong','ketupat'],
    ['ketan','nasi'], ['mie','mie'], ['bihun','mie'], ['kwetiau','mie'],
    ['sohun','mie'], ['pasta','pasta'], ['makaroni','pasta'],
    ['roti','roti'], ['oat','oat'], ['quinoa','beras'],
    ['seblak','bakso'], ['kerupuk','keripik'], ['kerupuk','keripik'],
    ['bumbu','bumbu'], ['cabai','bumbu'], ['cabe','bumbu'], ['kencur','bumbu'],
    ['jahe','bumbu'], ['bawang','bumbu'], ['merica','bumbu'], ['kemangi','sayur'],
    ['kentang goreng','kentang-goreng'], ['kentang','kentang'],
    ['ubi','ubi'], ['singkong','singkong'], ['talas','ubi'], ['jagung','jagung'],

    ['ayam goreng','ayam-goreng'], ['nugget','nugget'], ['ayam','ayam'],
    ['sapi','steak'], ['kambing','steak'], ['bebek','steak'], ['hati','steak'],
    ['telur','telur'], ['salmon','ikan'], ['ikan','ikan'],
    ['udang','udang'], ['cumi','cumi'], ['sosis','sosis'],
    ['tempe','tempe'], ['tahu','tahu'], ['oncom','tempe'],
    ['edamame','kacang'], ['kedelai','kacang'], ['kacang','kacang'],

    ['bayam','sayur'], ['kangkung','sayur'], ['brokoli','sayur'], ['buncis','sayur'],
    ['labu siam','sayur'], ['kol','kubis'], ['sawi','sayur'], ['tauge','sayur'],
    ['daun singkong','sayur'], ['kacang panjang','sayur'], ['selada','salad'],
    ['wortel','wortel'], ['labu','labu'], ['timun','timun'], ['tomat','tomat'],
    ['terong','terong'], ['jamur','jamur'],

    ['pisang','pisang'], ['apel','apel'], ['jeruk','jeruk'], ['mangga','mangga'],
    ['pepaya','pepaya'], ['semangka','semangka'], ['melon','melon'],
    ['anggur','anggur'], ['alpukat','alpukat'], ['nanas','nanas'], ['pir','pir'],
    ['stroberi','stroberi'], ['salak','salak'], ['duku','duku'], ['kiwi','kiwi'],
    ['kurma','kurma'], ['blueberry','blueberry'],

    ['minyak','minyak'], ['mentega','mentega'], ['margarin','mentega'],
    ['santan','kelapa'], ['kelapa','kelapa'], ['keju','keju'],
    ['gula','gula'], ['madu','madu'], ['kecap','bumbu'], ['saus','bumbu'],
    ['mayones','bumbu'], ['wijen','kacang'], ['almond','kacang'], ['mete','kacang'],

    ['keripik','keripik'], ['biskuit','kukis'], ['kukis','kukis'],
    ['pizza','pizza'], ['cokelat','cokelat'], ['donat','donat'], ['kue','kue'],
    ['bakwan','bakwan'], ['popcorn','popcorn']
  ];

  /* Ikon cadangan per kategori. */
  const CAT_ICON = {
    karbo:'nasi', protein:'ayam', nabati:'tempe', sayur:'sayur', buah:'buah',
    lemak:'minyak', jadi:'soto', camilan:'kukis', minum:'gelas'
  };

  function iconFor(food){
    if(!food) return 'piring';
    const name = ' ' + (food.n || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ') + ' ';
    let best = null, bestLen = 0;
    for(let i = 0; i < KEYWORDS.length; i++){
      const kw = KEYWORDS[i][0];
      if(kw.length > bestLen && name.indexOf(' ' + kw + ' ') !== -1){
        best = KEYWORDS[i][1];
        bestLen = kw.length;
      }
    }
    if(best) return best;
    return CAT_ICON[food.c] || 'piring';
  }

  /* ---------- API ---------- */

  /* Posisi (x, y, skala, rotasi) tiap makanan di piring. Untuk 1 makanan
     tampil penuh di tengah; makin banyak, makin kecil dan tersusun
     bertumpuk mengelilingi piring. */
  const LAYOUTS = {
    1: [[0, 0, 1, 0]],
    2: [[-25, -4, .68, -8], [25, 9, .68, 7]],
    3: [[0, -22, .64, 0], [-28, 15, .64, -10], [28, 16, .64, 9]],
    4: [[-25, -19, .58, -8], [25, -17, .58, 7], [-23, 21, .58, 6], [24, 22, .58, -7]],
    5: [[0, -27, .54, 0], [-29, -7, .54, -9], [29, -5, .54, 8], [-19, 25, .54, 5], [20, 26, .54, -6]],
    6: [[-1, -29, .5, 0], [-29, -12, .5, -8], [29, -10, .5, 8], [-27, 20, .5, 6], [1, 27, .5, 0], [28, 21, .5, -7]],
  };
  function slotFor(i, n){
    if(n <= 6) return (LAYOUTS[n] || LAYOUTS[6])[i % 6];
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [Math.cos(a) * 30, Math.sin(a) * 30, .48, (i % 2 ? 6 : -6)];
  }

  /* stageHTML(food, grams) untuk satu makanan, atau
     stageHTML([{food, grams}], {fresh, active}) untuk beberapa makanan
     sekaligus di satu piring. `fresh` = indeks yang baru masuk (animasi
     jatuh), `active` = indeks yang sedang diatur porsinya. */
  function stageHTML(foodOrItems, gramsOrOpts){
    const isArr = Array.isArray(foodOrItems);
    const arr = isArr ? foodOrItems : (foodOrItems ? [{ food:foodOrItems, grams:gramsOrOpts }] : []);
    const items = arr.filter(x => x && x.food);

    if(!items.length){
      return '<div class="plate-stage">' +
          '<div class="plate-glow"></div>' +
          '<div class="plate">' +
            '<span class="plate-empty" aria-hidden="true">' +
              '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' +
            '</span>' +
          '</div>' +
        '</div>';
    }

    const opts = (gramsOrOpts && typeof gramsOrOpts === 'object') ? gramsOrOpts : {};
    const fresh = (typeof opts.fresh === 'number') ? opts.fresh : -1;
    const active = (typeof opts.active === 'number') ? opts.active : -1;
    const n = items.length;
    const tones = items.map(x => toneOfFood(x.food));
    const glowIdx = active >= 0 ? active : (fresh >= 0 ? fresh : 0);
    const glow = tones[Math.max(0, Math.min(n - 1, glowIdx))].dot;

    const html = items.map((x, i) => {
      const s = slotFor(i, n);
      const t = tones[i];
      return '<div class="plate-item' + (i === fresh ? ' fresh' : '') + (i === active ? ' active' : '') +
        '" style="--x:' + s[0] + 'px;--y:' + s[1] + 'px;--sc:' + s[2] + ';--rot:' + s[3] + 'deg;--gi:' + i +
        ';--c1:' + t.a + ';--c2:' + t.b + ';--c3:' + t.c + '">' +
        '<div class="plate-stack" style="--portion:' + portionFor(x.grams || x.food.g || 100) + '">' + shapesFor(x.food) + '</div>' +
      '</div>';
    }).join('');

    return '<div class="plate-stage has-food' + (n > 1 ? ' multi' : '') + '">' +
        '<div class="plate-glow" style="--glow:' + glow + '"></div>' +
        '<div class="plate">' +
          '<div class="plate-steam" aria-hidden="true"><i></i><i></i><i></i></div>' +
          '<div class="plate-food"><div class="plate-items">' + html + '</div></div>' +
        '</div>' +
      '</div>';
  }

  /* Atur porsi makanan yang sedang aktif (atau yang pertama). */
  function setPortion(stageEl, grams){
    if(!stageEl) return;
    const stack = stageEl.querySelector('.plate-item.active .plate-stack') ||
                  stageEl.querySelector('.plate-item .plate-stack');
    if(stack) stack.style.setProperty('--portion', portionFor(grams));
  }

  window.Plate = {
    stageHTML: stageHTML,
    setPortion: setPortion,
    icon: iconFor,
    tone: toneFor,
    toneOfFood: toneOfFood
  };
})();