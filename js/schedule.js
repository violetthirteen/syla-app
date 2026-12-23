/* ==========================================================================
   schedule.js — Logika jadwal: bentrok, slot senggang, ekspor .ics
   Murni perhitungan, tanpa DOM. Semua jam "HH:MM" dalam waktu lokal.
   ========================================================================== */

const Sched = (function(){

  function toMin(t){
    if(!t) return null;
    const [h, m] = String(t).split(':').map(Number);
    if(isNaN(h) || isNaN(m)) return null;
    return h*60 + m;
  }
  function fromMin(total){
    const v = ((Math.round(total) % 1440) + 1440) % 1440;
    return String(Math.floor(v/60)).padStart(2,'0') + ':' + String(v%60).padStart(2,'0');
  }
  function fmtDur(min){
    if(min == null) return '—';
    if(min < 60) return min + ' mnt';
    const h = Math.floor(min/60), m = min%60;
    return m ? h + ' j ' + m + ' mnt' : h + ' jam';
  }

  /* Tugas yang punya jam -> interval [start, end) dalam menit */
  function timed(task){
    if(!task || !task.start) return null;
    const s = toMin(task.start);
    if(s == null) return null;
    return { start:s, end:s + Math.max(5, task.dur || 30), task };
  }

  function intervals(tasks){
    return (tasks || []).map(timed).filter(Boolean)
      .sort((a,b) => a.start - b.start);
  }

  /* Pasangan tugas yang waktunya bertabrakan */
  function conflicts(tasks){
    const iv = intervals(tasks);
    const out = [];
    for(let i=0; i<iv.length; i++){
      for(let j=i+1; j<iv.length; j++){
        if(iv[j].start >= iv[i].end) break;
        out.push({ a: iv[i].task, b: iv[j].task,
          overlap: Math.min(iv[i].end, iv[j].end) - iv[j].start });
      }
    }
    return out;
  }

  /* Slot senggang di antara jam bangun dan jam tidur.
     return [{start:'HH:MM', end:'HH:MM', minutes:n}] */
  function freeSlots(tasks, fromTime, toTime, minMinutes){
    let from = toMin(fromTime), to = toMin(toTime);
    if(from == null) from = 6*60;
    if(to == null) to = 22*60;
    if(to <= from) to += 1440;                 /* jendela lewat tengah malam */

    /* Tugas bisa jatuh sebelum jendela (mis. jendela 22:00–06:00 dan tugas
       pukul 05:00). Salin juga versi +24 jam agar tetap terhitung sibuk. */
    const busy = [];
    intervals(tasks).forEach(x => {
      [0, 1440, -1440].forEach(shift => {
        const s = x.start + shift, e = x.end + shift;
        const cs = Math.max(from, s), ce = Math.min(to, e);
        if(ce > cs) busy.push({ start: cs, end: ce });
      });
    });
    busy.sort((a,b) => a.start - b.start);

    const merged = [];
    busy.forEach(b => {
      const last = merged[merged.length-1];
      if(last && b.start <= last.end) last.end = Math.max(last.end, b.end);
      else merged.push({ start:b.start, end:b.end });
    });

    const slots = [];
    let cur = from;
    merged.forEach(b => {
      if(b.start - cur > 0) slots.push({ start:cur, end:b.start });
      cur = Math.max(cur, b.end);
    });
    if(to - cur > 0) slots.push({ start:cur, end:to });

    const min = Math.max(1, +minMinutes || 1);
    return slots
      .map(s => ({ start:fromMin(s.start), end:fromMin(s.end), minutes:s.end - s.start }))
      .filter(s => s.minutes >= min);
  }

  /* Cari slot pertama yang muat durasi, mulai dari preferredStart (atau jam bangun) */
  function findSlot(tasks, durMin, preferredStart, fromTime, toTime){
    const slots = freeSlots(tasks, fromTime, toTime, durMin);
    const pref = toMin(preferredStart);
    if(pref != null){
      for(const s of slots){
        const ss = toMin(s.start);
        if(ss <= pref && pref + durMin <= toMin(s.end)){
          return { start: fromMin(pref), end: fromMin(pref + durMin), minutes: durMin };
        }
        if(ss > pref) return { start: s.start, end: fromMin(toMin(s.start) + durMin), minutes: durMin };
      }
    }
    return slots.length ? { start: slots[0].start, end: fromMin(toMin(slots[0].start) + durMin), minutes: durMin } : null;
  }

  /* Sedang ada agenda apa sekarang? Dipakai di halaman Hari Ini */
  function nowState(tasks, nowTime){
    const now = toMin(nowTime);
    const iv = intervals(tasks);
    for(const x of iv){
      if(now >= x.start && now < x.end){
        return { type:'busy', task:x.task, endsAt: fromMin(x.end), leftMin: x.end - now };
      }
    }
    const next = iv.find(x => x.start > now);
    if(next) return { type:'free', next: next.task, startsAt: fromMin(next.start), inMin: next.start - now, gapMin: next.start - now };
    return { type:'free', next:null };
  }

  /* ---------- Ekspor kalender (.ics) ---------- */

  function pad(n){ return String(n).padStart(2,'0'); }

  /* Tanggal + jam lokal -> YYYYMMDDTHHMMSS (floating time, tanpa Z,
     supaya jam mengikuti zona waktu HP saat diimpor) */
  function icsStamp(key, time, addMinutes){
    const [y, m, d] = key.split('-').map(Number);
    const [hh, mm] = (time || '00:00').split(':').map(Number);
    const dt = new Date(y, m-1, d, hh, mm + (addMinutes || 0));
    return '' + dt.getFullYear() + pad(dt.getMonth()+1) + pad(dt.getDate())
      + 'T' + pad(dt.getHours()) + pad(dt.getMinutes()) + '00';
  }

  /* ESC sesuai RFC 5545 */
  function esc(s){
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  /* Baris panjang dilipat pada 75 oktet (RFC 5545), sadar UTF-8 */
  function fold(line){
    const enc = new TextEncoder();
    if(enc.encode(line).length <= 75) return line;
    const out = [];
    let cur = '';
    let size = 0;
    let limit = 75;
    for(const ch of line){
      const n = enc.encode(ch).length;
      if(size + n > limit){
        out.push(cur);
        cur = ' ';
        size = 1;
        limit = 75;
      }
      cur += ch;
      size += n;
    }
    out.push(cur);
    return out.join('\r\n');
  }

  const DTSTAMP = function(){
    const d = new Date();
    return '' + d.getUTCFullYear() + pad(d.getUTCMonth()+1) + pad(d.getUTCDate())
      + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
  };

  /* items: [{ date:'YYYY-MM-DD', title, start:'HH:MM', dur, reminder, cat }] */
  function buildICS(items, opts){
    const stamp = DTSTAMP();
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SYLA//Jadwal Pribadi//ID',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + esc((opts && opts.name) || 'SYLA'),
      'X-WR-TIMEZONE:' + ((opts && opts.timezone) || 'Asia/Jakarta'),
    ];

    (items || []).forEach((it, i) => {
      const dur = Math.max(5, it.dur || 30);
      const uid = (it.uid || ('rs-' + it.date + '-' + (i+1) + '-' + Date.now().toString(36))) + '@syla';
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + uid);
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART:' + icsStamp(it.date, it.start, 0));
      lines.push('DTEND:' + icsStamp(it.date, it.start, dur));
      lines.push('SUMMARY:' + esc(it.title));
      if(it.note) lines.push('DESCRIPTION:' + esc(it.note));
      if(it.cat) lines.push('CATEGORIES:' + esc(it.cat));
      /* alarm: pengingat X menit sebelum mulai */
      if(it.reminder != null && it.reminder !== '' && it.reminder !== false){
        lines.push('BEGIN:VALARM');
        lines.push('TRIGGER:-PT' + Math.max(0, Math.round(+it.reminder)) + 'M');
        lines.push('ACTION:DISPLAY');
        lines.push('DESCRIPTION:' + esc(it.title));
        lines.push('END:VALARM');
      }
      lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  return {
    toMin, fromMin, fmtDur, timed, intervals,
    conflicts, freeSlots, findSlot, nowState,
    buildICS, icsStamp,
  };
})();