/* ==========================================================================
   monetra.js - Modul keuangan pribadi "Monetra" untuk SYLA
   Catat pengeluaran/pemasukan/transfer, anggaran bulanan, target tabungan,
   tagihan rutin, dompet & rekening, grafik, dan ekspor CSV.
   Data disimpan di Store.state.finance (localStorage lewat Store).
   ========================================================================== */

(function(){
'use strict';

const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

/* ---------- Kategori ---------- */

const EXPENSE_CATS = [
  { id:'makan',      label:'Makan & Minum',    icon:'restoran', c:'var(--amber)',  soft:'var(--amber-soft)' },
  { id:'transport',  label:'Transportasi',     icon:'sepeda',   c:'var(--blue)',   soft:'var(--blue-soft)' },
  { id:'belanja',    label:'Belanja',          icon:'belanja',  c:'var(--pink)',   soft:'var(--pink-soft)' },
  { id:'tagihan',    label:'Tagihan & Utilitas', icon:'timer',  c:'var(--violet)', soft:'var(--violet-soft)' },
  { id:'rumah',      label:'Rumah & Sewa',     icon:'rumah',    c:'var(--teal)',   soft:'var(--teal-soft)' },
  { id:'kesehatan',  label:'Kesehatan',        icon:'olahraga', c:'var(--red)',    soft:'var(--red-soft)' },
  { id:'hiburan',    label:'Hiburan',          icon:'play',     c:'var(--orange)', soft:'var(--orange-soft)' },
  { id:'pendidikan', label:'Pendidikan',       icon:'belajar',  c:'var(--grape)',  soft:'var(--grape-soft)' },
  { id:'sosial',     label:'Sosial & Hadiah',  icon:'sosial',   c:'var(--lemon)',  soft:'var(--lemon-soft)' },
  { id:'lain',       label:'Lainnya',          icon:'catatan',  c:'var(--ink-3)',  soft:'var(--bg-2)' },
];

const INCOME_CATS = [
  { id:'gaji',      label:'Gaji',              icon:'kerja',   c:'var(--teal)',   soft:'var(--teal-soft)' },
  { id:'bonus',     label:'Bonus & THR',       icon:'naik',    c:'var(--amber)',  soft:'var(--amber-soft)' },
  { id:'usaha',     label:'Usaha & Freelance', icon:'grafik',  c:'var(--blue)',   soft:'var(--blue-soft)' },
  { id:'investasi', label:'Hasil Investasi',   icon:'grafik',  c:'var(--violet)', soft:'var(--violet-soft)' },
  { id:'hadiah',    label:'Hadiah',            icon:'sosial',  c:'var(--pink)',   soft:'var(--pink-soft)' },
  { id:'lain-in',   label:'Lainnya',           icon:'catatan', c:'var(--ink-3)',  soft:'var(--bg-2)' },
];

const CAT_MAP = {};
EXPENSE_CATS.forEach(c => { CAT_MAP[c.id] = c; });
INCOME_CATS.forEach(c => { CAT_MAP[c.id] = c; });
CAT_MAP.transfer = { id:'transfer', label:'Transfer', icon:'ulang', c:'var(--ink-3)', soft:'var(--bg-2)' };

const ACC_KINDS = [
  { id:'cash',    label:'Tunai' },
  { id:'bank',    label:'Bank' },
  { id:'ewallet', label:'E-Wallet' },
  { id:'other',   label:'Lainnya' },
];
const ACC_LABEL = {};
ACC_KINDS.forEach(k => { ACC_LABEL[k.id] = k.label; });

const TX_LABEL = { expense:'Pengeluaran', income:'Pemasukan', transfer:'Transfer' };
const MONTH_SHORT = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];

/* ---------- Util tanggal & angka ---------- */

function pad2(n){ return String(n).padStart(2, '0'); }
function todayKey(){
  const d = new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function monthOf(key){ return String(key || '').slice(0, 7); }
function currentMonth(){ return monthOf(todayKey()); }
function addMonths(ym, delta){
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1;
  const d = new Date(y, m + delta, 1);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
}
function monthLabel(ym){
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1;
  const B = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  return B[m] + ' ' + y;
}
function monthShort(ym){ return MONTH_SHORT[+ym.slice(5, 7) - 1] + ' ' + String(ym).slice(2, 4); }
function daysInMonth(ym){
  return new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
}
function dateObj(key){
  const p = String(key).split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}
function dayLabel(key){
  const d = dateObj(key);
  const H = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
  const B = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const today = todayKey();
  if(key === today) return 'Hari ini';
  const diff = Math.round((dateObj(today) - d) / 86400000);
  if(diff === 1) return 'Kemarin';
  return H[d.getDay()] + ', ' + d.getDate() + ' ' + B[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '');
}
function dayDiff(a, b){
  return Math.round((dateObj(a) - dateObj(b)) / 86400000);
}

function rp(n){
  const v = Math.round(+n || 0);
  return (v < 0 ? '-' : '') + 'Rp' + Math.abs(v).toLocaleString('id-ID');
}
function rpShort(n){
  const v = Math.abs(+n || 0);
  if(v >= 1e9) return (v / 1e9).toLocaleString('id-ID', { maximumFractionDigits:1 }) + ' M';
  if(v >= 1e6) return (v / 1e6).toLocaleString('id-ID', { maximumFractionDigits:1 }) + ' jt';
  if(v >= 1e3) return Math.round(v / 1e3) + ' rb';
  return String(Math.round(v));
}
function parseAmount(v){
  const n = Math.round(+v);
  return isFinite(n) && n > 0 ? n : 0;
}
function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, m => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[m]));
}
function pct(a, b){
  if(!(b > 0)) return 0;
  return Math.max(0, Math.min(100, (a / b) * 100));
}

/* ---------- Akses data ---------- */

function fin(){
  const f = Store.getFinance();
  return f || { txs:[], accounts:[], budgets:{}, goals:[], bills:[] };
}
function accounts(){ return fin().accounts; }
function accountName(id, f){
  const a = (f || fin()).accounts.find(x => x.id === id);
  return a ? a.name : 'Dompet lain';
}
function txInMonth(txs, ym){
  return txs.filter(t => monthOf(t.date) === ym);
}
function totalsOf(list){
  let income = 0, expense = 0, transfer = 0;
  list.forEach(t => {
    if(t.type === 'income') income += t.amount || 0;
    else if(t.type === 'expense') expense += t.amount || 0;
    else transfer += t.amount || 0;
  });
  return { income: Math.round(income), expense: Math.round(expense), transfer: Math.round(transfer), net: Math.round(income - expense) };
}
function monthTotals(ym){
  return totalsOf(txInMonth(fin().txs, ym));
}
function todayTotals(){
  const key = todayKey();
  return totalsOf(fin().txs.filter(t => t.date === key && t.type === 'expense'));
}
function totalBudget(f){
  const b = (f || fin()).budgets || {};
  if(b._total > 0) return b._total;
  let sum = 0;
  EXPENSE_CATS.forEach(c => { if(b[c.id] > 0) sum += b[c.id]; });
  return sum;
}
function spentByCat(ym, f){
  const out = {};
  txInMonth((f || fin()).txs, ym).forEach(t => {
    if(t.type === 'expense') out[t.category] = (out[t.category] || 0) + t.amount;
  });
  return out;
}
function accountsBalances(f){
  const src = f || fin();
  const map = {};
  src.accounts.forEach(a => { map[a.id] = +a.initial || 0; });
  src.txs.forEach(t => {
    if(t.type === 'income'){ if(map[t.account] != null) map[t.account] += t.amount; }
    else if(t.type === 'expense'){ if(map[t.account] != null) map[t.account] -= t.amount; }
    else if(t.type === 'transfer'){
      if(map[t.account] != null) map[t.account] -= t.amount;
      if(map[t.toAccount] != null) map[t.toAccount] += t.amount;
    }
  });
  return src.accounts.map(a => ({ acc:a, balance: Math.round(map[a.id] || 0) }));
}
function totalBalance(f){
  return accountsBalances(f).reduce((s, x) => s + x.balance, 0);
}
/* Saldo satu dompet saja (tanpa dompet lain). `excludeId` dipakai saat
   mengubah transaksi: saldo dihitung seolah transaksi lama belum terjadi,
   supaya nominal yang sama tidak dianggap dobel. */
