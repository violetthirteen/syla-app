/* ==========================================================================
   weather.js — Ramalan cuaca hari ini (Open-Meteo, tanpa API key)
   Alur: pakai cache lokal dulu (langsung tampil), lalu perbarui dari jaringan.
   Saat offline, data terakhir tetap ditampilkan beserta jam pengambilannya.
   ========================================================================== */

const Weather = (function(){
  'use strict';

  const KEY = 'syla.weather.v1';
  const TTL = 30 * 60 * 1000;       /* anggap segar selama 30 menit */
  const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';

  /* ---------- Kode cuaca WMO → label & ikon ---------- */

  const CODES = {
    0:  ['Cerah',            'cerah'],
    1:  ['Cerah berawan',    'cerah-berawan'],
    2:  ['Berawan',          'berawan'],
    3:  ['Mendung',          'berawan'],
    45: ['Berkabut',         'berkabut'],
    48: ['Berkabut',         'berkabut'],
    51: ['Gerimis',          'gerimis'],
    53: ['Gerimis',          'gerimis'],
    55: ['Gerimis lebat',    'gerimis'],
    56: ['Gerimis',          'gerimis'],
    57: ['Gerimis lebat',    'gerimis'],
    61: ['Hujan ringan',     'hujan'],
    63: ['Hujan',            'hujan'],
    65: ['Hujan lebat',      'hujan-lebat'],
    66: ['Hujan',            'hujan'],
    67: ['Hujan lebat',      'hujan-lebat'],
    71: ['Salju ringan',     'hujan'],
    73: ['Salju',            'hujan'],
    75: ['Salju lebat',      'hujan-lebat'],
    77: ['Butiran salju',    'hujan'],
    80: ['Hujan lokal',      'hujan'],
    81: ['Hujan lokal',      'hujan'],
    82: ['Hujan lebat',      'hujan-lebat'],
    85: ['Hujan salju',      'hujan'],
    86: ['Hujan salju',      'hujan-lebat'],
    95: ['Hujan petir',      'petir'],
    96: ['Hujan petir',      'petir'],
    99: ['Hujan petir',      'petir'],
  };

  function describe(code, isDay){
    const row = CODES[code] || ['Berawan', 'berawan'];
    let label = row[0], icon = row[1];
    /* malam yang cerah tetap terlihat cerah di langit */
    if(isDay === 0 && (code === 0 || code === 1)) icon = 'malam';
    return { label, icon };
  }

  /* ---------- Cache ---------- */

  function readCache(){
    try {
      const raw = localStorage.getItem(KEY);
      if(!raw) return null;
      const v = JSON.parse(raw);
      if(!v || !v.wx || !isFinite(v.lat) || !isFinite(v.lng)) return null;
      return v;
    } catch(_){ return null; }
  }

  function writeCache(v){
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch(_){}
  }

  const samePlace = (a, b) =>
    !!a && !!b && Math.abs(a.lat - b.lat) < 0.02 && Math.abs(a.lng - b.lng) < 0.02;

  /* Data siap-tampil untuk lokasi ini (boleh kedaluwarsa). */
  function get(lat, lng){
    const c = readCache();
    if(!c || !samePlace(c, { lat, lng })) return null;
    return Object.assign({ age: Date.now() - (c.at || 0) }, c);
  }

  function isFresh(c){ return !!c && c.age < TTL; }

  /* ---------- Normalisasi respons Open-Meteo ---------- */

  function pick(arr, i, dflt){
    return Array.isArray(arr) && arr[i] != null && isFinite(arr[i]) ? arr[i] : dflt;
  }

  function parse(json, lat, lng){
    const cur = json.current || {};
    const d = json.daily || {};
    const h = json.hourly || {};
    const now = Date.now();

    const code = cur.weather_code != null ? cur.weather_code : pick(d.weather_code, 0, 2);
    const isDay = cur.is_day != null ? cur.is_day : 1;
    const desc = describe(code, isDay);

    /* peluang hujan terdekat dari 6 jam ke depan */
    let rainSoon = null, rainAt = null;
    if(Array.isArray(h.time) && Array.isArray(h.precipitation_probability)){
      const start = h.time.findIndex(t => Date.parse(t) >= now - 30 * 60 * 1000);
      if(start >= 0){
        for(let i = start; i < Math.min(start + 6, h.time.length); i++){
          const p = h.precipitation_probability[i];
          if(p != null && (rainSoon == null || p > rainSoon)){
            rainSoon = p;
            rainAt = h.time[i];
          }
        }
      }
    }

    return {
      code, isDay,
      label: desc.label,
      icon: desc.icon,
      time: cur.time || null,
      temp: cur.temperature_2m != null ? cur.temperature_2m : pick(d.temperature_2m_max, 0, null),
      feels: cur.apparent_temperature != null ? cur.apparent_temperature : null,
      humidity: cur.relative_humidity_2m != null ? cur.relative_humidity_2m : null,
      wind: cur.wind_speed_10m != null ? cur.wind_speed_10m : null,
      rainChance: d.precipitation_probability_max && d.precipitation_probability_max[0] != null
        ? d.precipitation_probability_max[0] : rainSoon,
      rainSoon, rainAt,
      tmax: pick(d.temperature_2m_max, 0, null),
      tmin: pick(d.temperature_2m_min, 0, null),
      rainSum: pick(d.precipitation_sum, 0, null),
      sunrise: (d.sunrise && d.sunrise[0]) || null,
      sunset: (d.sunset && d.sunset[0]) || null,
      fetchedAt: new Date().toISOString(),
    };
  }

  /* ---------- Zona waktu ---------- */

  /* Places menyimpan offset (7/8/9), Open-Meteo butuh nama IANA. */
  const TZ = { 7: 'Asia/Jakarta', 8: 'Asia/Makassar', 9: 'Asia/Jayapura' };
  function tzName(tz){
    if(typeof tz === 'string' && tz.indexOf('/') > 0) return tz;
    return TZ[tz] || 'auto';
  }

  /* ---------- Ambil dari jaringan ---------- */

  let inflight = null;

  function request(lat, lng, tz){
    const q = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lng),
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,is_day',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,sunrise,sunset',
      hourly: 'precipitation_probability',
      timezone: tzName(tz),
      forecast_days: '2',
      wind_speed_unit: 'kmh',
    });

    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 9000) : null;

    return fetch(ENDPOINT + '?' + q.toString(), {
      mode: 'cors',
      credentials: 'omit',
      signal: ctrl ? ctrl.signal : undefined,
    })
      .then(res => {
        if(!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(json => {
        if(!json || !json.current) throw new Error('Data kosong');
        const wx = parse(json, lat, lng);
        const rec = { lat, lng, tz: tz || null, at: Date.now(), wx };
        writeCache(rec);
        return Object.assign({ age: 0 }, rec);
      })
      .finally(() => { if(timer) clearTimeout(timer); });
  }

  /* Ambil data terbaru. `done` dipanggil dengan cache (atau null) bila gagal.
     Tidak pernah melempar galat ke pemanggil. */
  let inflightKey = null;
  const failedAt = {};          /* key → waktu gagal terakhir */
  const RETRY_MS = 2 * 60 * 1000;

  function refresh(place, done, force){
    const lat = place && +place.lat;
    const lng = place && +place.lng;
    if(!isFinite(lat) || !isFinite(lng)){ if(done) done(null); return Promise.resolve(null); }

    const cached = get(lat, lng);
    if(isFresh(cached)){ if(done) done(cached); return Promise.resolve(cached); }

    const key = lat.toFixed(3) + ',' + lng.toFixed(3);

    /* Baru saja gagal: jangan ganggu jaringan lagi, cukup pakai cache.
       Tombol "Perbarui" memakai force=true untuk mencoba sekali lagi. */
    if(!force && failedAt[key] && Date.now() - failedAt[key] < RETRY_MS){
      if(done) done(cached);
      return Promise.resolve(cached);
    }

    /* Permintaan yang sama sedang berjalan: ikut menunggu hasilnya, tapi
       callback pemanggil baru tetap dipanggil. */
    if(inflight && inflightKey === key){
      return inflight.then(rec => { if(done) done(rec); return rec; });
    }

    inflightKey = key;
    inflight = request(lat, lng, place.tz)
      .then(rec => { delete failedAt[key]; if(done) done(rec); return rec; })
      .catch(() => { failedAt[key] = Date.now(); if(done) done(cached); return cached; })
      .finally(() => { inflight = null; inflightKey = null; });

    return inflight;
  }

  /* ---------- Teks bantuan ---------- */

  function advice(wx){
    if(!wx) return '';
    const rain = wx.rainChance != null ? wx.rainChance : wx.rainSoon;
    if(rain != null && rain >= 70) return 'Bawa payung — peluang hujan tinggi hari ini.';
    if(rain != null && rain >= 40) return 'Sedia payung kecil, bisa turun hujan.';
    if(wx.tmax != null && wx.tmax >= 33) return 'Panas — minum lebih sering dari biasanya.';
    if(wx.wind != null && wx.wind >= 35) return 'Angin cukup kencang, hati-hati saat bersepeda.';
    if(wx.tmin != null && wx.tmin <= 20) return 'Pagi terasa dingin, pakai jaket tipis.';
    return 'Cuaca bersahabat untuk jalan kaki.';
  }

  /* Jam lokal lokasi dari string ISO Open-Meteo (tanpa offset). */
  function hhmm(iso){
    if(!iso) return '';
    const m = String(iso).match(/T(\d{2}):(\d{2})/);
    return m ? m[1] + ':' + m[2] : '';
  }

  return { describe, get, refresh, advice, hhmm, TTL, KEY };
})();

window.Weather = Weather;
