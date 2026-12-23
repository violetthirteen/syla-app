/* ==========================================================================
   prayer.js — Jadwal sholat dari posisi matahari (tanpa internet, tanpa API)

   Dasarnya astronomi standar yang dipakai badan hisab:
   · Deklinasi matahari & equation of time dihitung dari bujur ekliptika
     (rumus low-precision Meeus, galat < 0,01° — jauh lebih kecil dari
     selisih satu menit waktu).
   · Dzuhur = 12 + zona − bujur/15 − equation of time.
   · Subuh/Isya memakai sudut depresi matahari (Kemenkes RI: 20° / 18°).
   · Ashar memakai panjang bayangan (madzhab Syafi'i: 1× tinggi benda).
   · Maghrib = terbenam + 2 menit ihtiyati (kehati-hatian), seperti
     kebiasaan jadwal resmi di Indonesia.

   Semua hasil dalam MENIT sejak tengah malam (boleh pecahan), waktu lokal
   perangkat. Modul ini murni hitungan, tanpa DOM.
   ========================================================================== */

(function(){
'use strict';

const RAD = Math.PI / 180;
const KAABA = { lat: 21.422487, lng: 39.826206 };

function sin(d){ return Math.sin(d * RAD); }
function cos(d){ return Math.cos(d * RAD); }
function tan(d){ return Math.tan(d * RAD); }
function asin(x){ return Math.asin(Math.max(-1, Math.min(1, x))) / RAD; }
function acos(x){ return Math.acos(Math.max(-1, Math.min(1, x))) / RAD; }
function atan2(y, x){ return Math.atan2(y, x) / RAD; }

/* Metode sudut. `ishaMin` = Isya dihitung dari Maghrib (menit), dipakai
   Umm al-Qura yang tidak memakai sudut. */
const METHODS = {
  kemenkes: { fajr:20,   isha:18,   label:'Kemenkes RI',        note:'20° / 18° — dipakai jadwal resmi Indonesia' },
  mwl:      { fajr:18,   isha:17,   label:'Muslim World League', note:'18° / 17° — Eropa & Asia' },
  isna:     { fajr:15,   isha:15,   label:'ISNA',               note:'15° / 15° — Amerika Utara' },
  egypt:    { fajr:19.5, isha:17.5, label:'Mesir',              note:'19.5° / 17.5°' },
  makkah:   { fajr:18.5, ishaMin:90, label:'Umm al-Qura',       note:'18.5° / Isya 90 menit setelah Maghrib' },
  karachi:  { fajr:18,   isha:18,   label:'Karachi',            note:'18° / 18° — Asia Selatan' },
};

/* ---------- Posisi matahari ---------- */

function julianDay(y, m, d){
  if(m <= 2){ y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

/* Deklinasi (derajat) + equation of time (menit) untuk satu hari.
   `jd` sebaiknya JD pada 0h UT tanggal tersebut. */
function sunPosition(jd){
  const D = jd - 2451545.0;
  const g = (357.529 + 0.98560028 * D) % 360;              /* anomali rata-rata */
  const q = (280.459 + 0.98564736 * D) % 360;              /* bujur rata-rata */
  const L = (q + 1.915 * sin(g) + 0.020 * sin(2 * g)) % 360; /* bujur ekliptika */
  const e = 23.439 - 0.00000036 * D;                        /* kemiringan ekliptika */
  const RA = atan2(cos(e) * sin(L), cos(L)) / 15;           /* jam */
  const dec = asin(sin(e) * sin(L));
  let eqt = q / 15 - RA;                                    /* jam */
  /* bungkus ke −12..+12 jam */
  eqt = ((eqt + 12) % 24 + 24) % 24 - 12;
  return { dec, eqt: eqt * 60 };
}

/* Sudut jam (derajat) saat matahari berada pada ketinggian `alt`. */
function hourAngle(alt, lat, dec){
  const c = (sin(alt) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec));
  if(c > 1 || c < -1) return null;   /* matahari tidak pernah mencapai ketinggian itu */
  return acos(c);
}

/* ---------- Inti ---------- */

/* opts: { lat, lng, method, asrFactor, tz, elevation, ihtiyati } */
function times(date, opts){
  const o = opts || {};
  const lat = +o.lat, lng = +o.lng;
  if(!isFinite(lat) || !isFinite(lng)) return null;

  const met = METHODS[o.method] || METHODS.kemenkes;
  const tz = o.tz != null ? +o.tz : -date.getTimezoneOffset() / 60;
  const elev = Math.max(0, +o.elevation || 0);
  const ih = o.ihtiyati != null ? +o.ihtiyati : 2;      /* menit kehati-hatian */

  /* JD pada 0h UT, lalu geser ke tengah hari lokal supaya deklinasi
     mewakili hari itu di lokasi pengguna (selisih bujur ≤ 0,25 hari). */
  const jd0 = julianDay(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const jd = jd0 + 0.5 - lng / 360;

  const sp = sunPosition(jd);
  const dec = sp.dec;
  const noon = 12 + tz - lng / 15 - sp.eqt / 60;        /* jam lokal */

  /* koreksi ketinggian horizon karena ketinggian tempat (dip) */
  const dip = elev > 0 ? -1.76 * Math.sqrt(elev) / 60 : 0;
  const horizon = -0.833 + dip;

  function at(alt){
    const H = hourAngle(alt, lat, dec);
    return H == null ? null : H / 15;                   /* jam */
  }

  const hSun   = at(horizon);
  const hFajr  = at(-met.fajr);
  const hIsha  = met.ishaMin != null ? null : at(-met.isha);

  /* Ashar: tinggi matahari saat panjang bayangan = faktor × tinggi benda */
  const f = o.asrFactor != null ? +o.asrFactor : 1;
  const asrAlt = atan2(1, f + tan(Math.abs(lat - dec)));
  const hAsr = at(asrAlt);

  const out = {};
  const put = (k, v) => { out[k] = v == null ? null : v * 60; };

  put('fajr',    hFajr  != null ? noon - hFajr - ih / 60 : null);
  put('sunrise', hSun   != null ? noon - hSun  + ih / 60 : null);
  put('dhuhr',   noon + ih / 60);
  put('asr',     hAsr   != null ? noon + hAsr  + ih / 60 : null);
  put('maghrib', hSun   != null ? noon + hSun  + ih / 60 : null);
  if(met.ishaMin != null){
    out.isha = out.maghrib != null ? out.maghrib + met.ishaMin : null;
  } else {
    put('isha', hIsha != null ? noon + hIsha + ih / 60 : null);
  }

  /* Tengah malam syar'i & sepertiga malam terakhir (untuk tahajud).
     Malam = Maghrib hari ini → Subuh besok. */
  if(out.maghrib != null && out.fajr != null){
    const night = (1440 - out.maghrib) + out.fajr;      /* menit */
    out.midnight  = (out.maghrib + night / 2) % 1440;
    out.lastThird = (out.maghrib + night * 2 / 3) % 1440;
    out.nightMin  = night;
  }

  out.declination = dec;
  out.method = o.method || 'kemenkes';
  out.methodLabel = met.label;
  return out;
}

/* ---------- Bantu tampilan ---------- */

function fmt(min){
  if(min == null || !isFinite(min)) return '—';
  let v = Math.round(min);
  v = ((v % 1440) + 1440) % 1440;
  const h = Math.floor(v / 60), m = v % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

const ORDER = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const LABEL = {
  fajr: 'Subuh', sunrise: 'Syuruq', dhuhr: 'Dzuhur', asr: 'Ashar',
  maghrib: 'Maghrib', isha: 'Isya', midnight: 'Tengah malam', lastThird: 'Sepertiga akhir',
};
const ARAB = {
  fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر',
  maghrib: 'المغرب', isha: 'العشاء',
};

/* Sholat wajib saja (tanpa syuruq) */
const FARD = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

/* Sholat berikutnya. `now` = menit sejak tengah malam.
   Bila semua sudah lewat, kembalikan Subuh besok (nextDay true). */
function next(t, now){
  if(!t) return null;
  for(const k of FARD){
    if(t[k] != null && t[k] > now){
      return { key: k, at: t[k], inMin: t[k] - now, nextDay: false };
    }
  }
  const f = t.fajr;
  if(f == null) return null;
  return { key: 'fajr', at: f, inMin: (1440 - now) + f, nextDay: true };
}

/* Sholat yang sedang berlangsung (dari waktu masuk sampai waktu berikutnya) */
function current(t, now){
  if(!t) return null;
  let last = null;
  for(const k of FARD){
    if(t[k] != null && t[k] <= now) last = k;
  }
  if(!last){
    /* sebelum Subuh: masih "Isya kemarin" */
    return { key: 'isha', since: t.isha, prev: true };
  }
  return { key: last, since: t[last], prev: false };
}

/* Lama waktu sholat saat ini (menit), untuk bilah progres */
function windowOf(t, key){
  if(!t) return null;
  const i = FARD.indexOf(key);
  if(i < 0) return null;
  const start = t[key];
  const end = i < FARD.length - 1 ? t[FARD[i + 1]] : (1440 + t.fajr);
  return { start, end, span: end - start };
}

/* Arah kiblat dari satu titik (derajat dari utara, searah jarum jam) */
function qibla(lat, lng){
  const dLng = KAABA.lng - lng;
  const y = sin(dLng);
  const x = cos(lat) * tan(KAABA.lat) - sin(lat) * cos(dLng);
  let b = atan2(y, x);
  return ((b % 360) + 360) % 360;
}

/* Jarak ke Ka'bah (km), haversine */
function kaabaDistance(lat, lng){
  const R = 6371;
  const dLat = (KAABA.lat - lat) * RAD;
  const dLng = (KAABA.lng - lng) * RAD;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat*RAD) * Math.cos(KAABA.lat*RAD) * Math.sin(dLng/2)**2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/* Arah mata angin dari derajat */
function compass(deg){
  const dirs = ['Utara','Timur Laut','Timur','Tenggara','Selatan','Barat Daya','Barat','Barat Laut'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}

/* Selisih menit antar dua waktu (untuk "2 jam 15 menit lagi") */
function humanGap(min){
  const m = Math.max(0, Math.round(min));
  if(m < 60) return m + ' menit';
  const h = Math.floor(m / 60), r = m % 60;
  return h + ' jam' + (r ? ' ' + r + ' menit' : '');
}

window.Prayer = {
  METHODS, ORDER, FARD, LABEL, ARAB, KAABA,
  times, fmt, next, current, windowOf,
  qibla, kaabaDistance, compass, humanGap,
  sunPosition, julianDay,
};

})();