function accountBalance(accountId, excludeId){
  const f = fin();
  const a = f.accounts.find(x => x.id === accountId);
  if(!a) return 0;
  let bal = +a.initial || 0;
  f.txs.forEach(t => {
    if(excludeId && t.id === excludeId) return;
    if(t.account === accountId){
      if(t.type === 'income') bal += t.amount;
      else bal -= t.amount;               /* pengeluaran & transfer keluar */
    } else if(t.type === 'transfer' && t.toAccount === accountId){
      bal += t.amount;                    /* transfer masuk */
    }
  });
  return Math.round(bal);
}
function goalInfo(g){
  const saved = (g.contributions || []).reduce((s, c) => s + (c.amount || 0), 0);
  const target = g.target || 0;
  const left = Math.max(0, target - saved);
  const percent = pct(saved, target);
  let daysLeft = null, monthsLeft = null, monthlyNeed = null;
  if(g.deadline){
    daysLeft = dayDiff(g.deadline, todayKey());
    if(daysLeft >= 0){
      const today = dateObj(todayKey()), dl = dateObj(g.deadline);
      monthsLeft = Math.max(1, (dl.getFullYear() - today.getFullYear()) * 12 + (dl.getMonth() - today.getMonth()) + (dl.getDate() > today.getDate() ? 1 : 0));
      monthlyNeed = Math.ceil(left / monthsLeft);
    }
  }
  return { saved: Math.round(saved), target, left: Math.round(left), percent, reached: saved >= target && target > 0, daysLeft, monthsLeft, monthlyNeed };
}
function goalFunds(g){
  return (g.contributions || []).slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (a.createdAt < b.createdAt ? 1 : -1)));
}
function billDueKey(bill, ym){
  const d = Math.min(bill.dueDay || 1, daysInMonth(ym));
  return ym + '-' + pad2(d);
}
function billStatus(bill, ym){
  const today = todayKey();
  const cur = currentMonth();
  if(bill.lastPaidMonth === ym) return { paid: true, overdue: false, dueKey: billDueKey(bill, ym) };
  const dueKey = billDueKey(bill, ym);
  const overdue = ym < cur || (ym === cur && dueKey < today);
  return { paid: false, overdue, dueKey };
}
function billTotal(ym, f){
  return (f || fin()).bills.reduce((s, b) => s + (b.active !== false && b.lastPaidMonth !== ym ? b.amount : 0), 0);
}
function noSpendStreak(){
  const txs = fin().txs;
  const days = {};
  txs.forEach(t => { if(t.type === 'expense') days[t.date] = 1; });
  let cur = todayKey();
  let n = 0;
  if(days[cur]) return 0;
  /* izinkan hari ini belum ada pengeluaran; hitung mundur dari hari ini */
  for(let i = 0; i < 3660; i++){
    if(days[cur]) break;
    n++;
    const d = dateObj(cur); d.setDate(d.getDate() - 1);
    cur = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  return n;
}
function last14Days(){
  const out = [];
  const base = dateObj(todayKey());
  for(let i = 13; i >= 0; i--){
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    const key = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    let amt = 0;
    fin().txs.forEach(t => { if(t.type === 'expense' && t.date === key) amt += t.amount; });
    out.push({ key, label: String(d.getDate()), dow: ['M','S','S','R','K','J','S'][d.getDay()], amount: Math.round(amt), isToday: i === 0 });
  }
  return out;
}
function trendMonths(ym, n){
  const out = [];
  for(let i = n - 1; i >= 0; i--){
    const m = addMonths(ym, -i);
    out.push({ ym: m, label: monthShort(m), ...monthTotals(m) });
  }
  return out;
}

/* ---------- Ekspor CSV ---------- */

function csvCell(v){
  const s = String(v == null ? '' : v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function buildCSV(ym){
  const f = fin();
  const list = f.txs
    .filter(t => !ym || monthOf(t.date) === ym)
    .slice()
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt < b.createdAt ? -1 : 1));
  const lines = [['Tanggal','Jenis','Kategori','Dompet','Ke Dompet','Jumlah','Catatan'].join(',')];
  list.forEach(t => {
    const cat = t.type === 'transfer' ? 'Transfer' : ((CAT_MAP[t.category] || {}).label || t.category);
    lines.push([
      t.date, TX_LABEL[t.type] || t.type, cat,
      accountName(t.account, f), t.type === 'transfer' ? accountName(t.toAccount, f) : '',
      t.type === 'expense' ? -t.amount : t.amount, t.note || '',
    ].map(csvCell).join(','));
  });
  return '\uFEFF' + lines.join('\r\n');
}
function downloadCSV(ym){
  let text, name;
  if(ym){
    if(!txInMonth(fin().txs, ym).length){ toast('Belum ada transaksi di bulan ini'); return; }
    text = buildCSV(ym); name = 'monetra-' + ym + '.csv';
  } else {
    if(!fin().txs.length){ toast('Belum ada transaksi untuk diekspor'); return; }
    text = buildCSV(''); name = 'monetra-semua-data.csv';
  }
  try {
    const blob = new Blob([text], { type:'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('CSV diekspor: ' + name);
  } catch(e){
    toast('Gagal mengekspor CSV');
  }
}

/* ---------- Toast & render ---------- */

function toast(msg){
  if(window.App && App.toast) App.toast(msg);
}
function refresh(){
  if(window.App && App.render) App.render(false);
}
function closeAndRefresh(msg){
  if(window.App && App.closeSheet) App.closeSheet();
  refresh();
  if(msg) toast(msg);
}

/* ---------- Status tampilan ---------- */

const ui = {
  month: currentMonth(),
  filter: 'all',
  q: '',
  txLimit: 20,
};

function catOf(id){ return CAT_MAP[id] || CAT_MAP.lain; }
function catAvatar(id, size){
  const c = catOf(id);
  return '<span class="mn-ic" style="background:' + c.soft + '">' + Ic(c.icon, size || 20) + '</span>';
}

const ACC_SVG = {
  cash: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5h.01M18 14.5h.01"/>',
  bank: '<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 20h18"/>',
  ewallet: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.8"/><path d="M10.5 18.5h3"/>',
  other: '<rect x="2.5" y="5" width="19" height="14" rx="2.8"/><path d="M2.5 10h19"/><path d="M6 14.5h4"/>',
};
function accGlyph(kind, size){
  const s = size || 18;
  return '<span class="mn-accic">' +
    '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (ACC_SVG[kind] || ACC_SVG.other) + '</svg></span>';
}

/* ==========================================================================
   TAMPILAN TAB MONETRA
   ========================================================================== */

function view(){
  const f = fin();
  const ym = ui.month;
  const cur = currentMonth();
  const isNow = ym === cur;
  const tot = monthTotals(ym);
  const txs = txInMonth(f.txs, ym);
  const budget = totalBudget(f);
  const byCat = spentByCat(ym, f);
  const budgetLeft = budget > 0 ? budget - tot.expense : 0;
  const today = todayTotals();
  const streak = noSpendStreak();
  const dim = daysInMonth(ym);
  let daysLeft = dim;
  if(isNow) daysLeft = Math.max(1, dim - new Date().getDate() + 1);
  else if(ym < cur) daysLeft = 0;
  const dailyAllow = budget > 0 && isNow ? Math.max(0, budgetLeft) / daysLeft : 0;

  return `
    <div class="mn-hero">
      <div class="mn-monthbar">
        <button class="mn-mchev" data-mn="month" data-dir="-1" aria-label="Bulan sebelumnya">${Glyph('back', 18)}</button>
        <button class="mn-month" data-mn="month-today">
          <b>${monthLabel(ym)}</b>
          <span>${isNow ? 'Bulan ini' : 'Ketuk untuk kembali ke bulan ini'}</span>
        </button>
        <button class="mn-mchev" data-mn="month" data-dir="1" aria-label="Bulan berikutnya"${ym >= cur ? ' disabled' : ''}>${Glyph('chevron', 18)}</button>
      </div>

      <div class="mn-hero-label">Pengeluaran bulan ini</div>
      <div class="mn-hero-amt ${tot.expense > 0 ? '' : 'zero'}">${rp(tot.expense)}</div>
      <div class="mn-hero-sub">${txs.length ? txs.length + ' transaksi tercatat' : 'Belum ada transaksi'}</div>

      <div class="mn-flow">
        <div><span>Pemasukan</span><b class="in">+${rp(tot.income)}</b></div>
        <div><span>Pengeluaran</span><b class="out">−${rp(tot.expense)}</b></div>
        <div><span>Selisih</span><b class="${tot.net >= 0 ? 'in' : 'out'}">${tot.net >= 0 ? '+' : '−'}${rp(Math.abs(tot.net))}</b></div>
      </div>

      ${budget > 0 ? `
        <div class="mn-budget">
          <div class="mn-budget-head">
            <span>Anggaran bulanan</span>
            <b>${rp(tot.expense)} <small>/ ${rp(budget)}</small></b>
          </div>
          <div class="mn-bar"><i class="${budgetLeft < 0 ? 'over' : ''}" style="width:${pct(tot.expense, budget).toFixed(1)}%"></i></div>
          <div class="mn-budget-foot">
            ${budgetLeft >= 0
              ? `<span>Sisa <b>${rp(budgetLeft)}</b></span>`
              : `<span class="mn-over">Lebih <b>${rp(Math.abs(budgetLeft))}</b></span>`}
            <button class="mn-link" data-mn="budget">Ubah anggaran</button>
          </div>
        </div>` : `
        <button class="mn-setbudget" data-mn="budget">${Ic('target', 18)} Atur anggaran bulanan</button>`}

      <div class="mn-actions">
        <button class="btn" data-mn="tx-add" data-type="expense">${Glyph('plus', 17)} Pengeluaran</button>
        <button class="btn soft" data-mn="tx-add" data-type="income">${Glyph('plus', 17)} Pemasukan</button>
      </div>
      <button class="mn-transfer-link" data-mn="tx-add" data-type="transfer">${Glyph('up', 13)} Transfer antar dompet</button>
    </div>

    <div class="mn-today">
      <div>
        <span>Keluar hari ini</span>
        <b>${rp(today.expense)}</b>
        <small>${today.expense > 0 ? 'catatan hari ini' : 'belum ada pengeluaran'}</small>
      </div>
      <div>
        <span>Boleh dipakai/hari</span>
        <b>${budget > 0 && isNow ? rp(dailyAllow) : '—'}</b>
        <small>${budget > 0 && isNow ? 'sisa ' + daysLeft + ' hari' : 'atur anggaran dulu'}</small>
      </div>
      <div>
        <span>Tanpa pengeluaran</span>
        <b>${streak} hari</b>
        <small>${streak > 0 ? 'pertahankan!' : 'mulai hari ini'}</small>
      </div>
    </div>

    ${(function(){
      const secs = [
        { id:'transaksi', label:'Transaksi', icon:'catatan', html: txSection(f, ym) },
        { id:'dompet', label:'Dompet', icon:'dompet', html: accountsSection(f) },
        { id:'anggaran', label:'Anggaran', icon:'rencana', html: budgetSection(f, ym, byCat, budget, tot) },
        { id:'target', label:'Target', icon:'target', html: goalsSection(f) },
        { id:'tagihan', label:'Tagihan', icon:'jadwal', html: billsSection(f) },
        { id:'grafik', label:'Grafik', icon:'grafik', html: spendingChart() + trendSection(ym) + catBreakdown(ym, byCat, tot) },
        { id:'alat', label:'Alat', icon:'ubah', html: toolsSection() },
      ];
      return window.secMenu ? window.secMenu('monetra', secs, 'transaksi') : secs.map(s => s.html).join('');
    })()}
  `;
}

/* ---------- Anggaran per kategori ---------- */

function budgetSection(f, ym, byCat, budget, tot){
  const rows = [];
  const ids = {};
  EXPENSE_CATS.forEach(c => {
    const lim = f.budgets[c.id] || 0;
    const spent = byCat[c.id] || 0;
    if(lim > 0 || spent > 0){ ids[c.id] = 1; rows.push({ cat:c, lim, spent }); }
  });
  Object.keys(byCat).forEach(k => {
    if(!ids[k] && byCat[k] > 0){
      rows.push({ cat:catOf(k), lim:0, spent:byCat[k] });
    }
  });
  rows.sort((a, b) => {
    const ra = a.lim > 0 ? a.spent / a.lim : 99;
    const rb = b.lim > 0 ? b.spent / b.lim : 99;
    return rb - ra || b.spent - a.spent;
  });

  const htmlRows = rows.map(r => {
    const p = r.lim > 0 ? pct(r.spent, r.lim) : 100;
    const over = r.lim > 0 && r.spent > r.lim;
    const left = r.lim > 0 ? r.lim - r.spent : 0;
    return `
      <div class="mn-catrow">
        <div class="mn-catrow-top">
          <span class="mn-catname">${catAvatar(r.cat.id, 18)} ${esc(r.cat.label)}</span>
          <span class="mn-catamt">${rp(r.spent)}${r.lim > 0 ? ' <small>/ ' + rp(r.lim) + '</small>' : ''}</span>
        </div>
        ${r.lim > 0 ? `
          <div class="mn-bar sm"><i class="${over ? 'over' : ''}" style="width:${p.toFixed(1)}%;background:${over ? '' : r.cat.c}"></i></div>
          <div class="mn-catmeta ${over ? 'mn-over' : ''}">${over ? 'Lebih ' + rp(Math.abs(left)) : 'Sisa ' + rp(left)}</div>` : `
          <div class="mn-catmeta">Belum ada anggaran untuk kategori ini</div>`}
      </div>`;
  }).join('');

  return `
    <div class="section-label">Anggaran per kategori${budget > 0 ? `<button class="mn-seclink" data-mn="budget">Atur</button>` : ''}</div>
    <div class="card card-tight">
      ${rows.length ? `<div class="mn-catlist">${htmlRows}</div>` : `
        <div class="mn-empty">
          <div class="mn-empty-t">Belum ada anggaran</div>
          <div class="mn-empty-s">Tetapkan batas bulanan per kategori (makan, transport, belanja, dll.) supaya pengeluaran lebih terkendali.</div>
          <button class="btn soft sm" style="margin-top:12px" data-mn="budget">${Ic('target', 16)} Atur anggaran</button>
        </div>`}
    </div>`;
}

/* ---------- Target tabungan ---------- */

function goalCard(g){
  const gi = goalInfo(g);
  return `
    <button class="mn-goal" data-mn="goal-detail" data-id="${esc(g.id)}">
      <div class="mn-goal-top">
        <span class="mn-goal-ic">${Ic('target', 24)}</span>
        <div class="mn-goal-main">
          <div class="mn-goal-name">${esc(g.name)}${gi.reached ? ' <span class="badge green">Tercapai</span>' : ''}</div>
          <div class="mn-goal-sub">${rp(gi.saved)} <small>dari ${rp(gi.target)}</small></div>
        </div>
        <span class="mn-goal-pct">${Math.round(gi.percent)}%</span>
      </div>
      <div class="mn-bar"><i class="${gi.reached ? 'done' : ''}" style="width:${gi.percent.toFixed(1)}%"></i></div>
      <div class="mn-goal-foot">
        ${gi.reached ? 'Target tercapai, siap dipakai!' : `Kurang <b>${rp(gi.left)}</b>`}
        ${g.deadline ? (gi.daysLeft != null && gi.daysLeft >= 0
          ? ` · ${gi.daysLeft} hari lagi${gi.monthlyNeed ? ' · sisihkan ' + rp(gi.monthlyNeed) + '/bln' : ''}`
          : ' · tenggat sudah lewat') : ''}
      </div>
    </button>`;
}

function goalsSection(f){
  const goals = f.goals.slice();
  const shown = goals.slice(0, 4);
  return `
    <div class="section-label">Target tabungan${goals.length > 4 ? `<button class="mn-seclink" data-mn="goals-all">Semua (${goals.length})</button>` : ''}</div>
    <div class="card card-tight">
      ${shown.length ? `<div class="mn-goals">${shown.map(goalCard).join('')}</div>` : `
        <div class="mn-empty">
          <div class="mn-empty-ic">${Ic('target', 34)}</div>
          <div class="mn-empty-t">Belum ada target</div>
          <div class="mn-empty-s">Bikin target seperti dana darurat, liburan, atau beli laptop. Kamu bisa menabung bertahap dan memantau progresnya.</div>
        </div>`}
      <button class="btn block ghost sm" style="margin-top:12px" data-mn="goal-add">${Glyph('plus', 16)} Buat target tabungan</button>
    </div>`;
}

/* ---------- Tagihan rutin ---------- */

function billRow(b, ym){
  const st = billStatus(b, ym);
  const cat = catOf(b.category);
  const due = dateObj(st.dueKey);
  const dueText = due.getDate() + ' ' + ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][due.getMonth()];
  let badge = '';
  if(st.paid) badge = '<span class="badge green">Lunas</span>';
  else if(st.overdue) badge = '<span class="badge red">Terlambat</span>';
  return `
    <div class="mn-bill ${st.paid ? 'paid' : ''} ${st.overdue ? 'overdue' : ''}">
      <button class="mn-bill-main" data-mn="bill-edit" data-id="${esc(b.id)}">
        ${catAvatar(b.category, 18)}
        <span class="mn-bill-txt">
          <span class="mn-bill-name">${esc(b.name)} ${badge}</span>
          <span class="mn-bill-sub">Jatuh tempo ${dueText} · ${esc(accountName(b.account, fin()))}</span>
        </span>
        <span class="mn-bill-amt">${rp(b.amount)}</span>
      </button>
      ${st.paid
        ? `<button class="mn-bill-act paid" data-mn="bill-unpay" data-id="${esc(b.id)}" title="Batalkan pembayaran bulan ini">Batalkan</button>`
        : `<button class="mn-bill-act" data-mn="bill-pay" data-id="${esc(b.id)}">Bayar</button>`}
    </div>`;
}

function billsSection(f){
  const ym = currentMonth();
  const active = f.bills.filter(b => b.active !== false);
  const list = active.slice().sort((a, b) => {
    const sa = billStatus(a, ym), sb = billStatus(b, ym);
    if(sa.paid !== sb.paid) return sa.paid ? 1 : -1;
    return a.dueDay - b.dueDay;
  });
  const unpaid = list.filter(b => billStatus(b, ym).paid === false);
  const unpaidTotal = unpaid.reduce((s, b) => s + b.amount, 0);
  return `
    <div class="section-label">Tagihan rutin${unpaid.length ? `<span class="mn-secnote">${rp(unpaidTotal)} belum dibayar</span>` : ''}</div>
    <div class="card card-tight">
      ${list.length ? `<div class="mn-bills">${list.map(b => billRow(b, ym)).join('')}</div>` : `
        <div class="mn-empty">
          <div class="mn-empty-t">Belum ada tagihan rutin</div>
          <div class="mn-empty-s">Catat tagihan bulanan seperti listrik, internet, kos, atau langganan. Tandai lunas tiap bulan agar tidak terlewat.</div>
        </div>`}
      <button class="btn block ghost sm" style="margin-top:12px" data-mn="bill-add">${Glyph('plus', 16)} Tambah tagihan rutin</button>
    </div>`;
}

/* ---------- Dompet & rekening ---------- */

function accountsSection(f){
  const rows = accountsBalances(f);
  const total = rows.reduce((s, x) => s + x.balance, 0);
  return `
    <div class="section-label" id="mnWalletHead">Saldo dompet &amp; rekening<span class="mn-secnote">Total ${rp(total)}</span></div>
    <div class="card card-tight">
      <div class="list mn-acclist">
        ${rows.map(x => `
          <button class="li mn-accrow" data-mn="acc-edit" data-id="${esc(x.acc.id)}">
            ${accGlyph(x.acc.kind, 19)}
            <span class="li-main">
              <span class="li-title">${esc(x.acc.name)}</span>
              <span class="li-sub">${esc(ACC_LABEL[x.acc.kind] || 'Dompet')}</span>
            </span>
            <span class="mn-accbal ${x.balance < 0 ? 'neg' : ''}">${rp(x.balance)}</span>
            <span class="row-arrow">${Glyph('chevron', 16)}</span>
          </button>`).join('')}
      </div>
      <div class="mn-acchint">Saldo tiap dompet dihitung otomatis: saldo awal + pemasukan − pengeluaran − transfer keluar.</div>
      <button class="btn block ghost sm" style="margin-top:10px" data-mn="acc-add">${Glyph('plus', 16)} Tambah dompet / rekening</button>
    </div>`;
}

/* ---------- Grafik ---------- */

function spendingChart(){
  const days = last14Days();
  const max = Math.max(1, ...days.map(d => d.amount));
  const sum = days.reduce((s, d) => s + d.amount, 0);
  return `
    <div class="section-label">Pengeluaran 14 hari terakhir</div>
    <div class="card">
      <div class="mn-bars" role="img" aria-label="Grafik batang pengeluaran 14 hari terakhir">
        ${days.map(d => `
          <div class="mn-barcol ${d.isToday ? 'today' : ''}" title="${d.key}: ${rp(d.amount)}">
            <div class="mn-bartrack"><i style="height:${d.amount > 0 ? Math.max(6, (d.amount / max) * 100).toFixed(1) : 2}%"></i></div>
            <span>${d.label}</span>
          </div>`).join('')}
      </div>
      <div class="mn-chart-foot">
        <span>Total <b>${rp(sum)}</b></span>
        <span>Rata-rata <b>${rp(sum / 14)}</b>/hari</span>
      </div>
    </div>`;
}

function trendSection(ym){
  const list = trendMonths(ym, 6);
  const max = Math.max(1, ...list.map(m => Math.max(m.income, m.expense)));
  return `
    <div class="section-label">Tren 6 bulan</div>
    <div class="card">
      <div class="mn-trend" role="img" aria-label="Grafik pemasukan dan pengeluaran 6 bulan terakhir">
        ${list.map(m => `
          <div class="mn-trendcol ${m.ym === ym ? 'cur' : ''}">
            <div class="mn-trendbars">
              <i class="in" style="height:${m.income > 0 ? Math.max(4, (m.income / max) * 100).toFixed(1) : 1}%" title="Masuk ${rp(m.income)}"></i>
              <i class="out" style="height:${m.expense > 0 ? Math.max(4, (m.expense / max) * 100).toFixed(1) : 1}%" title="Keluar ${rp(m.expense)}"></i>
            </div>
            <span>${m.label}</span>
          </div>`).join('')}
      </div>
      <div class="chart-legend">
        <span><i style="background:var(--teal)"></i>Pemasukan</span>
        <span><i style="background:var(--red)"></i>Pengeluaran</span>
      </div>
    </div>`;
}

function catBreakdown(ym, byCat, tot){
  const rows = Object.keys(byCat).filter(k => byCat[k] > 0)
    .map(k => ({ cat: catOf(k), amount: byCat[k] }))
    .sort((a, b) => b.amount - a.amount);
  return `
    <div class="section-label">Ke mana uang pergi? <span class="mn-secnote">${monthLabel(ym)}</span></div>
    <div class="card card-tight">
      ${rows.length ? rows.map(r => {
        const p = pct(r.amount, tot.expense);
        return `
          <div class="mn-brkrow">
            <div class="mn-catrow-top">
              <span class="mn-catname">${catAvatar(r.cat.id, 18)} ${esc(r.cat.label)}</span>
              <span class="mn-catamt">${rp(r.amount)} <small>${Math.round(p)}%</small></span>
            </div>
            <div class="mn-bar sm"><i style="width:${p.toFixed(1)}%;background:${r.cat.c}"></i></div>
          </div>`;
      }).join('') : `
        <div class="mn-empty">
          <div class="mn-empty-t">Belum ada pengeluaran</div>
          <div class="mn-empty-s">Catat pengeluaran pertamamu, nanti rincian kategori muncul di sini.</div>
        </div>`}
    </div>`;
}

/* ---------- Daftar transaksi ---------- */

function filteredTxs(f, ym){
  const q = ui.q.trim().toLowerCase();
  return txInMonth(f.txs, ym).filter(t => {
    if(ui.filter !== 'all' && t.type !== ui.filter) return false;
    if(!q) return true;
    const cat = catOf(t.category);
    const hay = [t.note, cat.label, accountName(t.account, f), t.type === 'transfer' ? accountName(t.toAccount, f) : '', String(t.amount)].join(' ').toLowerCase();
    return hay.indexOf(q) >= 0;
  }).sort((a, b) => {
    if(a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (a.createdAt || '') < (b.createdAt || '') ? 1 : -1;
  });
}

function txListHTML(f, ym){
  const list = filteredTxs(f, ym);
  if(!list.length){
    const hasAny = txInMonth(f.txs, ym).length > 0;
    return `<div class="mn-empty">
      <div class="mn-empty-t">${hasAny ? 'Tidak ada yang cocok' : 'Belum ada transaksi'}</div>
      <div class="mn-empty-s">${hasAny ? 'Coba ubah filter atau kata pencarian.' : 'Mulai catat pengeluaran atau pemasukan pertamamu di bulan ini.'}</div>
      ${hasAny ? '' : '<button class="btn soft sm" style="margin-top:12px" data-mn="tx-add" data-type="expense">' + Glyph('plus', 15) + ' Catat sekarang</button>'}
    </div>`;
  }
  const shown = list.slice(0, ui.txLimit);
  const groups = {};
  const order = [];
  shown.forEach(t => {
    if(!groups[t.date]){ groups[t.date] = []; order.push(t.date); }
    groups[t.date].push(t);
  });
  const html = order.map(key => {
    const items = groups[key];
    const dayExp = items.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const dayInc = items.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    return `
      <div class="mn-daygroup">
        <div class="mn-dayhead">
          <span>${dayLabel(key)}</span>
          <span>${dayExp ? 'Keluar ' + rp(dayExp) : ''}${dayExp && dayInc ? ' · ' : ''}${dayInc ? 'Masuk ' + rp(dayInc) : ''}</span>
        </div>
        ${items.map(t => {
          const c = catOf(t.category);
          const title = t.note ? esc(t.note) : (t.type === 'transfer' ? 'Transfer' : esc(c.label));
          let sub;
          if(t.type === 'transfer') sub = esc(accountName(t.account, f)) + ' → ' + esc(accountName(t.toAccount, f));
          else sub = esc(c.label) + ' · ' + esc(accountName(t.account, f));
          const sign = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '';
          const cls = t.type === 'income' ? 'in' : t.type === 'expense' ? 'out' : 'tr';
          return `
            <button class="mn-tx" data-mn="tx-edit" data-id="${esc(t.id)}">
              ${catAvatar(t.type === 'transfer' ? 'transfer' : t.category, 19)}
              <span class="mn-tx-main">
                <span class="mn-tx-title">${title}</span>
                <span class="mn-tx-sub">${sub}</span>
              </span>
              <span class="mn-tx-amt ${cls}">${sign}${rp(t.amount)}</span>
            </button>`;
        }).join('')}
      </div>`;
  }).join('');
  const more = list.length > ui.txLimit
    ? `<button class="btn block ghost sm mn-more" data-mn="tx-more">Tampilkan ${Math.min(20, list.length - ui.txLimit)} lagi (${list.length - shown.length} tersisa)</button>`
    : '';
  return html + more;
}

function txSection(f, ym){
  const count = txInMonth(f.txs, ym).length;
  const chips = [['all','Semua'],['expense','Pengeluaran'],['income','Pemasukan'],['transfer','Transfer']];
  return `
    <div class="section-label" id="mnTxHead">Transaksi <span class="mn-secnote">${count} di bulan ini</span></div>
    <div class="card card-tight mn-txcard">
      <div class="mn-search">
        ${Glyph('search', 16)}
        <input id="mnSearch" type="search" placeholder="Cari catatan, kategori, dompet..." value="${esc(ui.q)}" data-mn="search" autocomplete="off">
      </div>
      <div class="chips mn-chips">
        ${chips.map(([k, l]) => `<button class="chip ${ui.filter === k ? 'on' : ''}" data-mn="tx-filter" data-filter="${k}">${l}</button>`).join('')}
      </div>
      <div id="mnTxList" class="mn-txlist">${txListHTML(f, ym)}</div>
    </div>`;
}

function toolsSection(){
  return `
    <div class="section-label">Data Monetra</div>
    <div class="card">
      <p class="mn-tools-note">Semua catatan uang ikut tersimpan di perangkat dan masuk ke <b>Backup JSON</b> di tab Atur. Ekspor CSV bisa dibuka di Excel atau Google Sheets.</p>
      <button class="btn block ghost sm" style="margin-bottom:8px" data-mn="csv-month">${Ic('unduh', 18)} Ekspor CSV bulan ini</button>
      <button class="btn block ghost sm" style="margin-bottom:8px" data-mn="csv-all">${Ic('unduh', 18)} Ekspor CSV semua transaksi</button>
      <button class="btn block danger sm" data-mn="reset">${Ic('hapus', 18)} Hapus semua data Monetra</button>
      <div class="field-hint" style="margin-top:10px">Menghapus data Monetra tidak menghapus profil, jadwal, atau catatan makanmu.</div>
    </div>`;
}

/* ==========================================================================
   SHEET FORMULIR
   ========================================================================== */

function openSheet(title, desc, body){
  if(window.App && App.sheet) App.sheet(title, desc, body);
}
function accSelect(id, selected){
  const bals = {};
  accountsBalances(fin()).forEach(x => { bals[x.acc.id] = x.balance; });
  return '<select class="select" id="' + id + '">' +
    accounts().map(a => {
      const bal = bals[a.id] != null ? bals[a.id] : 0;
      return `<option value="${esc(a.id)}"${a.id === selected ? ' selected' : ''}>${esc(a.name)} · ${esc(ACC_LABEL[a.kind] || 'Dompet')} — ${rp(bal)}</option>`;
    }).join('') +
    '</select>';
}
function catOptions(sel){
  return EXPENSE_CATS.map(c => `<option value="${c.id}"${c.id === sel ? ' selected' : ''}>${esc(c.label)}</option>`).join('');
}

/* ---------- Transaksi ---------- */

function catBtn(c, kind, on){
  return `<button type="button" class="mn-cat ${on ? 'on' : ''}" data-mn="cat" data-kind="${kind}" data-cat="${c.id}" style="--mn-c:${c.c}">
    <span class="mn-cat-ic" style="background:${c.soft}">${Ic(c.icon, 19)}</span>
    <span>${esc(c.label)}</span>
  </button>`;
}

function syncTxType(type){
  const seg = $('#mnTypeSeg');
  if(!seg) return;
  $$('button', seg).forEach(b => b.classList.toggle('on', b.dataset.type === type));
  const catField = $('#mnCatField');
  const toField = $('#mnToField');
  const accLabel = $('#mnAccLabel');
  if(catField) catField.classList.toggle('mn-hide', type === 'transfer');
  if(toField) toField.classList.toggle('mn-hide', type !== 'transfer');
  if(accLabel) accLabel.textContent = type === 'transfer' ? 'Dari dompet' : (type === 'income' ? 'Masuk ke dompet' : 'Sumber uang (dibayar dari)');
  const grid = $('#mnCatGrid');
  if(grid){
    $$('.mn-cat', grid).forEach(b => b.classList.toggle('mn-hide', b.dataset.kind !== type));
    const on = $('.mn-cat.on:not(.mn-hide)', grid);
    if(!on){
      const first = $('.mn-cat:not(.mn-hide)', grid);
      if(first) first.classList.add('on');
    }
    const sel = $('.mn-cat.on:not(.mn-hide)', grid);
    const hidden = $('#mnCat');
    if(hidden) hidden.value = sel ? sel.dataset.cat : 'lain';
  }
  txBalanceCheck();
}

function openTxSheet(id, presetType){
  const f = fin();
  const tx = id ? f.txs.find(t => t.id === id) : null;
  const type = tx ? tx.type : (presetType || 'expense');
  if(type === 'transfer' && accounts().length < 2 && !tx){
    toast('Butuh minimal dua dompet untuk transfer. Tambah dompet dulu.');
    return;
  }
  const amount = tx ? tx.amount : '';
  const cat = tx ? tx.category : (type === 'income' ? 'gaji' : 'makan');
  const acc = tx ? tx.account : accounts()[0].id;
  let toAcc = tx && tx.toAccount ? tx.toAccount : (accounts().find(a => a.id !== acc) || accounts()[1] || accounts()[0]).id;
  const date = tx ? tx.date : todayKey();
  const note = tx ? tx.note : '';
  const cats = EXPENSE_CATS.concat(INCOME_CATS);

  openSheet(tx ? 'Ubah transaksi' : 'Catat transaksi',
    tx ? 'Perbaiki nominal, kategori, dompet, atau tanggal.' : 'Catat pengeluaran, pemasukan, atau pindah dana antar dompet.',
    `
    <div class="seg mn-seg" id="mnTypeSeg">
      <button type="button" data-mn="tx-type" data-type="expense" class="${type === 'expense' ? 'on' : ''}">Pengeluaran</button>
      <button type="button" data-mn="tx-type" data-type="income" class="${type === 'income' ? 'on' : ''}">Pemasukan</button>
      <button type="button" data-mn="tx-type" data-type="transfer" class="${type === 'transfer' ? 'on' : ''}">Transfer</button>
    </div>

    <div class="field" style="margin-top:15px">
      <label class="field-label" for="mnAmount">Jumlah</label>
      <div class="mn-rpinput big"><span>Rp</span><input id="mnAmount" type="number" inputmode="numeric" min="1" step="500" placeholder="0" value="${amount ? Math.round(amount) : ''}"></div>
      <div class="mn-quickamts">
        ${[10000, 20000, 50000, 100000].map(v => `<button type="button" class="chip qg" data-mn="amt-add" data-v="${v}">+${rpShort(v)}</button>`).join('')}
      </div>
    </div>
    <div class="mn-balwarn" id="mnBalWarn" role="alert" hidden></div>

    <div class="field mn-fld-cat" id="mnCatField">
      <div class="field-label">Kategori</div>
      <input type="hidden" id="mnCat" value="${esc(cat)}">
      <div class="mn-catgrid" id="mnCatGrid">
        ${EXPENSE_CATS.map(c => catBtn(c, 'expense', type === 'expense' && c.id === cat)).join('')}
        ${INCOME_CATS.map(c => catBtn(c, 'income', type === 'income' && c.id === cat)).join('')}
      </div>
    </div>

    <div class="field">
      <label class="field-label" id="mnAccLabel" for="mnAcc">${type === 'transfer' ? 'Dari dompet' : (type === 'income' ? 'Masuk ke dompet' : 'Sumber uang (dibayar dari)')}</label>
      ${accSelect('mnAcc', acc)}
      <div class="field-hint" id="mnAccHint"></div>
    </div>
    <div class="field mn-fld-to ${type === 'transfer' ? '' : 'mn-hide'}" id="mnToField">
      <label class="field-label" for="mnTo">Ke dompet</label>
      ${accSelect('mnTo', toAcc)}
    </div>

    <div class="field">
      <label class="field-label" for="mnDate">Tanggal</label>
      <input class="input" id="mnDate" type="date" value="${date}" max="${todayKey()}">
    </div>
    <div class="field">
      <label class="field-label" for="mnNote">Catatan <span class="mn-opt">(opsional)</span></label>
      <input class="input" id="mnNote" value="${esc(note)}" maxlength="180" placeholder="mis. makan siang, gaji bulanan, isi bensin">
    </div>

    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-mn="tx-save" data-id="${tx ? esc(tx.id) : ''}">${tx ? 'Simpan perubahan' : 'Simpan transaksi'}</button>
    </div>
    ${tx ? `<button class="btn block danger sm" style="margin-top:10px" data-mn="tx-del" data-id="${esc(tx.id)}">${Ic('hapus', 17)} Hapus transaksi</button>` : ''}
    `);
  syncTxType(type);
}

/* Periksa apakah nominal pengeluaran/transfer melebihi saldo dompet sumber.
   Menampilkan peringatan di dalam formulir dan menonaktifkan tombol simpan. */
function txBalanceInfo(){
  const seg = $('#mnTypeSeg');
  const typeBtn = seg ? $('button.on', seg) : null;
  const type = typeBtn ? typeBtn.dataset.type : 'expense';
  if(type !== 'expense' && type !== 'transfer') return null;
  const amount = parseAmount($('#mnAmount') && $('#mnAmount').value);
  const acc = ($('#mnAcc') && $('#mnAcc').value) || '';
  const saveBtn = $('#sheet [data-mn="tx-save"]');
  const editingId = saveBtn ? (saveBtn.dataset.id || '') : '';
  const avail = accountBalance(acc, editingId || null);
  return {
    type, amount, acc, accName: accountName(acc), avail,
    over: amount > 0 && amount > avail,
  };
}

function txBalanceCheck(){
  const box = $('#mnBalWarn');
  const saveBtn = $('#sheet [data-mn="tx-save"]');
  const amtWrap = $('#mnAmount') ? $('#mnAmount').closest('.mn-rpinput') : null;
  const hint = $('#mnAccHint');
  const info = txBalanceInfo();
  if(!$('#mnBalWarn') && !hint) return info;
  const editingId = saveBtn ? (saveBtn.dataset.id || '') : '';
  if(hint){
    const accEl = $('#mnAcc');
    const accId = info ? info.acc : (accEl ? accEl.value : '');
    const bal = info ? info.avail : accountBalance(accId, editingId || null);
    hint.innerHTML = `Saldo ${esc(accountName(accId))} saat ini: <b>${rp(bal)}</b>` + (info && info.type === 'transfer' ? ' — dipakai untuk transfer.' : '.');
    hint.classList.toggle('neg', bal < 0);
  }
  if(!box) return info;
  if(!info || !info.over){
    box.hidden = true;
    box.innerHTML = '';
    if(amtWrap) amtWrap.classList.remove('is-over');
    if(saveBtn) saveBtn.disabled = false;
    return info;
  }
  const what = info.type === 'transfer' ? 'transfer' : 'pengeluaran';
  const kurang = info.amount - Math.max(0, info.avail);
  box.innerHTML = `<b>Saldo kurang.</b> Saldo ${esc(info.accName)} ${rp(info.avail)}, tidak cukup untuk ${what} ${rp(info.amount)}. ` +
    `Kurang ${rp(kurang)} — kurangi jumlahnya atau pilih dompet lain.`;
  box.hidden = false;
  if(amtWrap) amtWrap.classList.add('is-over');
  if(saveBtn) saveBtn.disabled = true;
  return info;
}

function saveTx(id){
  const seg = $('#mnTypeSeg');
  const typeBtn = seg ? $('button.on', seg) : null;
  const type = typeBtn ? typeBtn.dataset.type : 'expense';
  const amount = parseAmount($('#mnAmount') && $('#mnAmount').value);
  if(!amount){ toast('Isi jumlah dengan angka lebih dari 0'); return; }
  const date = ($('#mnDate') && $('#mnDate').value) || todayKey();
  if(date > todayKey()){ toast('Tanggal tidak boleh di masa depan'); return; }
  const account = $('#mnAcc').value;
  const note = ($('#mnNote') && $('#mnNote').value.trim()) || '';
  let toAccount = null, category = 'lain';
  if(type === 'transfer'){
    toAccount = $('#mnTo').value;
    if(toAccount === account){ toast('Dompet asal dan tujuan harus berbeda'); return; }
    category = 'transfer';
  } else {
    const catEl = $('#mnCat');
    category = catEl ? catEl.value : (type === 'income' ? 'lain-in' : 'lain');
    const valid = (type === 'income' ? INCOME_CATS : EXPENSE_CATS).some(c => c.id === category);
    if(!valid) category = type === 'income' ? 'lain-in' : 'lain';
  }
  /* Pengeluaran & transfer tidak boleh melebihi saldo dompet sumber. */
  if(type === 'expense' || type === 'transfer'){
    const avail = accountBalance(account, id || null);
    if(amount > avail){
      txBalanceCheck();
      const what = type === 'transfer' ? 'Transfer' : 'Pengeluaran';
      toast('Saldo kurang! ' + what + ' tidak bisa dilanjutkan — saldo ' + accountName(account) + ' ' + rp(avail) + '.');
      return;
    }
  }
  const payload = { type, amount, category, account, toAccount, date, note };
  let res;
  if(id){
    res = Store.updateTx(id, payload);
    if(!res){ toast('Gagal menyimpan perubahan'); return; }
    closeAndRefresh('Transaksi diperbarui');
  } else {
    res = Store.addTx(payload);
    if(!res){ toast('Gagal menyimpan transaksi'); return; }
    closeAndRefresh(type === 'transfer' ? 'Transfer dicatat' : (type === 'income' ? 'Pemasukan dicatat' : 'Pengeluaran dicatat'));
  }
}

/* ---------- Anggaran ---------- */

function openBudgetSheet(){
  const f = fin();
  openSheet('Anggaran bulanan', 'Tetapkan batas pengeluaran. Kosongkan kolom yang tidak ingin dibatasi.',
    `
    <div class="field">
      <label class="field-label" for="mnb_total">Batas total bulanan <span class="mn-opt">(opsional)</span></label>
      <div class="mn-rpinput"><span>Rp</span><input id="mnb_total" data-mnb="_total" type="number" inputmode="numeric" min="0" step="10000" placeholder="0" value="${f.budgets._total || ''}"></div>
      <div class="field-hint">Bila dikosongkan, total anggaran adalah jumlah semua batas kategori di bawah.</div>
    </div>
    <div class="field-label" style="margin-bottom:8px">Batas per kategori</div>
    <div class="mn-budgetlist">
      ${EXPENSE_CATS.map(c => `
        <div class="mn-budgetrow">
          <label for="mnb_${c.id}"><span class="mn-ic" style="background:${c.soft}">${Ic(c.icon, 17)}</span>${esc(c.label)}</label>
          <div class="mn-rpinput"><span>Rp</span><input id="mnb_${c.id}" data-mnb="${c.id}" type="number" inputmode="numeric" min="0" step="10000" placeholder="0" value="${f.budgets[c.id] || ''}"></div>
        </div>`).join('')}
    </div>
    <div class="btn-row" style="margin-top:16px">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-mn="budget-save">Simpan anggaran</button>
    </div>
    `);
}

function saveBudget(){
  const obj = {};
  $$('#sheet [data-mnb]').forEach(inp => {
    const n = Math.round(+inp.value || 0);
    if(n > 0) obj[inp.dataset.mnb] = n;
  });
  Store.setBudgets(obj);
  const total = totalBudget(fin());
  closeAndRefresh(total > 0 ? 'Anggaran disimpan' : 'Anggaran dikosongkan');
}

/* ---------- Target tabungan ---------- */

function openGoalsAllSheet(){
  const goals = fin().goals;
  openSheet('Semua target tabungan', 'Ketuk salah satu untuk melihat rincian, menambah dana, atau mengubah target.',
    goals.length ? `<div class="mn-goals">${goals.map(goalCard).join('')}</div>` : '<div class="mn-empty"><div class="mn-empty-t">Belum ada target</div></div>' +
    `<button class="btn block ghost sm" style="margin-top:14px" data-mn="goal-add">${Glyph('plus', 16)} Buat target tabungan</button>`);
}

function openGoalSheet(id){
  const g = id ? fin().goals.find(x => x.id === id) : null;
  openSheet(g ? 'Ubah target tabungan' : 'Target tabungan baru',
    g ? 'Ubah nama, nominal target, atau tenggat.' : 'Tentukan mau menabung untuk apa dan berapa targetnya.',
    `
    <div class="field">
      <label class="field-label" for="mnGoalName">Nama target</label>
      <input class="input" id="mnGoalName" maxlength="60" placeholder="mis. Dana darurat, Liburan, Laptop baru" value="${g ? esc(g.name) : ''}">
    </div>
    <div class="field">
      <label class="field-label" for="mnGoalTarget">Nominal target</label>
      <div class="mn-rpinput"><span>Rp</span><input id="mnGoalTarget" type="number" inputmode="numeric" min="1" step="50000" placeholder="0" value="${g ? Math.round(g.target) : ''}"></div>
    </div>
    <div class="field">
      <label class="field-label" for="mnGoalDeadline">Tenggat <span class="mn-opt">(opsional)</span></label>
      <input class="input" id="mnGoalDeadline" type="date" min="${todayKey()}" value="${g && g.deadline ? g.deadline : ''}">
      <div class="field-hint">Dengan tenggat, Monetra menghitung berapa yang perlu disisihkan tiap bulan.</div>
    </div>
    ${g ? '' : `
    <div class="field">
      <label class="field-label" for="mnGoalInitial">Sudah terkumpul <span class="mn-opt">(opsional)</span></label>
      <div class="mn-rpinput"><span>Rp</span><input id="mnGoalInitial" type="number" inputmode="numeric" min="0" step="10000" placeholder="0"></div>
    </div>`}
    <div class="field">
      <label class="field-label" for="mnGoalNote">Catatan <span class="mn-opt">(opsional)</span></label>
      <textarea class="input" id="mnGoalNote" maxlength="240" placeholder="mis. sisihkan dari bonus, beli di akhir tahun">${g ? esc(g.note) : ''}</textarea>
    </div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-mn="goal-save" data-id="${g ? esc(g.id) : ''}">${g ? 'Simpan perubahan' : 'Buat target'}</button>
    </div>
    ${g ? `<button class="btn block danger sm" style="margin-top:10px" data-mn="goal-del" data-id="${esc(g.id)}">${Ic('hapus', 17)} Hapus target</button>` : ''}
    `);
}

function saveGoal(id){
  const name = ($('#mnGoalName') && $('#mnGoalName').value.trim()) || '';
  const target = parseAmount($('#mnGoalTarget') && $('#mnGoalTarget').value);
  const deadline = ($('#mnGoalDeadline') && $('#mnGoalDeadline').value) || '';
  const note = ($('#mnGoalNote') && $('#mnGoalNote').value.trim()) || '';
  if(!name){ toast('Isi nama target'); return; }
  if(!target){ toast('Isi nominal target lebih dari 0'); return; }
  if(deadline && deadline < todayKey()){ toast('Tenggat tidak boleh sebelum hari ini'); return; }
  if(id){
    const res = Store.updateGoal(id, { name, target, deadline, note });
    if(!res){ toast('Gagal menyimpan target'); return; }
    closeAndRefresh('Target diperbarui');
  } else {
    const initial = parseAmount($('#mnGoalInitial') && $('#mnGoalInitial').value);
    const g = Store.addGoal({ name, target, deadline, note });
    if(!g){ toast('Gagal membuat target'); return; }
    if(initial > 0) Store.addGoalFund(g.id, initial, todayKey(), 'Saldo awal');
    closeAndRefresh('Target tabungan dibuat');
  }
}

function openGoalDetailSheet(id){
  const g = fin().goals.find(x => x.id === id);
  if(!g){ toast('Target tidak ditemukan'); refresh(); return; }
  const gi = goalInfo(g);
  const funds = goalFunds(g);
  let deadlineLine = 'Tanpa tenggat';
  if(g.deadline){
    if(gi.daysLeft != null && gi.daysLeft >= 0){
      deadlineLine = dateObj(g.deadline).getDate() + ' ' + ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][dateObj(g.deadline).getMonth()] + ' ' + dateObj(g.deadline).getFullYear() + ' · ' + gi.daysLeft + ' hari lagi';
    } else {
      deadlineLine = 'Tenggat sudah lewat';
    }
  }
  openSheet(g.name, 'Rincian target tabungan',
    `
    <div class="mn-goaldetail">
      <div class="mn-goal-top">
        <span class="mn-goal-ic">${Ic('target', 26)}</span>
        <div class="mn-goal-main">
          <div class="mn-goal-name">${esc(g.name)}${gi.reached ? ' <span class="badge green">Tercapai</span>' : ''}</div>
          <div class="mn-goal-sub">${rp(gi.saved)} <small>dari ${rp(gi.target)}</small></div>
        </div>
        <span class="mn-goal-pct">${Math.round(gi.percent)}%</span>
      </div>
      <div class="mn-bar"><i class="${gi.reached ? 'done' : ''}" style="width:${gi.percent.toFixed(1)}%"></i></div>
    </div>
    <div class="stats mn-stats" style="margin-top:14px">
      <div class="stat"><div class="stat-k">Terkumpul</div><div class="stat-v" style="color:var(--teal)">${rp(gi.saved)}</div></div>
      <div class="stat"><div class="stat-k">${gi.reached ? 'Melebihi target' : 'Masih kurang'}</div><div class="stat-v">${rp(gi.reached ? Math.max(0, gi.saved - gi.target) : gi.left)}</div></div>
    </div>
    <div class="card flat mn-kvcard">
      <div class="kv"><span class="kv-k">Tenggat</span><span class="kv-v">${deadlineLine}</span></div>
      ${g.deadline && gi.monthlyNeed ? `<div class="kv"><span class="kv-k">Perlu disisihkan</span><span class="kv-v" style="color:var(--brand)">${rp(gi.monthlyNeed)} <small>/bulan</small></span></div>` : ''}
      ${g.note ? `<div class="kv"><span class="kv-k">Catatan</span><span class="kv-v mn-kvnote">${esc(g.note)}</span></div>` : ''}
    </div>
    <div class="btn-row" style="margin-top:4px;margin-bottom:10px">
      <button class="btn" data-mn="goal-fund" data-id="${esc(g.id)}" data-mode="add">${Glyph('plus', 16)} Tambah dana</button>
      <button class="btn ghost" data-mn="goal-fund" data-id="${esc(g.id)}" data-mode="out"${gi.saved <= 0 ? ' disabled' : ''}>Tarik dana</button>
    </div>
    <button class="btn block soft sm" data-mn="goal-edit" data-id="${esc(g.id)}">Ubah target</button>

    <div class="mn-sublabel">Riwayat setoran</div>
    ${funds.length ? funds.map(c => `
      <div class="mn-fundrow">
        <div class="mn-fund-main">
          <b class="${c.amount > 0 ? 'in' : 'out'}">${c.amount > 0 ? '+' : '−'}${rp(Math.abs(c.amount))}</b>
          <span>${dayLabel(c.date)}${c.date.slice(0,4) !== todayKey().slice(0,4) ? ' ' + c.date.slice(0,4) : ''}${c.note ? ' · ' + esc(c.note) : ''}</span>
        </div>
        <button class="mn-iconlink" data-mn="goal-fund-del" data-id="${esc(g.id)}" data-cid="${esc(c.id)}" aria-label="Hapus setoran">${Glyph('close', 15)}</button>
      </div>`).join('') : '<div class="mn-muted">Belum ada setoran. Mulai dengan menekan “Tambah dana”.</div>'}
    <div class="note info" style="margin-top:12px">Target tabungan bersifat catatan perencanaan dan tidak mengurangi saldo dompet otomatis.</div>
    `);
}

function openGoalFundSheet(id, mode){
  const g = fin().goals.find(x => x.id === id);
  if(!g){ toast('Target tidak ditemukan'); return; }
  const gi = goalInfo(g);
  const out = mode === 'out';
  openSheet(out ? 'Tarik dana' : 'Tambah dana',
    g.name + ' · terkumpul ' + rp(gi.saved) + ' dari ' + rp(gi.target),
    `
    <div class="field">
      <label class="field-label" for="mnFundAmount">Jumlah ${out ? 'yang ditarik' : 'setoran'}</label>
      <div class="mn-rpinput big"><span>Rp</span><input id="mnFundAmount" type="number" inputmode="numeric" min="1" step="10000" placeholder="0"${out ? ' max="' + Math.round(gi.saved) + '"' : ''}></div>
      ${out ? `<div class="field-hint">Maksimal ${rp(gi.saved)}. Menarik dana akan mengurangi progres target.</div>` : ''}
    </div>
    <div class="field">
      <label class="field-label" for="mnFundDate">Tanggal</label>
      <input class="input" id="mnFundDate" type="date" value="${todayKey()}" max="${todayKey()}">
    </div>
    <div class="field">
      <label class="field-label" for="mnFundNote">Catatan <span class="mn-opt">(opsional)</span></label>
      <input class="input" id="mnFundNote" maxlength="120" placeholder="${out ? 'mis. dipakai untuk perbaikan' : 'mis. dari gaji bulan ini'}">
    </div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-mn="fund-save" data-id="${esc(g.id)}" data-mode="${out ? 'out' : 'add'}">${out ? 'Tarik dana' : 'Simpan setoran'}</button>
    </div>
    `);
}

/* ---------- Tagihan rutin ---------- */

function openBillSheet(id){
  const f = fin();
  const b = id ? f.bills.find(x => x.id === id) : null;
  const acc = b ? b.account : accounts()[0].id;
  openSheet(b ? 'Ubah tagihan rutin' : 'Tagihan rutin baru',
    'Tagihan bulanan yang muncul terus setiap bulan sampai dihapus.',
    `
    <div class="field">
      <label class="field-label" for="mnBillName">Nama tagihan</label>
      <input class="input" id="mnBillName" maxlength="60" placeholder="mis. Listrik, Internet, Kos" value="${b ? esc(b.name) : ''}">
    </div>
    <div class="field">
      <label class="field-label" for="mnBillAmount">Nominal</label>
      <div class="mn-rpinput"><span>Rp</span><input id="mnBillAmount" type="number" inputmode="numeric" min="1" step="5000" placeholder="0" value="${b ? Math.round(b.amount) : ''}"></div>
    </div>
    <div class="input-group">
      <div class="field">
        <label class="field-label" for="mnBillCat">Kategori</label>
        <select class="select" id="mnBillCat">${catOptions(b ? b.category : 'tagihan')}</select>
      </div>
      <div class="field">
        <label class="field-label" for="mnBillDay">Tgl jatuh tempo</label>
        <select class="select" id="mnBillDay">
          ${Array.from({ length:31 }, (_, i) => i + 1).map(d => `<option value="${d}"${(b ? b.dueDay : 1) === d ? ' selected' : ''}>Tanggal ${d}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="field">
      <label class="field-label" for="mnBillAcc">Dibayar dari dompet</label>
      ${accSelect('mnBillAcc', acc)}
    </div>
    <div class="field">
      <label class="field-label" for="mnBillNote">Catatan <span class="mn-opt">(opsional)</span></label>
      <input class="input" id="mnBillNote" maxlength="160" placeholder="mis. token listrik, paket 50 Mbps" value="${b ? esc(b.note) : ''}">
    </div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-mn="bill-save" data-id="${b ? esc(b.id) : ''}">${b ? 'Simpan perubahan' : 'Tambah tagihan'}</button>
    </div>
    ${b ? `<button class="btn block danger sm" style="margin-top:10px" data-mn="bill-del" data-id="${esc(b.id)}">${Ic('hapus', 17)} Hapus tagihan</button>` : ''}
    `);
}

/* ---------- Dompet / rekening ---------- */

function openAccountSheet(id){
  const a = id ? accounts().find(x => x.id === id) : null;
  const bal = a ? accountsBalances(fin()).find(x => x.acc.id === a.id).balance : 0;
  openSheet(a ? 'Ubah dompet / rekening' : 'Dompet / rekening baru',
    a ? 'Saldo saat ini ' + rp(bal) + ' (dari saldo awal + seluruh transaksi).' : 'Tambahkan sumber uang: tunai, rekening bank, e-wallet, atau lainnya.',
    `
    <div class="field">
      <label class="field-label" for="mnAccName">Nama</label>
      <input class="input" id="mnAccName" maxlength="40" placeholder="mis. Dompet harian, BCA, GoPay" value="${a ? esc(a.name) : ''}">
    </div>
    <div class="field">
      <label class="field-label" for="mnAccKind">Jenis</label>
      <select class="select" id="mnAccKind">
        ${ACC_KINDS.map(k => `<option value="${k.id}"${(a ? a.kind : 'cash') === k.id ? ' selected' : ''}>${k.label}</option>`).join('')}
      </select>
      <div class="field-hint">Tunai untuk uang cash, Bank untuk rekening bank (mis. BCA, BRI, Mandiri), E-Wallet untuk GoPay/OVO/DANA. Tambahkan tiap rekening satu per satu supaya saldonya terpantau sendiri-sendiri.</div>
    </div>
    <div class="field">
      <label class="field-label" for="mnAccInitial">Saldo awal</label>
      <div class="mn-rpinput"><span>Rp</span><input id="mnAccInitial" type="number" inputmode="numeric" step="1000" placeholder="0" value="${a ? Math.round(a.initial) : ''}"></div>
      <div class="field-hint">Saldo yang sudah ada sebelum mulai mencatat di Monetra.</div>
    </div>
    <div class="btn-row">
      <button class="btn ghost" data-close="1">Batal</button>
      <button class="btn" data-mn="acc-save" data-id="${a ? esc(a.id) : ''}">${a ? 'Simpan perubahan' : 'Tambah dompet'}</button>
    </div>
    ${a ? `<button class="btn block danger sm" style="margin-top:10px" data-mn="acc-del" data-id="${esc(a.id)}"${accounts().length <= 1 ? ' disabled' : ''}>${Ic('hapus', 17)} Hapus dompet</button>` : ''}
    ${a && accounts().length <= 1 ? '<div class="field-hint" style="text-align:center;margin-top:6px">Minimal harus ada satu dompet.</div>' : ''}
    `);
}

/* ==========================================================================
   EVENT DELEGATION (data-mn)
   ========================================================================== */

function openAddTx(type){
  if(type === 'transfer' && accounts().length < 2){
    toast('Butuh minimal dua dompet untuk transfer. Tambah dompet dulu.');
    return;
  }
  openTxSheet(null, type);
}

function onDocClick(e){
  const el = e.target.closest('[data-mn]');
  if(!el) return;
  const act = el.dataset.mn;

  switch(act){
    /* Navigasi bulan & filter */
    case 'month': {
      const dir = +el.dataset.dir || 0;
      if(dir > 0 && ui.month >= currentMonth()) return;
      ui.month = addMonths(ui.month, dir);
      ui.txLimit = 20;
      refresh();
      break;
    }
    case 'month-today':
      ui.month = currentMonth();
      ui.txLimit = 20;
      refresh();
      break;
    case 'tx-filter':
      ui.filter = el.dataset.filter || 'all';
      ui.txLimit = 20;
      refresh();
      break;
    case 'tx-more': {
      ui.txLimit += 20;
      const box = $('#mnTxList');
      if(box) box.innerHTML = txListHTML(fin(), ui.month);
      break;
    }

    /* Transaksi */
    case 'tx-add': openAddTx(el.dataset.type || 'expense'); break;
    case 'tx-edit': {
      const id = el.dataset.id;
      if(id) openTxSheet(id);
      break;
    }
    case 'tx-type': syncTxType(el.dataset.type || 'expense'); break;
    case 'cat': {
      const grid = $('#mnCatGrid');
      if(!grid) return;
      const kind = el.dataset.kind;
      $$('.mn-cat', grid).forEach(b => { if(b.dataset.kind === kind) b.classList.remove('on'); });
      el.classList.add('on');
      const hidden = $('#mnCat');
      if(hidden) hidden.value = el.dataset.cat || '';
      break;
    }
    case 'amt-add': {
      const inp = $('#mnAmount');
      if(inp){
        inp.value = (Math.round(+inp.value) || 0) + (+el.dataset.v || 0);
        inp.focus();
      }
      txBalanceCheck();
      break;
    }
    case 'tx-save': saveTx(el.dataset.id || ''); break;
    case 'tx-del': {
      const id = el.dataset.id;
      if(id && confirm('Hapus transaksi ini? Saldo dompet akan disesuaikan.')){
        Store.deleteTx(id);
        closeAndRefresh('Transaksi dihapus');
      }
      break;
    }

    /* Anggaran */
    case 'budget': openBudgetSheet(); break;
    case 'budget-save': saveBudget(); break;

    /* Target tabungan */
    case 'goals-all': openGoalsAllSheet(); break;
    case 'goal-add': openGoalSheet(null); break;
    case 'goal-edit': openGoalSheet(el.dataset.id || ''); break;
    case 'goal-save': saveGoal(el.dataset.id || ''); break;
    case 'goal-del': {
      const id = el.dataset.id;
      if(id && confirm('Hapus target tabungan ini beserta riwayat setorannya?')){
        Store.deleteGoal(id);
        closeAndRefresh('Target dihapus');
      }
      break;
    }
    case 'goal-detail': openGoalDetailSheet(el.dataset.id || ''); break;
    case 'goal-fund': openGoalFundSheet(el.dataset.id || '', el.dataset.mode || 'add'); break;
    case 'fund-save': {
      const id = el.dataset.id, mode = el.dataset.mode;
      const amount = parseAmount($('#mnFundAmount') && $('#mnFundAmount').value);
      if(!amount){ toast('Isi jumlah lebih dari 0'); return; }
      const g = fin().goals.find(x => x.id === id);
      if(!g){ toast('Target tidak ditemukan'); return; }
      const gi = goalInfo(g);
      if(mode === 'out' && amount > gi.saved){ toast('Jumlah melebihi dana yang terkumpul'); return; }
      const date = ($('#mnFundDate') && $('#mnFundDate').value) || todayKey();
      if(date > todayKey()){ toast('Tanggal tidak boleh di masa depan'); return; }
      const note = ($('#mnFundNote') && $('#mnFundNote').value.trim()) || '';
      Store.addGoalFund(id, mode === 'out' ? -amount : amount, date, note);
      if(mode === 'out') closeAndRefresh('Dana ditarik dari target');
      else closeAndRefresh(gi.saved + amount >= g.target ? 'Mantap, target tercapai!' : 'Setoran ditambahkan');
      break;
    }
    case 'goal-fund-del': {
      const id = el.dataset.id, cid = el.dataset.cid;
      const g = fin().goals.find(x => x.id === id);
      if(!g) return;
      const c = (g.contributions || []).find(x => x.id === cid);
      if(!c) return;
      const gi = goalInfo(g);
      if(gi.saved - c.amount < 0){ toast('Tidak bisa dihapus: dana target akan minus'); break; }
      if(confirm('Hapus catatan setoran ini?')){
        Store.deleteGoalFund(id, cid);
        openGoalDetailSheet(id);
        refresh();
        toast('Setoran dihapus');
      }
      break;
    }

    /* Tagihan */
    case 'bill-add': openBillSheet(null); break;
    case 'bill-edit': openBillSheet(el.dataset.id || ''); break;
    case 'bill-save': {
      const id = el.dataset.id;
      const name = ($('#mnBillName') && $('#mnBillName').value.trim()) || '';
      const amount = parseAmount($('#mnBillAmount') && $('#mnBillAmount').value);
      const category = ($('#mnBillCat') && $('#mnBillCat').value) || 'tagihan';
      const dueDay = Math.max(1, Math.min(31, Math.round(+($('#mnBillDay') && $('#mnBillDay').value) || 1)));
      const account = ($('#mnBillAcc') && $('#mnBillAcc').value) || accounts()[0].id;
      const note = ($('#mnBillNote') && $('#mnBillNote').value.trim()) || '';
      if(!name){ toast('Isi nama tagihan'); return; }
      if(!amount){ toast('Isi nominal tagihan lebih dari 0'); return; }
      if(id){
        if(!Store.updateBill(id, { name, amount, category, account, dueDay, note })){ toast('Gagal menyimpan tagihan'); return; }
        closeAndRefresh('Tagihan diperbarui');
      } else {
        if(!Store.addBill({ name, amount, category, account, dueDay, note })){ toast('Gagal menambah tagihan'); return; }
        closeAndRefresh('Tagihan rutin ditambahkan');
      }
      break;
    }
    case 'bill-del': {
      const id = el.dataset.id;
      if(id && confirm('Hapus tagihan rutin ini? Transaksi yang sudah tercatat tidak ikut terhapus.')){
        Store.deleteBill(id);
        closeAndRefresh('Tagihan dihapus');
      }
      break;
    }
    case 'bill-pay': {
      const id = el.dataset.id;
      const f = fin();
      const b = f.bills.find(x => x.id === id);
      if(!b) break;
      const ym = currentMonth();
      if(b.lastPaidMonth === ym){ toast('Tagihan ini sudah ditandai lunas bulan ini'); break; }
      const avail = accountBalance(b.account);
      if(b.amount > avail){
        toast('Saldo kurang! Saldo ' + accountName(b.account) + ' ' + rp(avail) + ', tidak cukup untuk membayar ' + b.name + ' (' + rp(b.amount) + ').');
        break;
      }
      const tx = Store.addTx({
        type: 'expense', amount: b.amount, category: b.category, account: b.account,
        date: todayKey(), note: 'Tagihan: ' + b.name, billId: b.id,
      });
      if(!tx){ toast('Gagal mencatat pembayaran'); break; }
      Store.updateBill(id, { lastPaidMonth: ym, lastTxId: tx.id });
      refresh();
      toast(b.name + ' ditandai lunas · ' + rp(b.amount));
      break;
    }
    case 'bill-unpay': {
      const id = el.dataset.id;
      const b = fin().bills.find(x => x.id === id);
      if(!b) break;
      if(b.lastPaidMonth !== currentMonth()){
        toast('Hanya pembayaran bulan ini yang bisa dibatalkan');
        break;
      }
      if(!confirm('Batalkan pembayaran ' + b.name + ' bulan ini? Transaksi pengeluarannya ikut dihapus.')) break;
      if(b.lastTxId) Store.deleteTx(b.lastTxId);
      Store.updateBill(id, { lastPaidMonth: '', lastTxId: null });
      refresh();
      toast('Pembayaran ' + b.name + ' dibatalkan');
      break;
    }

    /* Dompet */
    case 'acc-add': openAccountSheet(null); break;
    case 'acc-edit': openAccountSheet(el.dataset.id || ''); break;
    case 'acc-save': {
      const id = el.dataset.id;
      const name = ($('#mnAccName') && $('#mnAccName').value.trim()) || '';
      const kind = ($('#mnAccKind') && $('#mnAccKind').value) || 'cash';
      const initial = Math.round(+($('#mnAccInitial') && $('#mnAccInitial').value) || 0);
      if(!name){ toast('Isi nama dompet'); return; }
      if(id){
        if(!Store.updateAccount(id, { name, kind, initial })){ toast('Gagal menyimpan dompet'); return; }
        closeAndRefresh('Dompet diperbarui');
      } else {
        if(!Store.addAccount({ name, kind, initial })){ toast('Gagal menambah dompet'); return; }
        closeAndRefresh('Dompet ditambahkan');
      }
      break;
    }
    case 'acc-del': {
      const id = el.dataset.id;
      const accs = accounts();
      if(accs.length <= 1){ toast('Minimal harus ada satu dompet'); break; }
      const other = accs.find(a => a.id !== id);
      if(id && confirm('Hapus dompet ini? Semua transaksi dan tagihan yang memakainya akan dipindahkan ke ' + (other ? other.name : 'dompet lain') + '.')){
        Store.deleteAccount(id);
        closeAndRefresh('Dompet dihapus, transaksi dipindahkan');
      }
      break;
    }

    /* Alat */
    case 'csv-month': downloadCSV(ui.month); break;
    case 'csv-all': downloadCSV(''); break;
    case 'reset': {
      if(confirm('Hapus SEMUA data Monetra (transaksi, dompet, anggaran, target tabungan, tagihan)? Tindakan ini tidak bisa dibatalkan.')){
        Store.resetFinance();
        ui.month = currentMonth();
        ui.filter = 'all';
        ui.q = '';
        ui.txLimit = 20;
        refresh();
        toast('Data Monetra dihapus');
      }
      break;
    }
  }
}

function onDocInput(e){
  const el = e.target;
  if(!el || !el.matches) return;
  if(el.matches('#mnAmount, #mnAcc, #mnTo')){
    txBalanceCheck();
    return;
  }
  if(el.matches('[data-mn="search"]')){
    ui.q = el.value || '';
    ui.txLimit = 20;
    const box = $('#mnTxList');
    if(box) box.innerHTML = txListHTML(fin(), ui.month);
  }
}
function onDocChange(e){
  const el = e.target;
  if(el && el.matches && el.matches('#mnAcc, #mnTo')) txBalanceCheck();
}

document.addEventListener('click', onDocClick);
document.addEventListener('input', onDocInput);
document.addEventListener('change', onDocChange);

/* ==========================================================================
   API PUBLIK
   ========================================================================== */

function homeSummary(){
  const ym = currentMonth();
  const f = fin();
  const tot = monthTotals(ym);
  const budget = totalBudget(f);
  const today = todayTotals();
  const left = budget > 0 ? budget - tot.expense : null;
  const tKey = todayKey();
  const unpaid = f.bills.filter(b => b.active !== false && !billStatus(b, ym).paid);
  const dueSoon = unpaid.filter(b => {
    const st = billStatus(b, ym);
    if(st.overdue) return true;
    return Math.round((dateObj(st.dueKey) - dateObj(tKey)) / 86400000) <= 3;
  });
  const overdue = unpaid.filter(b => billStatus(b, ym).overdue);
  return {
    expense: tot.expense, income: tot.income, today: today.expense,
    budget, left, todayCount: f.txs.filter(t => t.date === tKey && t.type === 'expense').length,
    billsDue: dueSoon.length,
    billsOverdue: overdue.length,
    billsDueAmount: dueSoon.reduce((s, b) => s + (b.amount || 0), 0),
  };
}

window.Monetra = {
  view, homeSummary,
  openTx: function(type){ openAddTx(type || 'expense'); },
  openBudget: openBudgetSheet,
  refresh: refresh,
  _ui: ui,
  _buildCSV: buildCSV,
};

})();
