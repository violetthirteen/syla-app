/* ==========================================================================
   icons.js — Registri ikon "SYLA"
   Dua sumber, satu pemanggilan:
   · icons8/plasticine/*.png → ikon Plasticine resmi yang memang cocok
   · icons/custom/*.svg      → ikon kustom bergaya Plasticine (dibuat sendiri)
   Pemakaian: Ic('tempe', 22) → <img>  ·  Glyph('check', 16) → SVG garis
   ========================================================================== */

(function(){
'use strict';

/* Nama yang tersedia sebagai PNG Plasticine (Icons8). */
const PLASTICINE = new Set([
  'air','alpukat','anggur','ayam','bawang','bekal','bit','buah','burger','catatan',
  'cermin','cokelat','donat','eskrim','ikan','jadwal','jagung','jam','jamur','jeruk',
  'kacang-tanah','kasur','keju','kentang-goreng','kentang','kiwi','kopi','kroisan',
  'kubis','kue','kukis','mie','nasi','olahraga','pagi','pancuran','persik','pir',
  'pisang','puasa','rencana','restoran','sabun','salad','sayur','semangka','sisir',
  'steak','stroberi','sushi','susu-botol','teh-cup','telur','terong','timer',
  'tomat','wortel'
]);

function src(name){
  return PLASTICINE.has(name)
    ? 'icons8/plasticine/' + name + '.png'
    : 'icons/custom/' + name + '.svg';
}

/* Ikon penuh (berwarna, gaya tanah liat). */
function Ic(name, size, extra){
  const s = size || 20;
  return '<img class="ic' + (extra ? ' ' + extra : '') + '" src="' + src(name) +
    '" width="' + s + '" height="' + s + '" alt="" aria-hidden="true" draggable="false">';
}

/* Glyph garis untuk kontrol kecil; warna ikut teks. */
const GLYPH = {
  chevron: '<path d="m9.5 6 6 6-6 6"/>',
  clock:   '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.4V12l3 1.9"/>',
  check:   '<path d="m5 12.5 5 5 9-11"/>',
  up:      '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
  down:    '<path d="M12 5v14"/><path d="m6 13 6 6 6-6"/>',
  plus:    '<path d="M12 5v14"/><path d="M5 12h14"/>',
  close:   '<path d="M18 6 6 18M6 6l12 12"/>',
  play:    '<path d="M8.6 5.6 18.8 12 8.6 18.4z" fill="currentColor"/>',
  bell:    '<path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6"/><path d="M10.4 20a2 2 0 0 0 3.2 0"/>',
  back:    '<path d="M15 5l-7 7 7 7"/>',
  search:  '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.4 4.4"/>',
  bookmark:'<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1Z"/>'
};

function Glyph(name, size){
  const s = size || 18;
  return '<svg class="gl" viewBox="0 0 24 24" width="' + s + '" height="' + s +
    '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true">' + (GLYPH[name] || '') + '</svg>';
}

window.Ic = Ic;
window.Glyph = Glyph;
window.ICON_SRC = src;

})();
