/* ==========================================================================
   _build.mjs — pembuat aset ikon kustom "Sekar"
   Gaya mengikuti ikon Plasticine (Icons8): garis luar tebal #1F212B,
   isian pastel tanah liat, sudut membulat, highlight lembut di atas,
   bayangan tipis di bawah. Kanvas 64x64, tebal garis 2.6.
   Jalankan: node icons/custom/_build.mjs
   ========================================================================== */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const wrap = inner =>
`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
<g stroke="#1F212B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
${inner.trim()}
</g>
</svg>
`;

const ICONS = {

  /* ---------------- PROTEIN NABATI ---------------- */
  tempe: `
<rect x="11" y="21" width="42" height="26" rx="7" fill="#E8D7B2"/>
<path d="M15 27h34" stroke="#F6ECD8" stroke-width="4"/>
<path d="M11 40h42v1a6 6 0 0 1-6 6H17a6 6 0 0 1-6-6z" fill="#D6C096" stroke="none"/>
<circle cx="22" cy="35" r="1.8" fill="#C3A87B" stroke="none"/>
<circle cx="31" cy="41" r="1.7" fill="#C3A87B" stroke="none"/>
<circle cx="40" cy="34" r="1.9" fill="#C3A87B" stroke="none"/>
<circle cx="46" cy="41" r="1.5" fill="#C3A87B" stroke="none"/>
<circle cx="27" cy="30" r="1.4" fill="#C3A87B" stroke="none"/>
<rect x="11" y="21" width="42" height="26" rx="7"/>
`,

  tahu: `
<path d="M14 24l18-8 18 8v18l-18 8-18-8z" fill="#FBF5E2"/>
<path d="M14 24l18 8 18-8" fill="none"/>
<path d="M32 32v18" fill="none"/>
<path d="M14 24l18 8v18" fill="#F1E8CE" stroke="none"/>
<path d="M32 32l18-8v18l-18 8z" fill="#E7DBBC" stroke="none" opacity=".55"/>
<path d="M20 21l7 3" stroke="#FFFDF3" stroke-width="2.4"/>
<path d="M14 24l18-8 18 8v18l-18 8-18-8z" fill="none"/>
`,

  /* ---------------- KARBO ---------------- */
  roti: `
<path d="M13 39c-3-12 6-21 19-21s22 9 19 21c-1 5-7 8-19 8s-18-3-19-8z" fill="#EDC98C"/>
<path d="M13 39c1 5 7 8 19 8s18-3 19-8" stroke="#D9AE6E" stroke-width="2" opacity=".9"/>
<path d="M20 30c3-5 9-7 12-7s9 2 12 7" stroke="#C89C5E" stroke-width="2.2"/>
<path d="M24 36l2-5M32 36v-6M40 36l-2-5" stroke="#C89C5E" stroke-width="2"/>
`,

  bubur: `
<path d="M9 31h46c0 13-10 21-23 21S9 44 9 31z" fill="#6474A6"/>
<path d="M12 37h40c-2 8-9 12-20 12s-18-4-20-12z" fill="#55639B" stroke="none" opacity=".55"/>
<ellipse cx="32" cy="31" rx="23" ry="7" fill="#FBF3DA"/>
<path d="M19 30c0-5 6-9 13-9s13 4 13 9c0 4-6 6-13 6s-13-2-13-6z" fill="#FEF9EA"/>
<path d="M27 27c2-2 8-2 10 0" stroke="#E8DCC0" stroke-width="2"/>
<path d="M41 20l7-6" stroke="#ADBED7" stroke-width="3"/>
<ellipse cx="50" cy="11" rx="4" ry="6" transform="rotate(35 50 11)" fill="#ADBED7"/>
`,

  beras: `
<path d="M17 20h30l-3 34a5 5 0 0 1-5 4H25a5 5 0 0 1-5-4z" fill="#E7E2D0"/>
<path d="M17 20c0-3 2-5 5-5h20c3 0 5 2 5 5z" fill="#CFC7AF"/>
<path d="M19 38h26" stroke="#CFC7AF" stroke-width="2"/>
<path d="M23 45c0-2 1-3 2-3s2 1 2 3-1 3-2 3-2-1-2-3zM31 45c0-2 1-3 2-3s2 1 2 3-1 3-2 3-2-1-2-3zM39 45c0-2 1-3 2-3s2 1 2 3-1 3-2 3-2-1-2-3z" fill="#FBF7E8" stroke="none"/>
<path d="M28 28c1-2 3-3 4-3s3 1 4 3-1 3-4 3-5-1-4-3z" fill="#FBF7E8" stroke="none"/>
`,

  ubi: `
<path d="M20 14c9-4 20 2 25 12 5 9 3 19-4 23-7 5-17 3-23-4-7-8-7-18-2-24 1-2 2-5 4-7z" fill="#C98A5E"/>
<path d="M27 22c4-3 9-2 12 1" stroke="#E0AA7E" stroke-width="2.4"/>
<path d="M22 34c2-2 5-2 7 0M38 40c2-1 4 0 5 2" stroke="#A96C43" stroke-width="1.8"/>
<path d="M17 18c-2-3-2-6 0-8 2 2 3 5 2 8M23 12c0-3 2-5 4-6 0 3-1 6-3 8" fill="#60BD91"/>
`,

  pasta: `
<path d="M9 30h46c0 13-10 22-23 22S9 43 9 30z" fill="#C7DFF1"/>
<ellipse cx="32" cy="30" rx="23" ry="7" fill="#FEFDEF"/>
<path d="M17 28c2-6 8-9 15-9s13 3 15 9c-4 4-9 5-15 5s-11-1-15-5z" fill="#F3C56A"/>
<path d="M21 26c3-3 7-4 11-4s8 1 11 4" stroke="#DFA843" stroke-width="2"/>
<path d="M24 30c3-2 5-2 8 0M33 31c3-2 5-2 8 0" stroke="#DFA843" stroke-width="2"/>
`,

  /* ---------------- PROTEIN HEWANI ---------------- */
  udang: `
<path d="M44 14c-13-3-25 5-27 17-2 11 7 20 17 20 7 0 12-3 14-9" fill="#F6A07A"/>
<path d="M17 31c-2 11 7 20 17 20 7 0 12-3 14-9" fill="#E88E68" stroke="none" opacity=".45"/>
<path d="M21 24c5-4 10-5 15-4M18 33c5-4 11-5 16-4M20 42c5-3 10-3 14-1" stroke="#DE7F58" stroke-width="2"/>
<path d="M48 41c4-2 7-1 9 3-4 0-6 2-8 5-2-3-2-6-1-8z" fill="#F6A07A"/>
<circle cx="45" cy="20" r="2" fill="#1F212B" stroke="none"/>
<path d="M46 16c3-4 6-6 10-6M45 15c1-5 2-8 2-11" stroke-width="1.8"/>
`,

  cumi: `
<path d="M22 10h20l4 12c1 5-1 9-4 12l-4 4H26l-4-4c-3-3-5-7-4-12z" fill="#F6A0B4"/>
<path d="M22 10h20l4 12c1 5-1 9-4 12H22c-3-3-5-7-4-12z" fill="#F9B6C6" stroke="none" opacity=".7"/>
<circle cx="27" cy="22" r="2.2" fill="#1F212B" stroke="none"/>
<circle cx="37" cy="22" r="2.2" fill="#1F212B" stroke="none"/>
<path d="M26 38l-4 12M32 38v12M38 38l4 12" stroke-width="2.2"/>
<path d="M22 44c-3 1-5 3-6 6M42 44c3 1 5 3 6 6" stroke-width="2"/>
`,

  sosis: `
<path d="M14 24c0-5 4-8 9-8h18c5 0 9 3 9 8v16c0 5-4 8-9 8H23c-5 0-9-3-9-8z" fill="#E8886E"/>
<path d="M14 32h46" stroke="#C96A50" stroke-width="2"/>
<path d="M18 20c3-2 6-2 9-2M18 44c3 2 6 2 9 2" stroke="#F2B29B" stroke-width="2.2"/>
<path d="M14 24c0-5 4-8 9-8h18c5 0 9 3 9 8v16c0 5-4 8-9 8H23c-5 0-9-3-9-8z" fill="none"/>
`,

  'ayam-goreng': `
<path d="M40 11c7 0 12 5 12 12 0 8-6 13-12 15-4 1-7 3-9 6l-4 8-5-2 4-9c1-3 0-6-1-9-2-5-1-11 3-15 3-4 7-6 12-6z" fill="#E7B26A"/>
<path d="M43 16c4 0 7 3 7 7 0 5-4 8-8 10" stroke="#C98C42" stroke-width="2.2"/>
<path d="M20 50l-6 4" stroke-width="3"/>
<circle cx="14" cy="55" r="3.4" fill="#FEFDEF"/>
<circle cx="10" cy="52" r="3.4" fill="#FEFDEF"/>
`,

  /* ---------------- LEMAK & BUMBU ---------------- */
  minyak: `
<path d="M26 9h12v8l4 6v27a5 5 0 0 1-5 5H27a5 5 0 0 1-5-5V23l4-6z" fill="#F8E55B"/>
<path d="M22 32h20v18a5 5 0 0 1-5 5H27a5 5 0 0 1-5-5z" fill="#E9D24A" stroke="none" opacity=".55"/>
<rect x="26" y="7" width="12" height="5" rx="2.5" fill="#6474A6"/>
<path d="M32 36c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9z" fill="#60BD91" stroke="none"/>
<path d="M26 9h12v8l4 6v27a5 5 0 0 1-5 5H27a5 5 0 0 1-5-5V23l4-6z" fill="none"/>
`,

  mentega: `
<path d="M12 28l20-8 20 8v16l-20 8-20-8z" fill="#F8E55B"/>
<path d="M12 28l20 8 20-8" fill="none"/>
<path d="M32 36v16" fill="none"/>
<path d="M12 28l20 8v16" fill="#EFD94B" stroke="none"/>
<path d="M32 36l20-8v16l-20 8z" fill="#E3CB3C" stroke="none" opacity=".6"/>
<path d="M17 26l9 3" stroke="#FFF6AE" stroke-width="2.4"/>
<path d="M12 28l20-8 20 8v16l-20 8-20-8z" fill="none"/>
`,

  kelapa: `
<path d="M12 30a20 20 0 0 1 40 0v6a20 20 0 0 1-40 0z" fill="#B77748"/>
<ellipse cx="32" cy="30" rx="20" ry="10" fill="#FEFDEF"/>
<ellipse cx="32" cy="30" rx="14" ry="6.5" fill="#F4EEDD"/>
<path d="M27 30c0-2 2-3 5-3s5 1 5 3-2 3-5 3-5-1-5-3z" fill="#E7DFC7" stroke="none"/>
<path d="M14 32c1 9 8 15 18 15s17-6 18-15" stroke="#9A5F35" stroke-width="2.4" opacity=".8"/>
`,

  bumbu: `
<path d="M24 20h16v6l3 4v22a5 5 0 0 1-5 5H26a5 5 0 0 1-5-5V30l3-4z" fill="#F37E98"/>
<path d="M21 38h22v14a5 5 0 0 1-5 5H26a5 5 0 0 1-5-5z" fill="#E96C88" stroke="none" opacity=".5"/>
<rect x="24" y="14" width="16" height="7" rx="3" fill="#6474A6"/>
<path d="M28 45c2-3 6-3 8 0" stroke="#FEFDEF" stroke-width="2.2"/>
<path d="M24 20h16v6l3 4v22a5 5 0 0 1-5 5H26a5 5 0 0 1-5-5V30l3-4z" fill="none"/>
`,

  /* ---------------- LAUK & MASAKAN ---------------- */
  soto: `
<path d="M8 30h48c0 14-11 23-24 23S8 44 8 30z" fill="#6474A6"/>
<path d="M12 37h40c-2 9-10 13-20 13s-18-4-20-13z" fill="#55639B" stroke="none" opacity=".5"/>
<ellipse cx="32" cy="30" rx="24" ry="7" fill="#E8B45E"/>
<path d="M18 29c3-4 7-5 11-4M34 29c3-4 7-5 11-4" stroke="#F6D79A" stroke-width="2.2"/>
<path d="M23 27l4-4M39 27l4-4" stroke="#60BD91" stroke-width="2.2"/>
<circle cx="30" cy="32" r="2" fill="#FEFDEF" stroke="none"/>
<circle cx="38" cy="33" r="1.7" fill="#FEFDEF" stroke="none"/>
`,

  bakso: `
<path d="M8 30h48c0 14-11 23-24 23S8 44 8 30z" fill="#C7DFF1"/>
<ellipse cx="32" cy="30" rx="24" ry="7" fill="#E8C48A"/>
<circle cx="24" cy="29" r="6" fill="#B77748"/>
<circle cx="38" cy="28" r="6" fill="#C98A5E"/>
<circle cx="31" cy="34" r="5" fill="#A96C43"/>
<path d="M21 27c1-1 2-2 4-2M35 26c1-1 2-2 4-2" stroke="#E0AA7E" stroke-width="1.8"/>
<path d="M16 34c2-2 4-2 6 0M42 35c2-2 4-2 6 0" stroke="#60BD91" stroke-width="2"/>
`,

  sate: `
<path d="M13 51L51 13" stroke="#B77748" stroke-width="3"/>
<rect x="22" y="33" width="13" height="13" rx="4" transform="rotate(45 28.5 39.5)" fill="#C98A5E"/>
<rect x="32" y="23" width="13" height="13" rx="4" transform="rotate(45 38.5 29.5)" fill="#D69A6C"/>
<rect x="42" y="13" width="12" height="12" rx="4" transform="rotate(45 48 19)" fill="#C98A5E"/>
<path d="M27 38l3 3M37 28l3 3M46 18l3 3" stroke="#A96C43" stroke-width="1.6"/>
`,

  martabak: `
<path d="M8 38a24 18 0 0 1 48 0v4a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z" fill="#E8B45E"/>
<ellipse cx="32" cy="38" rx="24" ry="8" fill="#F3C56A"/>
<path d="M12 38c4 4 12 6 20 6s16-2 20-6" stroke="#C98C42" stroke-width="2.2"/>
<circle cx="24" cy="37" r="2.2" fill="#B77748" stroke="none"/>
<circle cx="32" cy="40" r="2.2" fill="#B77748" stroke="none"/>
<circle cx="40" cy="37" r="2.2" fill="#B77748" stroke="none"/>
<path d="M8 38a24 18 0 0 1 48 0v4a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z" fill="none"/>
`,

  pizza: `
<path d="M32 8L54 50c-6 3-14 5-22 5s-16-2-22-5z" fill="#F3C56A"/>
<path d="M32 8L54 50c-6 3-14 5-22 5z" fill="#E8B45E" stroke="none" opacity=".5"/>
<path d="M12 44c6 3 13 4 20 4s14-1 20-4" stroke="#C98C42" stroke-width="2.2"/>
<circle cx="32" cy="24" r="3.4" fill="#F15B6C" stroke="none"/>
<circle cx="24" cy="36" r="3.2" fill="#F15B6C" stroke="none"/>
<circle cx="40" cy="36" r="3.2" fill="#F15B6C" stroke="none"/>
<path d="M32 8L54 50c-6 3-14 5-22 5s-16-2-22-5z" fill="none"/>
`,

  keripik: `
<path d="M17 20c8-4 22-4 30 0l-3 30a6 6 0 0 1-6 5H26a6 6 0 0 1-6-5z" fill="#F8E55B"/>
<path d="M17 20c8-4 22-4 30 0" fill="#FEF6AA"/>
<path d="M17 20c8-4 22-4 30 0l-3 30a6 6 0 0 1-6 5H26a6 6 0 0 1-6-5z" fill="none"/>
<path d="M26 34c3-4 9-4 12 0-3 4-9 4-12 0z" fill="#FEF6AA"/>
<path d="M28 46c3-4 9-4 12 0-3 4-9 4-12 0z" fill="#FEF6AA"/>
`,

  popcorn: `
<path d="M20 26h24l-2 27a5 5 0 0 1-5 5H27a5 5 0 0 1-5-5z" fill="#F15B6C"/>
<path d="M22 34h20M23 44h18" stroke="#FEFDEF" stroke-width="3"/>
<circle cx="24" cy="20" r="6" fill="#FEF6AA"/>
<circle cx="32" cy="16" r="7" fill="#FFF9DE"/>
<circle cx="40" cy="20" r="6" fill="#FEF6AA"/>
<path d="M20 26h24l-2 27a5 5 0 0 1-5 5H27a5 5 0 0 1-5-5z" fill="none"/>
`,

  /* ---------------- BUAH TAMBAHAN ---------------- */
  mangga: `
<path d="M31 14c9-5 19 1 21 10 2 10-6 20-17 22-9 2-17-3-19-11-2-8 4-16 15-21z" fill="#F6B93B"/>
<path d="M18 36c3 5 9 8 15 7" stroke="#E09A1E" stroke-width="2.2"/>
<path d="M34 14c1-4 4-7 8-8 0 4-2 7-6 9" fill="#60BD91"/>
<path d="M34 14c-1-4-4-7-8-8 0 4 2 7 6 9" fill="#7CCF9C" stroke="none"/>
`,

  pepaya: `
<path d="M14 40c0-14 9-24 22-24 10 0 16 6 16 14 0 12-12 22-24 22-8 0-14-5-14-12z" fill="#F6B93B"/>
<path d="M18 38c0-10 7-17 17-17 7 0 11 4 11 9 0 9-9 17-18 17-6 0-10-4-10-9z" fill="#F9D06A"/>
<circle cx="28" cy="36" r="2" fill="#4A3B22" stroke="none"/>
<circle cx="35" cy="33" r="2" fill="#4A3B22" stroke="none"/>
<circle cx="34" cy="41" r="2" fill="#4A3B22" stroke="none"/>
<circle cx="41" cy="38" r="2" fill="#4A3B22" stroke="none"/>
<circle cx="25" cy="43" r="2" fill="#4A3B22" stroke="none"/>
`,

  melon: `
<path d="M10 40a22 22 0 0 1 44 0z" fill="#A0D2A1"/>
<path d="M14 40a18 18 0 0 1 36 0z" fill="#C9E8A8"/>
<path d="M10 40a22 22 0 0 1 44 0" fill="none"/>
<path d="M20 30c3 4 4 7 4 10M32 26c2 5 2 9 2 14M44 30c-3 4-4 7-4 10" stroke="#7FBF82" stroke-width="1.8"/>
<path d="M10 40h44" stroke-width="2.6"/>
`,

  nanas: `
<path d="M32 18c9 0 15 7 15 17 0 11-6 19-15 19s-15-8-15-19c0-10 6-17 15-17z" fill="#F6B93B"/>
<path d="M24 24l16 20M40 24L24 44M20 32l24 4M20 40l24-4" stroke="#D99A1E" stroke-width="1.8"/>
<path d="M32 18c-1-5 1-9 5-12 1 4 1 8-1 12M32 18c1-5-1-9-5-12-1 4-1 8 1 12" fill="#60BD91"/>
<path d="M32 18c-2-4-2-8 0-12 2 4 2 8 0 12" fill="#7CCF9C" stroke="none"/>
`,

  salak: `
<path d="M32 12c11 0 18 8 18 19 0 12-8 21-18 21s-18-9-18-21c0-11 7-19 18-19z" fill="#B77748"/>
<path d="M20 26c4-3 8-4 12-4s8 1 12 4M18 36c5-3 9-4 14-4s9 1 14 4M22 46c3-2 6-3 10-3s7 1 10 3" stroke="#8E5A33" stroke-width="1.8"/>
<path d="M28 16c2-2 6-2 8 0" stroke="#D69A6C" stroke-width="2"/>
`,

  duku: `
<circle cx="24" cy="26" r="10" fill="#F3C56A"/>
<circle cx="42" cy="30" r="10" fill="#E8B45E"/>
<circle cx="32" cy="44" r="10" fill="#F3C56A"/>
<circle cx="22" cy="23" r="2.4" fill="#FFF2C4" stroke="none"/>
<circle cx="40" cy="27" r="2.4" fill="#FFF2C4" stroke="none"/>
<circle cx="30" cy="41" r="2.4" fill="#FFF2C4" stroke="none"/>
<path d="M32 12c-2-4-2-7 0-10 2 3 2 6 0 10" fill="#60BD91"/>
`,

  /* ---------------- MINUMAN ---------------- */
  gelas: `
<path d="M18 14h28l-3 36a6 6 0 0 1-6 5H27a6 6 0 0 1-6-5z" fill="#C7DFF1"/>
<path d="M21 26h22l-2 24a6 6 0 0 1-6 5h-6a6 6 0 0 1-6-5z" fill="#78A1D1" stroke="none"/>
<path d="M26 14L40 6" stroke="#F15B6C" stroke-width="3.4"/>
<path d="M18 14h28" stroke-width="2.6"/>
<path d="M23 30h18M24 38h16" stroke="#EAF4FC" stroke-width="2" opacity=".9"/>
`,

  jus: `
<path d="M18 16h28l-3 34a6 6 0 0 1-6 5H27a6 6 0 0 1-6-5z" fill="#F6B93B"/>
<path d="M21 28h22l-2 22a6 6 0 0 1-6 5h-6a6 6 0 0 1-6-5z" fill="#F3A21E" stroke="none"/>
<path d="M27 16L41 7" stroke="#60BD91" stroke-width="3.2"/>
<path d="M18 16h28" stroke-width="2.6"/>
<circle cx="28" cy="34" r="2.4" fill="#FFF2C4" stroke="none"/>
<circle cx="37" cy="42" r="2" fill="#FFF2C4" stroke="none"/>
`,

  soda: `
<path d="M22 12h20v6l3 4v26a5 5 0 0 1-5 5H24a5 5 0 0 1-5-5V22l3-4z" fill="#F15B6C"/>
<path d="M22 30h20v18a5 5 0 0 1-5 5H24a5 5 0 0 1-5-5z" fill="#E0485C" stroke="none" opacity=".5"/>
<rect x="22" y="9" width="20" height="6" rx="3" fill="#ADBED7"/>
<path d="M27 40c2-2 4-2 6 0M33 44c2-2 4-2 6 0" stroke="#FEFDEF" stroke-width="2"/>
<path d="M22 12h20v6l3 4v26a5 5 0 0 1-5 5H24a5 5 0 0 1-5-5V22l3-4z" fill="none"/>
`,

  boba: `
<path d="M17 16h30l-4 38a6 6 0 0 1-6 5H27a6 6 0 0 1-6-5z" fill="#E7D3B0"/>
<path d="M21 34h22l-2 20a6 6 0 0 1-6 5h-6a6 6 0 0 1-6-5z" fill="#C9A87A" stroke="none"/>
<circle cx="26" cy="46" r="2.4" fill="#4A3B2A" stroke="none"/>
<circle cx="33" cy="48" r="2.4" fill="#4A3B2A" stroke="none"/>
<circle cx="39" cy="45" r="2.4" fill="#4A3B2A" stroke="none"/>
<path d="M27 16L43 6" stroke="#F15B6C" stroke-width="3.2"/>
<path d="M17 16h30" stroke-width="2.6"/>
`,

  /* ---------------- WAKTU / SUASANA ---------------- */
  siang: `
<circle cx="32" cy="32" r="13" fill="#F8E55B"/>
<circle cx="32" cy="32" r="13" fill="none"/>
<path d="M32 8v5M32 51v5M8 32h5M51 32h5M15 15l3.5 3.5M45.5 45.5L49 49M49 15l-3.5 3.5M18.5 45.5L15 49" stroke-width="2.6"/>
<path d="M26 27c2-3 8-3 10 0" stroke="#FFF6AE" stroke-width="2.2"/>
`,

  malam: `
<path d="M39 9c-9 2-15 10-15 19 0 11 9 20 20 20 3 0 6-1 8-2-3 6-9 10-16 10C23 56 13 46 13 33S23 10 36 10c1 0 2 0 3-1z" fill="#8E9BD6"/>
<path d="M45 15l1.6 3.6L50 20l-3.4 1.4L45 25l-1.6-3.6L40 20l3.4-1.4z" fill="#F8E55B"/>
<path d="M52 30l1.2 2.6L56 34l-2.8 1.4L52 38l-1.2-2.6L48 34l2.8-1.4z" fill="#FEF6AA"/>
`,

  piring: `
<circle cx="32" cy="32" r="22" fill="#FEFDEF"/>
<circle cx="32" cy="32" r="15" fill="#F4EEDD"/>
<circle cx="32" cy="32" r="22" fill="none"/>
<path d="M20 22a16 16 0 0 1 8-4" stroke="#FFFFFF" stroke-width="2.6"/>
`,

  /* ---------------- ALAT / UI ---------------- */
  timbangan: `
<rect x="9" y="16" width="46" height="34" rx="11" fill="#C7DFF1"/>
<rect x="15" y="22" width="34" height="16" rx="6" fill="#FEFDEF"/>
<path d="M19 33a13 9 0 0 1 26 0" stroke="#9FB6C9" stroke-width="2"/>
<path d="M32 33l7-5" stroke-width="2.4"/>
<circle cx="32" cy="33" r="2" fill="#1F212B" stroke="none"/>
<path d="M20 45h24" stroke="#9FB6C9" stroke-width="2.4"/>
<rect x="9" y="16" width="46" height="34" rx="11" fill="none"/>
`,

  skincare: `
<path d="M27 8h10v8H27z" fill="#F37E98"/>
<path d="M24 16h16l2 6v26a5 5 0 0 1-5 5H27a5 5 0 0 1-5-5V22z" fill="#F9B6C6"/>
<path d="M22 32h20v16a5 5 0 0 1-5 5H27a5 5 0 0 1-5-5z" fill="#F37E98" stroke="none" opacity=".45"/>
<path d="M32 24c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9z" fill="#FEFDEF"/>
<path d="M24 16h16l2 6v26a5 5 0 0 1-5 5H27a5 5 0 0 1-5-5V22z" fill="none"/>
`,

  'sikat-gigi': `
<path d="M18 50L42 16" stroke="#78A1D1" stroke-width="5"/>
<path d="M18 50l-2 6" stroke="#78A1D1" stroke-width="5"/>
<path d="M38 12l10 7-6 9-10-7z" fill="#FEFDEF"/>
<path d="M36 12l2-3 12 8-2 3z" fill="#C7DFF1"/>
<path d="M40 14l6 4" stroke="#ADBED7" stroke-width="1.6"/>
`,

  'cuci-baju': `
<rect x="12" y="10" width="40" height="44" rx="7" fill="#C7DFF1"/>
<circle cx="32" cy="32" r="13" fill="#FEFDEF"/>
<circle cx="32" cy="32" r="9" fill="#78A1D1"/>
<path d="M26 32c2-3 4-4 6-4s4 1 6 4" stroke="#EAF4FC" stroke-width="2"/>
<circle cx="19" cy="18" r="2" fill="#78A1D1" stroke="none"/>
<rect x="26" y="15" width="16" height="5" rx="2.5" fill="#78A1D1"/>
<rect x="12" y="10" width="40" height="44" rx="7" fill="none"/>
`,

  bersih: `
<path d="M36 10l8 4-12 26-9-4z" fill="#E8B45E"/>
<path d="M23 34c-4 1-6 4-6 8l-2 12c4 0 7-1 9-3 3-3 4-7 3-11z" fill="#F3C56A"/>
<path d="M15 52c2-2 4-3 7-3M19 47c2-2 4-2 6-1" stroke="#C98C42" stroke-width="1.8"/>
<path d="M36 10l8 4" stroke-width="2.6"/>
`,

  masak: `
<path d="M12 30h32v8a13 13 0 0 1-13 13h-6a13 13 0 0 1-13-13z" fill="#6474A6"/>
<path d="M8 30h40" stroke-width="3"/>
<path d="M46 32h6a5 5 0 0 1 0 10h-6" fill="none"/>
<circle cx="28" cy="25" r="7" fill="#FEFDEF"/>
<circle cx="28" cy="25" r="3.4" fill="#F8E55B"/>
<path d="M18 25c-2-3-2-6 0-9M38 25c2-3 2-6 0-9" stroke="#ADBED7" stroke-width="2" opacity=".8"/>
`,

  kerja: `
<rect x="10" y="16" width="44" height="28" rx="4" fill="#6474A6"/>
<rect x="14" y="20" width="36" height="20" rx="2" fill="#C7DFF1"/>
<path d="M6 46h52l-4 6H10z" fill="#ADBED7"/>
<path d="M24 36h16" stroke="#ADBED7" stroke-width="2"/>
`,

  belajar: `
<path d="M10 16c6-3 14-3 22 2v32c-8-5-16-5-22-2z" fill="#FEFDEF"/>
<path d="M54 16c-6-3-14-3-22 2v32c8-5 16-5 22-2z" fill="#F4EEDD"/>
<path d="M32 18v32" stroke-width="2.6"/>
<path d="M16 24c4-1 8-1 11 1M16 32c4-1 8-1 11 1M37 25c3-2 7-2 11-1M37 33c3-2 7-2 11-1" stroke="#C7BFA6" stroke-width="2"/>
<path d="M10 16c6-3 14-3 22 2v32c-8-5-16-5-22-2zM54 16c-6-3-14-3-22 2v32c8-5 16-5 22-2z" fill="none"/>
`,

  sosial: `
<circle cx="24" cy="22" r="8" fill="#F3C56A"/>
<path d="M10 52c0-9 6-15 14-15s14 6 14 15z" fill="#78A1D1"/>
<circle cx="43" cy="25" r="7" fill="#F9B6C6"/>
<path d="M32 52c0-8 5-13 12-13s12 5 12 13z" fill="#60BD91"/>
<circle cx="24" cy="22" r="8" fill="none"/>
<circle cx="43" cy="25" r="7" fill="none"/>
`,

  rumah: `
<path d="M12 30L32 12l20 18" fill="none"/>
<path d="M16 28v24h32V28" fill="#FEFDEF"/>
<path d="M16 28v24h32V28" fill="none"/>
<path d="M27 52V38h10v14" fill="#C7DFF1"/>
<path d="M12 30L32 12l20 18" fill="none"/>
`,

  pin: `
<path d="M24 10h16l-2 9 6 7H20l6-7z" fill="#F37E98"/>
<path d="M32 26v22" stroke-width="2.6"/>
<path d="M32 48l-4 8 4-2 4 2z" fill="#F37E98"/>
<path d="M24 10h16l-2 9 6 7H20l6-7z" fill="none"/>
`,

  target: `
<circle cx="30" cy="34" r="20" fill="#FEFDEF"/>
<circle cx="30" cy="34" r="13" fill="#F37E98"/>
<circle cx="30" cy="34" r="6" fill="#FEFDEF"/>
<path d="M30 34l18-18M48 16v6M48 16h-6" stroke-width="2.6"/>
`,

  api: `
<path d="M32 7c3 8 7 10 10 15 4 6 6 10 6 15a16 16 0 0 1-32 0c0-6 3-10 7-15 2-3 4-6 5-10 1 4 3 6 4 7 2-4 1-8 0-12z" fill="#FCBA7F"/>
<path d="M32 24c2 4 8 7 8 14a8 8 0 0 1-16 0c0-4 3-6 5-9 1 2 2 3 3 4 1-3 0-6 0-9z" fill="#F8E55B"/>
<path d="M32 36c1 2 3 3 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5z" fill="#FEF6AA" stroke="none"/>
`,

  peringatan: `
<path d="M32 9l23 41a4 4 0 0 1-3.5 6H12.5A4 4 0 0 1 9 50z" fill="#F8E55B"/>
<path d="M32 24v14" stroke-width="3.4"/>
<circle cx="32" cy="46" r="2.4" fill="#1F212B" stroke="none"/>
`,

  centang: `
<circle cx="32" cy="32" r="22" fill="#60BD91"/>
<path d="M21 33l8 8 15-17" stroke="#FEFDEF" stroke-width="4"/>
`,

  turun: `
<circle cx="32" cy="32" r="22" fill="#C7DFF1"/>
<path d="M32 18v24M22 32l10 10 10-10" stroke="#1D6FB8" stroke-width="3.2"/>
`,

  naik: `
<circle cx="32" cy="32" r="22" fill="#F9D9A6"/>
<path d="M32 46V22M22 32l10-10 10 10" stroke="#C2740A" stroke-width="3.2"/>
`,

  ulang: `
<path d="M14 32a18 18 0 0 1 30-13l5 5" fill="none" stroke="#8E9BD6" stroke-width="3.2"/>
<path d="M49 13v11H38" fill="none" stroke="#8E9BD6" stroke-width="3.2"/>
<path d="M50 32a18 18 0 0 1-30 13l-5-5" fill="none" stroke="#8E9BD6" stroke-width="3.2"/>
<path d="M15 51V40h11" fill="none" stroke="#8E9BD6" stroke-width="3.2"/>
`,

  otot: `
<path d="M12 24c6-3 12-2 16 3l5 6 7-3c5-2 10 1 11 6 1 4-1 8-5 9l-13 4-9-3c-6-2-9-7-9-13z" fill="#F3C56A"/>
<path d="M27 32c4 1 7 4 8 8" stroke="#D99A1E" stroke-width="2.2"/>
<path d="M40 24c2-2 5-2 7 0" stroke="#D99A1E" stroke-width="2.2"/>
<path d="M22 43c-1 4 1 7 4 9" stroke="#D99A1E" stroke-width="2.2"/>
`,

  unduh: `
<path d="M32 12v24M22 27l10 10 10-10" stroke="#1D6FB8" stroke-width="3.2"/>
<path d="M14 40v8a5 5 0 0 0 5 5h26a5 5 0 0 0 5-5v-8" fill="none" stroke="#6474A6" stroke-width="3"/>
`,

  unggah: `
<path d="M32 38V14M22 24l10-10 10 10" stroke="#1D6FB8" stroke-width="3.2"/>
<path d="M14 40v8a5 5 0 0 0 5 5h26a5 5 0 0 0 5-5v-8" fill="none" stroke="#6474A6" stroke-width="3"/>
`,

  hapus: `
<path d="M18 20h28l-3 32a6 6 0 0 1-6 5H27a6 6 0 0 1-6-5z" fill="#C7DFF1"/>
<path d="M14 20h36M26 20v-5a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v5" fill="none"/>
<path d="M27 30v18M37 30v18" stroke="#9FB6C9" stroke-width="2.4"/>
`,

  ubah: `
<path d="M14 50l4-13 26-26a5 5 0 0 1 7 0l2 2a5 5 0 0 1 0 7L27 46z" fill="#F8E55B"/>
<path d="M40 15l9 9M18 37l9 9" stroke="#D99A1E" stroke-width="2.2"/>
<path d="M14 50l4-13 9 9z" fill="#FEF6AA"/>
`,

  lonceng: `
<path d="M32 10a5 5 0 0 1 5 5v2c8 2 11 8 11 17v6l5 6H11l5-6v-6c0-9 3-15 11-17v-2a5 5 0 0 1 5-5z" fill="#F8E55B"/>
<path d="M26 46a6 6 0 0 0 12 0" fill="none"/>
<path d="M27 19c2-1 3-1 5-1s3 0 5 1" stroke="#FFF6AE" stroke-width="2.2"/>
`,

  cari: `
<circle cx="28" cy="28" r="15" fill="#C7DFF1"/>
<path d="M39 39l12 12" stroke-width="4"/>
<path d="M22 24c1-3 3-5 6-6" stroke="#EAF4FC" stroke-width="2.4"/>
`,

  tambah: `
<circle cx="32" cy="32" r="22" fill="#60BD91"/>
<path d="M32 21v22M21 32h22" stroke="#FEFDEF" stroke-width="3.6"/>
`,

  checklist: `
<rect x="14" y="10" width="36" height="44" rx="6" fill="#FEFDEF"/>
<rect x="24" y="7" width="16" height="8" rx="4" fill="#ADBED7"/>
<path d="M22 26l3 3 5-6M22 38l3 3 5-6" stroke="#60BD91" stroke-width="2.6"/>
<path d="M34 27h10M34 39h10" stroke="#C7BFA6" stroke-width="2.4"/>
<rect x="14" y="10" width="36" height="44" rx="6" fill="none"/>
`,

  profil: `
<circle cx="32" cy="22" r="10" fill="#F3C56A"/>
<path d="M12 54c0-11 9-18 20-18s20 7 20 18z" fill="#78A1D1"/>
<circle cx="32" cy="22" r="10" fill="none"/>
<path d="M12 54c0-11 9-18 20-18s20 7 20 18" fill="none"/>
`,

  play: `
<circle cx="32" cy="32" r="22" fill="#60BD91"/>
<path d="M27 22l14 10-14 10z" fill="#FEFDEF"/>
`,

  stop: `
<circle cx="32" cy="32" r="22" fill="#F37E98"/>
<rect x="24" y="24" width="16" height="16" rx="3" fill="#FEFDEF"/>
`,

  /* ---------------- AKTIVITAS ---------------- */
  jalan: `
<circle cx="33" cy="14" r="5" fill="#F3C56A"/>
<path d="M32 21l-4 12 6 4 3 14M28 33l-8 6M34 37l9 3" fill="none" stroke="#6474A6" stroke-width="3.2"/>
<path d="M40 52h-6M24 52h-6" stroke="#6474A6" stroke-width="3.2"/>
`,

  lari: `
<circle cx="36" cy="14" r="5" fill="#F3C56A"/>
<path d="M34 21l-6 10 7 4 2 15M28 31l-9 3M35 35l10 4M31 29l8-4" fill="none" stroke="#F37E98" stroke-width="3.2"/>
<path d="M42 52h-7M25 52h-7" stroke="#F37E98" stroke-width="3.2"/>
`,

  sepeda: `
<circle cx="18" cy="44" r="9" fill="none" stroke="#6474A6" stroke-width="2.6"/>
<circle cx="46" cy="44" r="9" fill="none" stroke="#6474A6" stroke-width="2.6"/>
<path d="M18 44l9-14h10l9 14M27 30l-3-6h8M37 30l-2 14" fill="none" stroke="#78A1D1" stroke-width="2.6"/>
<circle cx="18" cy="44" r="2.6" fill="#6474A6" stroke="none"/>
<circle cx="46" cy="44" r="2.6" fill="#6474A6" stroke="none"/>
`,

  renang: `
<circle cx="40" cy="17" r="5" fill="#F3C56A"/>
<path d="M12 34c5-4 9-4 14 0s9 4 14 0 9-4 12-1" fill="none" stroke="#78A1D1" stroke-width="3"/>
<path d="M12 44c5-4 9-4 14 0s9 4 14 0 9-4 12-1" fill="none" stroke="#C7DFF1" stroke-width="3"/>
<path d="M22 28l12-6" stroke="#F3C56A" stroke-width="3.4"/>
`,

  yoga: `
<circle cx="32" cy="15" r="5" fill="#F3C56A"/>
<path d="M32 22v10M32 32l-10 6M32 32l10 6M32 32l-4 12M32 32l4 12" fill="none" stroke="#8E9BD6" stroke-width="3"/>
<path d="M18 52c4-3 9-3 14 0s10 3 14 0" fill="none" stroke="#60BD91" stroke-width="3"/>
`,

  senam: `
<circle cx="32" cy="14" r="5" fill="#F3C56A"/>
<path d="M32 21v12M32 33l-8 10M32 33l8 10M32 25l-10-5M32 25l10-5" fill="none" stroke="#F37E98" stroke-width="3"/>
`,

  tangga: `
<path d="M12 52h10V40h10V28h10V16h10" fill="none" stroke="#6474A6" stroke-width="3"/>
<path d="M12 52h10V40h10V28h10V16h10" fill="none" stroke="#C7DFF1" stroke-width="1.2"/>
<circle cx="46" cy="12" r="4" fill="#F3C56A"/>
`,

  kebun: `
<path d="M32 54V30" stroke="#B77748" stroke-width="3"/>
<path d="M32 34c-8 0-13-5-13-13 8 0 13 5 13 13z" fill="#60BD91"/>
<path d="M32 30c8 0 13-5 13-13-8 0-13 5-13 13z" fill="#A0D2A1"/>
<path d="M22 54h20" stroke="#B77748" stroke-width="3"/>
`,

  /* ---------------- TAMBAHAN: masakan khas ---------------- */
  'nasi-goreng': `
<ellipse cx="32" cy="38" rx="24" ry="12" fill="#FEFDEF"/>
<path d="M16 33c0-7 7-12 16-12s16 5 16 12c0 5-7 9-16 9s-16-4-16-9z" fill="#E8B45E"/>
<circle cx="38" cy="30" r="6" fill="#FEFDEF"/>
<circle cx="38" cy="30" r="3" fill="#F8E55B" stroke="none"/>
<path d="M20 27l3 3M25 25l2 2" stroke="#60BD91" stroke-width="2"/>
<path d="M16 33c0-7 7-12 16-12s16 5 16 12c0 5-7 9-16 9s-16-4-16-9z" fill="none"/>
`,

  rendang: `
<ellipse cx="32" cy="40" rx="25" ry="12" fill="#FEFDEF"/>
<path d="M14 33c0-7 8-12 18-12s18 5 18 12c0 5-8 9-18 9s-18-4-18-9z" fill="#A96C43"/>
<circle cx="24" cy="30" r="5.4" fill="#8E5A33"/>
<circle cx="36" cy="29" r="5.8" fill="#B77748"/>
<circle cx="32" cy="37" r="5" fill="#8E5A33"/>
<path d="M14 33c0-7 8-12 18-12s18 5 18 12c0 5-8 9-18 9s-18-4-18-9z" fill="none"/>
<path d="M44 20c2-2 4-3 7-3" stroke="#60BD91" stroke-width="2.2"/>
`,

  'nasi-padang': `
<ellipse cx="32" cy="40" rx="25" ry="12" fill="#FEFDEF"/>
<path d="M32 16c8 0 13 5 13 11 0 5-6 8-13 8s-13-3-13-8c0-6 5-11 13-11z" fill="#FBF7E8"/>
<circle cx="16" cy="34" r="6" fill="#A96C43"/>
<circle cx="48" cy="35" r="6" fill="#F15B6C"/>
<path d="M40 46c3-2 7-2 10 0" stroke="#60BD91" stroke-width="2.4"/>
<path d="M32 16c8 0 13 5 13 11 0 5-6 8-13 8s-13-3-13-8c0-6 5-11 13-11z" fill="none"/>
`,

  siomay: `
<ellipse cx="32" cy="41" rx="24" ry="11" fill="#FEFDEF"/>
<path d="M20 36c0-5 5-9 12-9s12 4 12 9c0 4-5 7-12 7s-12-3-12-7z" fill="#F3C56A"/>
<path d="M24 32c2-2 5-3 8-3s6 1 8 3" stroke="#DFA843" stroke-width="2"/>
<path d="M13 43c3-3 7-3 10-1M41 42c4-2 8-1 10 2" stroke="#B77748" stroke-width="2.6"/>
<path d="M20 36c0-5 5-9 12-9s12 4 12 9c0 4-5 7-12 7s-12-3-12-7z" fill="none"/>
`,

  pempek: `
<ellipse cx="32" cy="42" rx="24" ry="11" fill="#FEFDEF"/>
<ellipse cx="23" cy="34" rx="7" ry="5.4" transform="rotate(-14 23 34)" fill="#E8B45E"/>
<ellipse cx="39" cy="32" rx="7" ry="5.4" transform="rotate(12 39 32)" fill="#D99A1E"/>
<path d="M14 45c4-3 9-3 13 0" stroke="#8E5A33" stroke-width="3"/>
<path d="M27 36l2 2M35 36l2 2" stroke="#C98C42" stroke-width="1.6"/>
`,

  bakwan: `
<path d="M32 13c9-2 16 4 17 12 1 9-5 17-15 18-9 1-17-5-18-14-1-8 6-14 16-16z" fill="#E8B45E"/>
<path d="M23 24c2-2 5-2 7 0M34 19c2-1 4 0 5 2M30 37c3-1 6 0 8 2" stroke="#C98C42" stroke-width="1.8"/>
<path d="M25 30l4 3M38 29l-3 3" stroke="#60BD91" stroke-width="2"/>
`,

  ketupat: `
<path d="M32 9l17 17-17 29-17-29z" fill="#A0D2A1"/>
<path d="M32 9l7 7-7 32-7-32z" fill="#C9E8A8" stroke="none" opacity=".85"/>
<path d="M15 26h34M32 9v46" stroke="#7FBF82" stroke-width="1.8"/>
<path d="M24 17l16 17M40 17L24 34" stroke="#7FBF82" stroke-width="1.6"/>
<path d="M32 9l17 17-17 29-17-29z" fill="none"/>
`,

  kacang: `
<ellipse cx="22" cy="34" rx="7" ry="5" transform="rotate(-20 22 34)" fill="#C98A5E"/>
<ellipse cx="34" cy="29" rx="7" ry="5" transform="rotate(10 34 29)" fill="#B77748"/>
<ellipse cx="29" cy="43" rx="7" ry="5" transform="rotate(-8 29 43)" fill="#D69A6C"/>
<ellipse cx="43" cy="40" rx="6" ry="4.4" transform="rotate(16 43 40)" fill="#C98A5E"/>
<path d="M19 32c1-1 2-1 3 0M31 27c1-1 2-1 3 0M26 41c1-1 2-1 3 0" stroke="#E0AA7E" stroke-width="1.6"/>
`,

  kurma: `
<ellipse cx="23" cy="34" rx="8" ry="10" transform="rotate(-12 23 34)" fill="#8E5A33"/>
<ellipse cx="39" cy="32" rx="8" ry="10" transform="rotate(10 39 32)" fill="#A96C43"/>
<ellipse cx="31" cy="45" rx="7" ry="8" fill="#7A4A28"/>
<path d="M23 24c0-3 1-5 3-6M39 22c0-3 0-4-1-6" stroke="#B77748" stroke-width="2"/>
<path d="M19 32c1-2 3-3 5-3M36 30c1-2 3-2 4-2" stroke="#B77748" stroke-width="1.8"/>
`,

  madu: `
<path d="M22 22h20v21a7 7 0 0 1-7 7h-6a7 7 0 0 1-7-7z" fill="#F6B93B"/>
<path d="M22 33h20v10a7 7 0 0 1-7 7h-6a7 7 0 0 1-7-7z" fill="#E8A21E" stroke="none" opacity=".45"/>
<rect x="20" y="15" width="24" height="7" rx="3" fill="#B77748"/>
<path d="M32 33c2 3 4 5 4 7a4 4 0 0 1-8 0c0-2 2-4 4-7z" fill="#FEFDEF"/>
<path d="M22 22h20v21a7 7 0 0 1-7 7h-6a7 7 0 0 1-7-7z" fill="none"/>
`,

  /* ---------------- TAMBAHAN: orang & gerak ---------------- */
  'jalan-cepat': `
<circle cx="37" cy="14" r="5" fill="#F3C56A"/>
<path d="M36 21l-4 12 6 4 3 14M32 33l-8 6M38 37l9 3" fill="none" stroke="#6474A6" stroke-width="3.2"/>
<path d="M44 52h-6M26 52h-6" stroke="#6474A6" stroke-width="3.2"/>
<path d="M14 19h8M9 27h7" stroke="#ADBED7" stroke-width="2.2"/>
`,

  pria: `
<circle cx="32" cy="25" r="11" fill="#F3C56A"/>
<path d="M21 22c2-6 6-9 11-9s9 3 11 9c-3-2-6-3-11-3s-8 1-11 3z" fill="#6474A6"/>
<path d="M12 54c0-11 9-18 20-18s20 7 20 18z" fill="#78A1D1"/>
<circle cx="32" cy="25" r="11" fill="none"/>
<path d="M12 54c0-11 9-18 20-18s20 7 20 18" fill="none"/>
`,

  wanita: `
<path d="M19 22a13 13 0 0 1 26 0v18a4 4 0 0 1-4 4h-4V26H27v18h-4a4 4 0 0 1-4-4z" fill="#B77748"/>
<circle cx="32" cy="25" r="9.5" fill="#F3C56A"/>
<path d="M12 54c0-11 9-18 20-18s20 7 20 18z" fill="#F37E98"/>
<circle cx="32" cy="25" r="9.5" fill="none"/>
<path d="M12 54c0-11 9-18 20-18s20 7 20 18" fill="none"/>
`,

  /* ---------------- TAMBAHAN: bahan & buah ---------------- */
  singkong: `
<path d="M14 42c-3-6 0-13 7-18 8-6 18-8 24-4 5 4 5 11 0 17-6 7-17 12-23 11-4-1-6-3-8-6z" fill="#C9A87A"/>
<path d="M20 40c-1-4 1-8 5-11 5-4 11-6 15-4" stroke="#B08D5E" stroke-width="2.2"/>
<path d="M26 46c2-2 4-2 6-1M38 30c2-1 4 0 5 2" stroke="#9E7A4C" stroke-width="1.8"/>
<path d="M45 19c3-2 6-2 8 0-2 3-5 4-8 3z" fill="#60BD91"/>
`,

  oat: `
<path d="M9 32h46c0 12-10 20-23 20S9 44 9 32z" fill="#C7DFF1"/>
<ellipse cx="32" cy="32" rx="23" ry="7" fill="#F4EEDD"/>
<ellipse cx="32" cy="31" rx="14" ry="5.4" fill="#E8DCC0"/>
<path d="M23 30c1-2 3-2 4-1M31 28c1-2 3-2 4-1M37 31c1-2 3-2 4-1" stroke="#C7BFA6" stroke-width="1.8"/>
<path d="M40 20l6-6" stroke="#ADBED7" stroke-width="3"/>
`,

  yogurt: `
<path d="M18 22h28l-3 27a6 6 0 0 1-6 5H27a6 6 0 0 1-6-5z" fill="#FEFDEF"/>
<path d="M21 34h22l-2 15a6 6 0 0 1-6 5h-6a6 6 0 0 1-6-5z" fill="#F4EEDD" stroke="none"/>
<path d="M16 22h32l-2 5H18z" fill="#F37E98"/>
<path d="M26 40c2-2 4-2 6 0s4 2 6 0" stroke="#D9CFB4" stroke-width="2"/>
<circle cx="27" cy="29" r="2.2" fill="#F15B6C" stroke="none"/>
<circle cx="36" cy="30" r="1.8" fill="#F15B6C" stroke="none"/>
`,

  nugget: `
<path d="M15 24c2-6 9-10 18-10s16 4 17 10c1 7-6 12-17 12S13 31 15 24z" fill="#E8B45E"/>
<path d="M20 22c3-4 8-6 13-6s10 2 12 6" stroke="#C98C42" stroke-width="2"/>
<path d="M24 36c1 6 4 11 9 12M41 35c-1 6-3 11-7 13" stroke="#C98C42" stroke-width="2.4"/>
<path d="M28 45c2-1 5-1 7 0" stroke="#C98C42" stroke-width="2"/>
<circle cx="28" cy="21" r="1.6" fill="#F6D79A" stroke="none"/>
<circle cx="37" cy="24" r="1.6" fill="#F6D79A" stroke="none"/>
`,

  timun: `
<ellipse cx="32" cy="32" rx="13" ry="23" transform="rotate(-30 32 32)" fill="#A0D2A1"/>
<ellipse cx="32" cy="32" rx="9" ry="19" transform="rotate(-30 32 32)" fill="#C9E8A8" stroke="none"/>
<circle cx="28" cy="27" r="2" fill="#7FBF82" stroke="none"/>
<circle cx="34" cy="35" r="2" fill="#7FBF82" stroke="none"/>
<circle cx="30" cy="41" r="1.7" fill="#7FBF82" stroke="none"/>
<path d="M41 15c3-2 5-2 7 0" stroke="#60BD91" stroke-width="2.6"/>
`,

  labu: `
<circle cx="32" cy="35" r="19" fill="#F6B93B"/>
<path d="M32 16c-6 0-9 8-9 19s3 19 9 19" fill="none" stroke="#E09A1E" stroke-width="2"/>
<path d="M32 16c6 0 9 8 9 19s-3 19-9 19" fill="none" stroke="#E09A1E" stroke-width="2"/>
<path d="M32 16V9" stroke="#8E5A33" stroke-width="3.4"/>
<path d="M32 13c5-4 10-4 13-1-4 4-9 4-13 1z" fill="#60BD91"/>
`,

  apel: `
<path d="M32 18c-3-4-9-5-13-2-5 4-6 12-3 20 3 9 8 15 12 15 2 0 3-1 4-1s2 1 4 1c4 0 9-6 12-15 3-8 2-16-3-20-4-3-10-2-13 2z" fill="#F15B6C"/>
<path d="M32 18c0-4 1-7 3-9" stroke="#8E5A33" stroke-width="2.6"/>
<path d="M35 11c4-3 8-2 10 1-3 3-7 3-10 0z" fill="#60BD91"/>
<path d="M23 25c1-3 3-5 6-5" stroke="#F9A0A8" stroke-width="2.4"/>
`,

  blueberry: `
<circle cx="24" cy="30" r="10" fill="#6474A6"/>
<circle cx="41" cy="27" r="9" fill="#8E9BD6"/>
<circle cx="33" cy="43" r="10" fill="#6474A6"/>
<path d="M24 22l-3-3 3 1 3-1-3 3M41 20l-2.6-2.6 2.6.9 2.6-.9L41 20M33 35l-3-3 3 1 3-1-3 3" fill="#1F212B"/>
<circle cx="21" cy="27" r="2.4" fill="#ADBED7" stroke="none"/>
<circle cx="38" cy="24" r="2" fill="#C7DFF1" stroke="none"/>
<circle cx="30" cy="40" r="2.2" fill="#ADBED7" stroke="none"/>
`,

  gula: `
<rect x="14" y="20" width="36" height="30" rx="6" fill="#FEFDEF"/>
<path d="M14 32h36" stroke="#E1D6BC" stroke-width="2"/>
<path d="M22 20V13h20v7" fill="#F3C56A"/>
<path d="M26 26h6M34 26h4" stroke="#D9CFB4" stroke-width="2.4"/>
<path d="M22 40l4-3 4 3 4-3 4 3 4-3" stroke="#E1D6BC" stroke-width="2"/>
<rect x="14" y="20" width="36" height="30" rx="6" fill="none"/>
`,

  /* ---------------- CUACA ---------------- */
  cerah: `
<circle cx="32" cy="32" r="14" fill="#F8E55B"/>
<path d="M32 6v6M32 52v6M6 32h6M52 32h6M13 13l4.2 4.2M46.8 46.8L51 51M51 13l-4.2 4.2M17.2 46.8L13 51"/>
<path d="M25 27c2.4-3.4 9.6-3.4 12 0" stroke="#FFF6AE" stroke-width="2.2"/>
`,

  'cerah-berawan': `
<circle cx="25" cy="24" r="10" fill="#F8E55B"/>
<path d="M25 8v4M9 24h4M13.5 12.5l2.8 2.8M36.5 12.5l-2.8 2.8M8 40h4"/>
<path d="M24 46a9 9 0 0 1 1.2-17.9A12 12 0 0 1 48 31.5 7.5 7.5 0 0 1 46.5 46z" fill="#E8EFFC"/>
<path d="M27 43c2-2 4-2.4 6-1.2" stroke="#F7FAFF" stroke-width="2.2"/>
`,

  berawan: `
<path d="M18 44a9.5 9.5 0 0 1 1.4-18.9A12.5 12.5 0 0 1 43 28.4 8 8 0 0 1 41.5 44z" fill="#CFDBF3"/>
<path d="M25 21a12.5 12.5 0 0 1 17-1" stroke="#A9BCE4" stroke-width="2.4"/>
<path d="M22 36c2-2.6 5-3 8-1.4" stroke="#F2F6FF" stroke-width="2.2"/>
`,

  gerimis: `
<path d="M18 36a9.5 9.5 0 0 1 1.4-18.9A12.5 12.5 0 0 1 43 20.4 8 8 0 0 1 41.5 36z" fill="#D5DFF5"/>
<path d="M23 45l-2 6M33 45l-2 6M43 45l-2 6" stroke="#6C80C0" stroke-width="3.2"/>
`,

  hujan: `
<path d="M18 34a9.5 9.5 0 0 1 1.4-18.9A12.5 12.5 0 0 1 43 18.4 8 8 0 0 1 41.5 34z" fill="#C9D6F2"/>
<path d="M21 42l-3 9M32 42l-3 9M43 42l-3 9" stroke="#5F74B8" stroke-width="3.4"/>
`,

  'hujan-lebat': `
<path d="M18 32a9.5 9.5 0 0 1 1.4-18.9A12.5 12.5 0 0 1 43 16.4 8 8 0 0 1 41.5 32z" fill="#B9CAEC"/>
<path d="M19 39l-4 12M29 39l-4 12M39 39l-4 12M49 39l-4 12" stroke="#4E63AC" stroke-width="3.4"/>
`,

  petir: `
<path d="M18 32a9.5 9.5 0 0 1 1.4-18.9A12.5 12.5 0 0 1 43 16.4 8 8 0 0 1 41.5 32z" fill="#C9D6F2"/>
<path d="M33 34l-8 12h7l-2 9 10-13h-7z" fill="#F8E55B"/>
<path d="M21 42l-3 8M45 42l-3 8" stroke="#7F8FC4" stroke-width="3"/>
`,

  berkabut: `
<path d="M18 30a9.5 9.5 0 0 1 1.4-18.9A12.5 12.5 0 0 1 43 14.4 8 8 0 0 1 41.5 30z" fill="#DDE5F6"/>
<path d="M14 38h36M20 46h28M26 54h16" stroke="#9DAACC" stroke-width="3"/>
`,

  /* ---------------- IKON FITUR ---------------- */
  belanja: `
<path d="M11 22h42l-4 22a5 5 0 0 1-5 4H20a5 5 0 0 1-5-4z" fill="#F3C56A"/>
<path d="M11 22h42l-4 22a5 5 0 0 1-5 4H20a5 5 0 0 1-5-4z" fill="none"/>
<path d="M13 30h38M20 30c0-9 5-16 12-16s12 7 12 16" fill="none"/>
<path d="M24 34h20l-2 12a3 3 0 0 1-3 2H29a3 3 0 0 1-3-2z" fill="#F8E2AF" stroke="none" opacity=".7"/>
<ellipse cx="27" cy="51" rx="2.6" ry="2.8" fill="#1F212B" stroke="none"/>
<ellipse cx="41" cy="51" rx="2.6" ry="2.8" fill="#1F212B" stroke="none"/>
`,

  grafik: `
<rect x="10" y="30" width="9" height="20" rx="3" fill="#9AA8DC"/>
<rect x="24" y="18" width="9" height="32" rx="3" fill="#7FB874"/>
<rect x="38" y="10" width="9" height="40" rx="3" fill="#E8709A"/>
<path d="M10 30L24 18l14-8" fill="none"/>
<path d="M9 54h46" fill="none"/>
`,

};
for (const [name, inner] of Object.entries(ICONS)) {
  if (!inner.trim()) continue;
  mkdirSync(here, { recursive: true });
  writeFileSync(join(here, name + '.svg'), wrap(inner), 'utf8');
}
console.log('Wrote ' + Object.values(ICONS).filter(v => v.trim()).length + ' icons to ' + here);
