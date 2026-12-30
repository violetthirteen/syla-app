/* Pemecah js/quran.js menjadi:
     js/quran-meta.js  — daftar 114 surat
     js/quran-N.js     — ayat surat ke-N (N = 1..114)
   Dipakai supaya teks Al-Qur'an bisa dimuat bertahap (per surat) dan
   preunduh pelan-pelan, tanpa satu unduhan 3,3 MB.
   Jalankan: node tools/split-quran.js */
'use strict';
const fs = require('fs'), vm = require('vm');

const src = fs.readFileSync('js/quran.js', 'utf8');
const sb = { window: {} };
vm.createContext(sb);
vm.runInContext(src, sb);
const Q = sb.window.QURAN;
if(!Q || !Array.isArray(Q.meta) || !Q.ayat) throw new Error('Struktur QURAN tidak ditemukan');

/* quran-meta.js */
let metaJs = '/* Dibuat otomatis oleh tools/split-quran.js dari js/quran.js.\n'
  + '   Daftar 114 surat (nama, arti, jumlah ayat, tempat, deskripsi). */\n'
  + '(function(){\n\'use strict\';\n'
  + 'window.QURAN = window.QURAN || {};\n'
  + 'window.QURAN.meta = ' + JSON.stringify(Q.meta) + ';\n'
  + 'window.QURAN.ayat = window.QURAN.ayat || {};\n'
  + '})();\n';
fs.writeFileSync('js/quran-meta.js', metaJs, 'utf8');

/* quran-N.js */
let totalAyat = 0;
for(let n = 1; n <= 114; n++){
  const arr = Q.ayat[n] || [];
  totalAyat += arr.length;
  const body = '/* Dibuat otomatis oleh tools/split-quran.js. Ayat surat ' + n + '. */\n'
    + '(function(){\n\'use strict\';\n'
    + 'window.QURAN = window.QURAN || {};\n'
    + 'window.QURAN.ayat = window.QURAN.ayat || {};\n'
    + 'window.QURAN.ayat[' + n + '] = ' + JSON.stringify(arr) + ';\n'
    + '})();\n';
  fs.writeFileSync('js/quran-' + n + '.js', body, 'utf8');
}

console.log('OK: quran-meta.js + quran-1..114.js, total ayat = ' + totalAyat);
