# SYLA — Smart Your Life Assistant

Asisten pribadi **diet, kalori, puasa intermiten, jadwal harian, ibadah,
catatan uang Monetra, dan progres** — dibuat netral untuk siapa saja. Perhitungan siklus haid tetap
tersedia dan muncul otomatis bila jenis kelamin profil **Perempuan**.
Aplikasi tetap bisa dipakai **sepenuhnya offline di HP**, dan bila diunggah ke
hosting ber-PHP+MySQL, data bisa **disinkronkan ke akun** dan developer bisa
menerima **kritik & saran** lewat panel admin.

Dibuat sebagai **PWA** supaya bisa dipasang di iPhone lewat Safari
(Share → Add to Home Screen), jadi tidak perlu App Store atau Mac.

---

## PADECO 2026 — Cabang Vibe Coding

| Keterangan | Isi |
| --- | --- |
| **Nama Tim** | _(isi nama tim)_ |
| **Nama Anggota** | _(isi nama anggota 1)_ · _(isi nama anggota 2 bila ada)_ |
| **Link Deployment** | https://mysyla.my.id |
| **Link Repository** | https://github.com/violetthirteen/syla-app |
| **Video Demonstrasi** | _(isi tautan video demo 3–5 menit)_ |

Daftar isi: [Penjelasan Alur Program](#penjelasan-alur-program) ·
[Cara Menjalankan Aplikasi](#cara-menjalankan-aplikasi) ·
[Isi aplikasi](#isi-aplikasi) · [Struktur file](#struktur-file)

### Penjelasan Alur Program

SYLA adalah **PWA asisten pribadi** (HTML + CSS + JavaScript murni di sisi
klien, tanpa framework, ditambah backend PHP 8 + MySQL opsional di folder
`api/`). Alur utamanya:

1. **Splash → gerbang akun → onboarding.**
   `index.html` menampilkan splash animasi `#boot` (SYLA lalu *Smart Your Life
   Assistant*). Setelah itu `js/gate.js` menampilkan layar sambutan: **Buat akun
   baru** (email + password atau Google Sign-In), **Masuk**, atau **Masuk tanpa
   akun** (mode jelajah). Pengguna baru masuk ke onboarding lima langkah di
   `js/app.js`: data diri → tinggi/berat/target (BMI dihitung lebih dulu) →
   apakah Muslim → aktivitas harian → rencana diet. Setelah selesai, data
   disimpan dan pengguna masuk ke dasbor.
2. **Penyimpanan lokal & sinkron akun.**
   Semua data (profil, catatan makan, jadwal, ibadah, keuangan Monetra, dsb.)
   disimpan lewat `js/store.js` di `localStorage` dengan kunci berawalan
   `syla.`. Mode tamu memakai `sessionStorage` sehingga data hilang saat tab
   ditutup. Bila pengguna masuk akun, `js/cloud.js` mengirim/menarik state
   terkompresi ke endpoint PHP (`api/index.php` → MySQL) memakai token sesi;
   saat login di perangkat baru, data diunduh otomatis. Saat keluar akun semua
   data lokal dihapus sehingga tidak ada sisa akun sebelumnya, lalu aplikasi
   kembali ke splash dan layar masuk/daftar. Backup/impor JSON tersedia di tab
   **Atur → Data & cadangan**.
3. **Dasbor delapan tab** (`js/app.js` merender tiap tab ke `#view`):
   - **Hari Ini** — ringkasan kalori, air, protein, waktu sholat, cuaca
     (`js/weather.js`, Open-Meteo, cache offline), pengingat, dan maskot.
   - **Makan** — kalkulator piring: cari bahan dari database pangan
     (`js/foods.js`, `js/foods-more.js`), atur gram, simpan ke catatan harian
     (`js/engine.js` menghitung gizi, BMR/TDEE/kalori).
   - **Diet** — target berat & BMI, 8 varian diet (termasuk IF/puasa
     intermiten), timer puasa, target air minum, olahraga (MET), progres.
   - **Jadwal** — agenda, to-do, rutinitas, deteksi bentrok (`js/schedule.js`),
     ekspor `.ics` ke kalender HP.
   - **Siklus** — khusus profil Perempuan: kalender haid, fase, ovulasi, PMS,
     dan perkiraan haid berikutnya (`js/cycle.js`).
   - **Ibadah** — jadwal sholat hasil hisab lokal (`js/prayer.js`), arah kiblat
     dengan sensor kompas, Al-Qur'an offline (`js/quran.js`), kalender Hijriah
     & doa (`js/hijri.js`), amalan harian. Tab ini tersembunyi untuk profil
     non-Muslim tanpa menghapus datanya.
   - **Monetra** (`js/monetra.js`) — catatan uang: dompet/rekening (Tunai,
     Bank, E-Wallet) dengan saldo masing-masing, pemasukan, pengeluaran,
     transfer antar dompet, validasi saldo (transaksi yang melebihi saldo
     dompet sumber ditolak dengan peringatan), anggaran bulanan, target
     tabungan, tagihan rutin, grafik, dan ekspor CSV.
   - **Atur** — pengaturan berbentuk accordion: Rencana diet, Preferensi, Fitur
     ibadah, Target air minum, Ringkasan puasa, Akun, Data & cadangan, Tentang;
     ditambah section terpisah Ibadah, Tampilan, dan Masukan.
4. **Tampilan & maskot.** Tema dasar **Hybrid PADECO 2026** (krem, navy,
   periwinkle) berlaku untuk semua; profil **Perempuan** otomatis memakai palet
   blush pink + maskot kawaii PNG, sedangkan laki-laki/netral memakai emoticon
   hybrid SVG. Ekspresi maskot dipilih dari data nyata (`js/mascot.js`).
5. **Offline (PWA).** `sw.js` melakukan precache aset inti dan memakai strategi
   *network-first* dengan fallback cache, sehingga aplikasi tetap jalan tanpa
   internet. Tautan CSS/JS memakai query versi (`?v=19`) agar pembaruan
   langsung terbaca.

### Cara Menjalankan Aplikasi

**Paling mudah — versi online (sudah di-hosting):**

1. Buka **https://mysyla.my.id** di browser HP/laptop.
2. Buat akun atau pilih **Masuk tanpa akun**; ikuti onboarding.
3. Di iPhone: Safari → **Share → Add to Home Screen** untuk memasang sebagai
   aplikasi (fullscreen + bisa dibaca offline).

**Menjalankan secara lokal:**

```bash
# di folder proyek
python -m http.server 8080
# lalu buka http://localhost:8080 di browser
```

Bisa juga memakai server statis lain (mis. `npx serve .` atau Laragon/XAMPP).
Harus lewat `http://localhost` (bukan membuka `index.html` langsung dengan
`file://`) karena service worker membutuhkan origin HTTP.

**Menjalankan dengan backend akun & sinkron (opsional):**

1. Siapkan PHP 8 + MySQL (mis. Laragon/XAMPP atau hosting).
2. Salin `api/config.example.php` menjadi `api/config.php`, lalu isi
   `db.host`, `db.name`, `db.user`, `db.pass`, `admin_user`, dan `admin_pass`.
   Untuk pengembangan lokal boleh memakai `api/config.local.php` (tidak ikut
   di-commit).
3. Arahkan document root ke folder proyek dan pastikan folder `api/` dapat
   diakses; tabel database dibuat otomatis saat pertama kali dipanggil.
4. Cek `http://localhost:8080/api/index.php?a=config` — bila muncul
   `{"ok":true,...}` backend siap. Tanpa backend pun aplikasi tetap berjalan
   penuh secara offline/tamu.
5. Pendaftaran Google bersifat opsional: isi `google_client_id` di
   `api/config.php` dan tambahkan origin aplikasi di Google Cloud Console.

Panduan hosting lengkap (IndoWebsite/CWP, domain, Google Sign-In) ada di
[`deploy/DEPLOY.md`](deploy/DEPLOY.md).

> Catatan keamanan: `api/config.php` dan `api/config.local.php` berisi
> kredensial sehingga tidak di-commit (lihat `.gitignore`). Di server, berkas
> konfigurasi dilindungi oleh `api/.htaccess`.

---

## Cara pakai di iPhone (versi lama / manual)

1. Upload semua file ini ke hosting (mis. `public_html` di Indoweb).
2. Buka alamatnya di **Safari** iPhone (harus Safari, bukan Chrome).
3. Tekan tombol **Share** → **Tambahkan ke Layar Utama**.
4. Buka dari ikon di layar utama. Tampil fullscreen seperti aplikasi biasa.

> Kalau di laptop: cukup buka `index.html` lewat web server lokal
> (service worker butuh `http://`, bukan `file://`).

### Memasang server (akun, sinkron, panel admin)

> Panduan langkah demi langkah untuk hosting gratis IndoWebsite + domain
> `.my.id` (termasuk Google Sign-In dan perkiraan biaya) ada di
> [`deploy/DEPLOY.md`](deploy/DEPLOY.md), dengan paket unggahan siap pakai
> `deploy/syla-upload.zip`.

Aplikasi tetap jalan tanpa server. Bagian server hanya dipakai bila folder
`api/` ikut diunggah ke hosting **PHP 8 + MySQL** (mis. paket Indoweb 150 MB).

1. Buat database di cPanel, lalu isi `api/config.php`:
   `db.name`, `db.user`, `db.pass`, `admin_user`, `admin_pass`.
2. Unggah seluruh isi folder ini ke `public_html` (termasuk `api/`).
3. Buka `/api/index.php?a=config`. Bila muncul JSON `{"ok":true,...}`,
   tabel database dibuat otomatis saat permintaan pertama.
4. Masuk dengan akun admin lewat formulir **Masuk ke akun** seperti pengguna
   biasa (isi `admin_user` + `admin_pass`). Setelah masuk, panel admin ada di
   **Atur → Buka panel admin** — tidak lagi ditampilkan di layar sambutan.

Catatan pengaturan:

- `registration_open` — default `true`: tombol **Buat akun baru** di layar
  gerbang membuka formulir pendaftaran (email + password) dan tombol
  **Daftar dengan Google**. Setel `false` untuk menutup pendaftaran sementara
  (server menolak dengan pesan "Pendaftaran akun sedang ditutup sementara.").
- `google_client_id` — OAuth 2.0 Client ID (tipe *Web application*) dari
  Google Cloud Console agar **Daftar dengan Google** aktif. Tambahkan URL
  halaman aplikasi (mis. `https://domainmu.com/`) ke *Authorized JavaScript
  origins*. Bila dikosongkan, tombol Google tetap tampil tetapi memberi tahu
  bahwa pendaftaran Google belum diaktifkan; pendaftaran lewat email tetap
  jalan. Akun Google baru dibuat otomatis saat pertama kali daftar (email
  sudah terverifikasi Google), sedangkan email yang sudah terdaftar langsung
  masuk ke akun itu.
- `admin_pass` dibaca sebagai sumber kebenaran: bila kamu mengganti password di
  config, hash di database ikut diperbarui (tanpa ini admin lama terkunci).
  Bila `admin_pass` dibiarkan kosong, yang dipakai adalah `admin_pass_hash`.
  Password contoh `ganti-password-admin` **tidak** membuat akun admin, jadi
  isi salah satunya sebelum membuka panel. Untuk hosting, lebih aman memakai
  `admin_pass_hash` (hasil `password_hash()`), bukan password polos.
- `admin_user` boleh diisi **email akunmu sendiri** (mis.
  `renyrs13@gmail.com`). Akun itu otomatis dibuat/dipromosikan menjadi admin
  dan tetap berfungsi sebagai akun pengguna biasa: profil, sinkron, dan
  masukan. Nama awalnya diambil dari `admin_name` (opsional).
- **Panel admin tidak lagi tampil di layar sambutan publik.** Setelah masuk
  dengan akun admin, buka tab **Atur → Buka panel admin** untuk beralih.
  Tautan lama `admin_login` tetap ada di API sebagai cadangan, tetapi tidak
  ditampilkan ke pengunjung.
- Data akun disimpan **terkompresi gzip** dan dibatasi 1,5 MB per akun
  (`max_state_bytes`), jadi muat di kuota 150 MB.
- Aplikasi ini tanpa iklan dan tanpa fitur donasi. Saran untuk nama database
  di `api/config.php` memakai awalan `syla`; database lama tetap bisa dipakai
  dengan mengubah `db.name` bila perlu.

> `api/config.local.php` hanya untuk pengembangan di laptop dan **tidak perlu
> diunggah**. Nilainya menimpa `api/config.php` secara otomatis.

### Ikon, splash & widget di iOS

- **Ikon Home Screen** (`icons/icon-180.png`, 180×180) bergaya **tunas dalam
  pot** — maskot netral SYLA di atas gradien abu kebiruan. Satu identitas
  dengan ikon Android (`icon-192/512.png`), `icons/favicon.svg`, dan splash
  screen.
- **Splash screen** untuk 13 ukuran iPhone/iPad ada di `icons/apple-splash/`
  dan dirujuk lewat `<link rel="apple-touch-startup-image">` di `index.html`.
  Tanpa ini iOS menampilkan layar putih sekejap saat aplikasi dibuka.
- **Pintasan** dari manifest: tahan ikon di Home Screen → **Catat makan** atau
  **Jadwal sholat**, langsung membuka tab yang dituju (`?tab=makan`).
- Semua ukuran dibuat dari satu sumber: `python icons/_make-icon.py` menggambar
  `icons/icon-source.png`, lalu `python icons/_build-ios.py` menurunkan semua
  ukuran & splash (butuh Pillow). Ikon lama diarsipkan di `icons/_old/`.

> **Soal "widget" di Home Screen iOS.** Widget asli iOS hanya bisa dibuat lewat
> WidgetKit di aplikasi native Swift yang dibangun dengan Xcode (butuh macOS).
> PWA tidak punya jalur teknis ke sana — yang ada hanyalah ikon pintasan.
> Sebagai gantinya aplikasi menyediakan **kartu ringkas gaya widget di beranda**
> (lihat bagian Beranda) yang menampilkan angka yang sama.

---

## Isi aplikasi

Delapan tab (tujuh untuk profil laki-laki tanpa Siklus; tab **Ibadah** ikut
disembunyikan untuk profil non-Muslim): **Hari Ini**, **Makan**, **Diet**,
**Jadwal**, **Siklus**, **Ibadah**, **Monetra**, **Atur**.

Di tab **Atur**, section pengaturan disusun sebagai daftar baris yang bisa
dibuka-tutup seperti dropdown (accordion): Rencana diet, Preferensi, Fitur
ibadah, Target air minum, Ringkasan puasa, Akun, Data & cadangan, dan Tentang —
hanya satu section terbuka sekaligus sehingga halaman tidak terlalu panjang.
Di bawah kartu Pengaturan ada section terpisah: **Ibadah** (khusus Muslim,
berisi Jadwal sholat), **Tampilan** (Ekspresi maskot), dan **Masukan**
(Kritik & saran, Masukan saya) — masing-masing berupa baris yang langsung
membuka panelnya. Untuk non-Muslim section Ibadah tidak ditampilkan.
Di **Rencana diet**, tiap kartu menjelaskan cara
kerja, estimasi penurunan per minggu, porsi gizi, kecocokan, kelebihan, dan
hal yang perlu diperhatikan (termasuk penjelasan apa itu IF/puasa intermiten).
Mengetuk kartu hanya menandai pilihan (centang + badge "Dipilih"); rencana baru
berlaku setelah menekan **Simpan perubahan** (ada juga **Batalkan**), sehingga
salah ketuk tidak langsung mengubah target kalori.

### Tampilan netral & tampilan Perempuan

Palet dasar SYLA adalah **tema Hybrid** bergaya PADECO 2026: latar **krem
hangat** (`#f2efe9`), aksen **navy tua** (`#1b2a5e`), periwinkle (`#8296d6`)
untuk glow/logo, kartu putih bersudut besar dengan bayangan lembut, serta
tombol pil navy dan tab aktif berbentuk pil navy. Tema ini dipakai di layar
sambutan, profil laki-laki, dan saat jenis kelamin belum dipilih. Token warna
(`--brand`, `--bg`, `--line-card`, heatmap, bayangan, logo) ada di `:root`
pada `css/style.css`, dan polesan bentuknya (tombol pil, tab aktif navy,
sudut kartu) ada di blok `html:not([data-sex="female"])` di akhir
`css/style.css`. Tidak ada lagi pilihan tema Cewe/Cowo/Hybrid manual.

**Tidak ada mode gelap otomatis.** SYLA hanya punya satu desain (terang), jadi
halaman dikunci ke mode terang lewat `<meta name="color-scheme" content="only light">`
dan `color-scheme: only light` di `css/style.css` (juga `privasi.html` dan
`ketentuan.html`). Tujuannya agar browser HP yang memakai mode gelap tidak
mengubah warna/ikon secara otomatis (auto-dark/force-dark) yang membuat ikon
PNG tampak seperti bayangan. Bila nanti diinginkan mode gelap sungguhan, perlu
palet gelap lengkap dan aset ikon khusus — bukan hasil inversi otomatis.

Bila profil berjenis kelamin **Perempuan**, tampilan otomatis berganti ke
**nuansa blush pink** seperti versi lama: palet pink (`html[data-sex="female"]`
di akhir `css/style.css`), latar bermotif pita samar
(`img/coquette-soft.svg`), tepi bawah topbar bergelombang, bingkai maskot
polaroid miring dengan garis putus-putus, font judul `Baloo 2`, dan maskot
kawaii asli Sekar. Ikon, tata letak, dan nama **SYLA** tetap sama. Tampilan
berganti otomatis saat jenis kelamin diubah di profil atau dipilih saat
pendaftaran, dan kembali netral bila profil laki-laki.

**Maskot** punya dua gaya sesuai jenis kelamin profil (`Mascot.media(key, sex)`
di `js/mascot.js`):

- **Perempuan** memakai 20 gambar kawaii asli di `img/mascot/` (satu gambar per
  ekspresi: ceria, senang, ramah, tenang, kagum, marah, kesal, sedih, nangis,
  murung, kaget, bingung, ngantuk, pusing, cemberut, lelah, hangat, minum,
  tepuk tangan, ketawa) di dalam bingkai polaroid pink.
- **Laki-laki** (dan tampilan netral sebelum jenis kelamin dipilih) memakai
  **emoticon hybrid** berupa 20 wajah SVG sebaris di `js/mascot.js`
  (`Mascot.art(tone)` / `Mascot.media(key, sex)`), masing-masing berbeda sesuai
  keadaan (ceria, sedih, kesal, ngantuk, pusing, sayang, boba, tepuk, ketawa,
  dll.) — gaya ini tidak memakai berkas gambar.

Di kedua gaya, ekspresi dipilih dari data nyata (kalori, air, protein, jam
tidur, progres berat, siklus untuk profil perempuan). Pengguna tetap bisa
memilih ekspresi manual di **Atur → Maskot**, dan pilihan itu otomatis
memakai gambar yang sesuai dengan jenis kelamin profil.

### Beranda (Hari Ini)

- **Ringkasan kalori** hari ini: sisa kalori, kalori masuk/bakar, rencana diet,
  BMI, plus kartu makronutrien dan catatan makan terakhir.
- **Kartu ringkas gaya widget** di bawah ringkasan: empat sel padat — sisa kalori,
  air minum (+250 ml sekali ketuk), protein, dan waktu sholat berikutnya. Semua
  sel bisa diketuk untuk pindah ke tab terkait. Di layar ≤359 px kartunya
  menyusun diri 2×2 agar angkanya tidak terpotong.
- **Pengingat backup**: banner muncul bila sudah **>7 hari** tidak mengekspor data
  (atau **>3 hari** sejak profil dibuat bila belum pernah backup). Tombol
  **Backup** langsung mengekspor JSON; tanda × menunda pengingat **3 hari**.
- **Pengingat sholat**: kartu maskot yang menyebut sholat berikutnya dan sisa
  waktunya (bila pengingat diaktifkan di pengaturan sholat).
- **Cuaca hari ini**: suhu, kondisi, suhu tertinggi/terendah, kelembapan, angin,
  dan peluang hujan untuk kota yang sama dengan jadwal sholat. Ketuk kartu untuk
  detail; data terakhir tetap tampil saat offline.
- **Ringkasan siklus**: hanya untuk profil perempuan dan bila sudah ada catatan
  haid — menampilkan hari ke-N (atau jumlah hari terlambat), fase sekarang,
  perkiraan haid berikutnya, dan pita fase. Ketuk untuk membuka tab **Siklus**.
- **Maskot harian** dengan kalimat yang menyesuaikan angka nyata (kalori, air,
  protein, jam tidur, progres berat, siklus).

### Diet & kalori (Fase 1)

- **Profil & target**: BMR (Mifflin–St Jeor), TDEE, target kalori, target berat,
  BMI (potongan Asia-Pasifik), perkiraan tanggal target tercapai.
- **Kalkulator kalori**: 183 bahan pangan Indonesia per 100 g, beda mentah/matang.
  Alurnya: **pilih/cari makanan → piring penyajian terisi → atur gram** → kalori dan
  protein/karbo/lemak/serat dihitung otomatis dari nilai per 100 g.
  Bisa mencatat bahan mentah (masak sendiri) maupun makanan jadi / makan di luar.
- **Banyak makanan dalam satu piring**: ketuk beberapa makanan sekaligus (maks. 12)
  — mis. nasi + tempe + sayur — piring menumpuk tiap makanan dengan animasi jatuh,
  atur gram per item lewat tab di langkah porsi, lalu simpan semuanya sekaligus.
  Waktu makan dan slot (Sarapan/Makan Siang/Makan Malam/Camilan/Minuman) dipilih
  di footer sebelum menyimpan. Piring yang sama dipakai saat menambah bahan ke menu.
- **Makanan custom (resep sendiri)**: tombol **Buat makanan custom** di pemilih
  makanan (mis. seblak). Susun dari bahan yang sudah ada di database + bahan manual
  (nama & gizi per 100 g) dengan gram masing-masing; total gizi dan nilai per 100 g
  dihitung otomatis. Tersimpan di `state.customFoods` (ikut ekspor/impor JSON dan
  sinkron akun), tampil di chip **Custom**, bisa diubah/dihapus, dan bisa dipakai
  di menu tersimpan.
- **Peringatan kalori berlebih**: bila asupan melewati target, kartu "Masuk" di tab
  Makan menampilkan **Kalori berlebih N kkal** (bukan angka minus) dengan warna merah
  dan saran singkat.
- **Menu tersimpan**: kombinasi bahan yang sering dimakan (mis. nasi 150 g + telur
  50 g + tempe 50 g) disimpan sekali sebagai "Sarapan biasa". Setelah itu mencatat
  seluruh menu cukup **satu ketukan** dari tab Makan — semua bahannya masuk ke
  hari yang sedang dibuka. Menu bisa diubah, dihapus, dan diurutkan otomatis
  berdasarkan yang paling sering dipakai. Tersimpan di `state.menus`, jadi ikut
  terbawa saat ekspor/impor JSON.
- **Piring penyajian animatif**: setiap makanan digambar sebagai bentuk sederhana di
  atas piring (gundukan nasi, potongan lauk, sayuran, buah, gelas minuman), lengkap
  dengan animasi muncul dan porsi yang membesar mengikuti gram.
- **8 varian diet**: defisit seimbang, moderat, IF 16:8, IF 18:6, IF 14:10,
  rendah karbo, tinggi protein, puasa 5:2 — masing-masing dengan penjelasan,
  jendela makan, perkiraan defisit, sasaran cocok, kelebihan, dan catatan.
- **Deteksi pola puasa**: dari jam makan yang dicatat, aplikasi menyimpulkan pola
  terpanjang (mis. IF 16 jam) termasuk jam yang melewati tengah malam.
- **Olahraga**: 12 jenis aktivitas, kalori terbakar pakai rumus MET.
- **Diet**: satu menu untuk ringkasan berat/BMI/defisit, timer & jendela puasa,
  grafik berat, proyeksi tanggal target, laporan 7 & 30 hari, statistik puasa,
  deteksi pola makan, serta kartu **total kalori yang dihemat** (kumulatif).
- **Heatmap kebiasaan**: kalender kotak **12 minggu terakhir** (mulai Senin) untuk
  satu kebiasaan yang dipilih lewat chip — **air minum**, **protein**,
  **olahraga**, atau **ibadah**. Warna kotak menunjukkan seberapa dekat hari itu
  dengan target harian; hari ini diberi garis tepi. Rata-rata 7 hari tampil di
  kepala kartu.
- **Saran otomatis**: analisis kalori, protein, serat, air, dan tren berat.
- **Backup**: ekspor/impor JSON (menu tersimpan ikut di dalamnya).

### Jadwal, to-do & rutinitas (Fase 2)

- **Kalender bulanan** (mulai Senin) dengan penanda hari: ada agenda, ada makan
  tercatat, ada timbang berat, atau ada sesi puasa. Ketuk tanggal → agenda hari itu.
- **Agenda harian** dengan garis waktu: jam mulai, estimasi durasi, kategori,
  pengingat, dan kotak centang selesai. Ada strip "sekarang / berikutnya" di
  tab **Hari Ini**.
- **To-do tanpa jam**: kegiatan tanpa jam tetap muncul sebagai daftar centang,
  tidak ikut dicek bentrok dan tidak diekspor ke Kalender.
- **Deteksi bentrok**: kalau dua kegiatan beririsan, muncul peringatan
  "Bentrok dengan …" saat mengisi form, dan penanda di agenda.
- **Cek waktu senggang**: masukkan durasi (mis. 45 menit) → aplikasi mencari slot
  kosong di antara jam bangun dan jam tidur, lalu bisa langsung dijadikan tugas.
- **Rutinitas berulang**: mis. olahraga ringan, cuci baju, siapkan bekal.
  Rutinitas otomatis disalin jadi tugas pada hari yang dipilih (hanya hari ini
  dan hari ke depan; hari yang sudah lewat tidak diubah).
- **Ekspor ke Kalender iPhone (`.ics`)**: pilih hari ini / 7 hari / 30 hari,
  lalu impor ke aplikasi Kalender iPhone. Pengingat ikut terbawa sebagai alarm
  (mis. 10 menit sebelum mulai). Jam memakai waktu lokal HP saat diimpor.
- **Garis waktu harian**: blok warna per kategori di atas daftar agenda,
  direntangkan dari jam bangun sampai jam tidur (termasuk jendela yang melewati
  tengah malam). Garis merah menandai posisi "sekarang" bila tanggal yang
  dipilih adalah hari ini; ketuk baris untuk membuka agendanya.
- **Belum selesai (tugas terlambat)**: memindai 14 hari terakhir dan
  mengumpulkan tugas yang belum dicentang, lengkap dengan tanggal dan jamnya.
  Bisa dicentang langsung dari kartu atau dibuka untuk diganti tanggalnya.
- **Penyelesaian tugas**: empat angka (jumlah tugas, selesai, tingkat
  penyelesaian, selisih vs minggu lalu) plus grafik batang 7 hari terakhir.
  Batang hijau berarti semua tugas hari itu selesai.
- **Daftar belanja**: daftar bebas tanggal dengan lima kategori (bahan masak,
  perlengkapan, kesehatan, perawatan diri, lainnya), jumlah, dan catatan.
  Item dicentang begitu dibeli, lalu bisa dibersihkan sekaligus. Disimpan di
  `state.shopping`, jadi ikut ekspor/impor JSON dan sinkron akun.
- **Notifikasi agenda** (opsional, mati secara bawaan): agenda berjam yang
  belum selesai diingatkan sesuai pengingatnya (mis. 10 menit sebelum). Sama
  seperti notifikasi sholat, hanya muncul selama aplikasi terbuka dan butuh
  izin notifikasi; timer dijadwalkan ulang setiap render dan dibatalkan bila
  tugas ditandai selesai atau sakelar dimatikan.

### Puasa & air minum (Fase 3)

- **Timer puasa** (di menu **Diet**): pilih target (12–24 jam atau angka bebas), tombol mulai, lalu
  **hitung mundur langsung** (jam:menit:detik) sampai target tercapai. Tombol
  **Selesai puasa** menyimpan sesi; ada ring progres dan ETA selesai.
- **Riwayat & total durasi**: total jam, rata-rata, sesi terlama, 7 hari terakhir,
  dan streak. Sesi lampau bisa dicatat manual (termasuk lintas tengah malam),
  setiap sesi bisa dibuka detailnya atau dihapus.
- **Target air minum**: dasar dari berat badan (33 ml/kg, dibatasi 30–35 ml/kg),
  bisa dipilih patokan **AKG Kemenkes 2019** atau **EFSA**, atau manual.
  Target naik sesuai aktivitas harian dan menit olahraga yang tercatat.
- **Catatan sesi**: sesi yang diisi otomatis (mis. data lama tanpa tombol selesai)
  diberi keterangan di detail sesi, jadi angka total tetap bisa dipercaya.

### Onboarding lima langkah, mode non-Muslim, dan animasi loading

- **Langkah onboarding**: (1) nama, jenis kelamin, umur; (2) tinggi, berat,
  target; (3) pertanyaan **"Apakah kamu seorang Muslim?"**; (4) aktivitas &
  jam tidur; (5) rencana diet. Pilihan Muslim/non-Muslim disimpan di
  `profile.muslim` (profil lama tanpa field ini dianggap Muslim).
- **Mode non-Muslim**: bila memilih **Bukan Muslim**, seluruh fitur ibadah
  Islam dinonaktifkan dan dihilangkan dari UI/UX — tab **Ibadah** disembunyikan
  (tabbar menyesuaikan jadi 7 atau 6 kolom), kartu/widget sholat, pengingat
  adzan, notifikasi sholat, bacaan/kartu Pengaturan "Jadwal sholat", serta
  saran maskot bernuansa ibadah tidak dirender. Data ibadah yang sudah ada
  tidak dihapus; bila diaktifkan lagi, datanya tetap utuh. Status bisa diubah
  kapan saja di **Atur → Fitur ibadah**.
- **Loading BMI**: di langkah 2, begitu tinggi & berat valid, muncul indikator
  "Menyiapkan BMI…" ±0,85 detik lalu hasil BMI + kategori tampil dengan animasi.
  BMI selalu ditampilkan dulu sebelum pindah ke langkah 3: bila pengguna langsung
  menekan **Lanjut**, tombol berubah jadi "Menyiapkan BMI…", hasil BMI muncul
  sebentar, baru lanjut. Setelah tiap layar baru tampil ada jeda singkat (±0,4
  detik) yang mengabaikan tap ganda, jadi ketukan beruntun tidak bisa meloncati
  langkah 3 (Muslim/non-Muslim) atau langkah 4 (aktivitas).
- **Cache-busting aset**: `index.html` memuat CSS/JS dengan `?v=19`
  (`css/style.css?v=19`, `js/app.js?v=19`, dst.) supaya browser tidak memakai
  campuran HTML baru + JS/CSS lama dari cache HTTP (`max-age=3600`) setelah
  deploy. Naikkan angka versi ini bersamaan dengan `CACHE` di `sw.js` setiap
  deploy besar.
- **Loading antar langkah & dashboard**: setiap menekan **Lanjut** ada animasi
  singkat (mis. "Menyimpan profilmu…", "Menyesuaikan fitur…"); di langkah
  terakhir muncul overlay "Kami sedang menyiapkan dashboardmu" dengan tahapan
  "Mengolah data dirimu… → Menghitung kalori & makro… → Menyiapkan dashboard &
  informasi…", lalu layar hasil. Menekan **Mulai** menampilkan "Membuka
  dashboardmu…" sebelum masuk aplikasi. Warna spinner, bar progres, dan kartu
  mengikuti tema gender: navy/periwinkle untuk laki-laki/netral, blush pink
  untuk Perempuan.
- **Splash pembuka**: saat halaman pertama dibuka, teks **SYLA** muncul lebih
  dulu, lalu **Smart Your Life Assistant** menyusul kata demi kata dengan
  gradasi lembut pink → mauve → periwinkle → navy (paduan Hybrid + blush pink),
  garis progres tipis, dan teks "Menyiapkan asistenmu…". Splash tampil ±1,95
  detik sebelum aplikasi/gerbang/onboarding ditampilkan (lebih singkat bila
  pengguna memilih "kurangi gerakan"). Warna UI/UX di luar splash tidak berubah.
- **Ikon aplikasi & pintasan**: ikon utama (`icons/icon-source.png` 1024,
  `icon-192.png`, `icon-512.png`, `icon-180.png`, `favicon.svg`) memakai desain
  yang sama dengan splash: latar krem dengan glow blush pink & periwinkle,
  teks **SYLA** bergradasi dan tagline *Smart Your Life Assistant*. Ikon
  dihasilkan ulang lewat `python icons/_make-icon.py` lalu
  `python icons/_build-ios.py` (ikon + splash iOS). Ikon pintasan manifest
  (Catat makan, Jadwal sholat) memakai `icons/icon-192.png` yang sama dan isi
  ikon berada di zona aman tengah untuk maskable icon.

### Ibadah & Al-Qur'an (Fase 4)

- **Jadwal sholat sendiri**: dihitung dari posisi matahari (hisab) untuk 514
  kota/kabupaten di 38 provinsi (7.230 kecamatan) atau lokasi GPS, 6 metode
  (Kemenkes RI, Kemenag, Umm al-Qura, dll.), ihtiyati 2 menit, Ashar
  Syafi'i/Hanafi, plus arah kiblat dan jarak ke Ka'bah.
- **Kompas kiblat hidup**: kartu *Arah kiblat* memakai sensor orientasi HP
  (`deviceorientationabsolute` / `deviceorientation`). Cincin kompas (U/T/S/B)
  dan jarum kiblat berputar mengikuti arah hadap HP, ada penanda atas dan status
  "putar X° ke kanan/kiri" yang berubah hijau **Sudah menghadap kiblat** saat
  jarum sejajar. Di iOS tombol **Aktifkan kompas** meminta izin gerakan; tanpa
  sensor, angka derajat dan arah mata angin tetap ditampilkan.
- **Centang sholat mengikuti waktu**: baris sholat yang belum masuk waktunya
  dikunci (ikon jam, tidak bisa dicentang). Syuruq juga bisa ditandai setelah
  terbit. Sholat yang waktunya sedang berjalan bisa dicentang, dan centang yang
  sudah ada tetap bisa dibatalkan kapan saja. Catatan "terlewat" tidak menghitung
  sholat yang waktunya masih berjalan.
- **Atur lokasi**: pilih **provinsi → kota/kabupaten → kecamatan**, semuanya
  urut A–Z dan bisa dicari di tiap langkah. Kecamatan menentukan titik
  koordinat, zona waktu (WIB/WITA/WIT), jadwal sholat, dan cuaca. Sumber data:
  wilayah.id (nama 38 provinsi & 514 kota/kabupaten) dan
  `drizki/geografis` (koordinat desa, lisensi MIT) — diolah menjadi
  `js/places.js`.
- **Kalender Hijriah**: konversi aritmetik dengan koreksi ±2 hari, hari besar,
  puasa sunnah mingguan, doa & dzikir harian, panduan sholat sunnah.
- **Amalan harian**: centang sholat wajib/sunnah, amalan, dan hitungan tilawah.
- **Notifikasi pengingat sholat** (opsional, mati secara bawaan): di
  **Ibadah → pengaturan sholat** ada dua sakelar terpisah —
  *Pengingat di Hari Ini* (kartu maskot sebelum adzan) dan
  *Notifikasi di luar aplikasi* (pesan notifikasi sebelum sholat berikutnya).
  Status izinnya ditampilkan jujur: belum diminta, diblokir, atau diizinkan.
  Batasnya: tanpa server push, notifikasi **hanya bisa muncul saat aplikasi
  terbuka**; di iPhone notifikasi web baru aktif setelah PWA dipasang ke
  Home Screen. Modul: `js/notify.js`.
- **Baca Al-Qur'an langsung di HP** (menu **Ibadah → Al-Qur'an**):
  - **114 surat, 6.236 ayat** — teks Arab, latin, dan terjemahan Indonesia.
  - **Tersimpan di HP** (`js/quran.js` ikut cache service worker) → bisa dibaca
    sepenuhnya **tanpa internet**, juga saat offline.
  - **Font Arab khusus** Amiri Quran (lokal, `fonts/amiri-quran-arabic.woff2`).
  - **Daftar surat + pencarian** (nama, arti, nomor, atau nama Arab).
  - **Pembaca**: nomor ayat, teks Arab `kanan-ke-kiri`, latin, terjemahan;
    tombol **Latin** dan **Terjemahan** bisa dimatikan agar layar lebih lapang.
  - **Lanjut baca**: posisi terakhir per surat disimpan otomatis saat menggulir
    atau menutup pembaca, dan ditampilkan di kartu menu Ibadah.
  - **Penanda posisi** (bookmark per surat) dan **tanda selesai** per surat;
    progres **khatam** 0–114 surat tampil sebagai bilah dan persentase.
  - **Tilawah** bisa ditambah/dikurangi langsung dari pembaca dan langsung
    tersambung ke amalan hari ini (`ib.pages`).
  - Navigasi surat sebelumnya/berikutnya di akhir bacaan.

### Siklus, ovulasi & PMS (Fase 5)

Menu **Siklus** mencatat haid dan menampilkan fase siklus dari data itu. Semua
perhitungan ada di `js/cycle.js`, jadi tetap jalan tanpa internet. Tab ini
hanya tampil bila jenis kelamin profil **Perempuan**; profil laki-laki melihat
enam tab. Data siklus tidak dihapus saat tab disembunyikan, jadi catatan lama
tetap ada bila jenis kelamin diubah kembali. Data itu juga tidak dipakai maskot
Beranda untuk profil laki-laki.

- **Hari ini di siklus**: cincin hari ke-N, nama fase, dan badge keyakinan
  (**Perkiraan awal** → **Rendah** → **Sedang** → **Tinggi**) yang naik seiring
  jumlah siklus yang sudah terukur. Pita fase menunjukkan menstruasi,
  folikular, ovulasi, luteal, dan PMS, dengan penanda posisi hari ini.
- **Kalender fase**: kalender bulanan (mulai Senin) mewarnai tiap tanggal
  menurut fase. Tanggal yang sudah lewat memakai data nyata; tanggal ke depan
  ditandai sebagai **perkiraan**. Titik kecil menandai tanggal yang punya
  catatan gejala. Ketuk tanggal untuk membuka catatan hari itu, panah
  kiri/kanan untuk pindah bulan.
- **Catat haid**: isi hari pertama (wajib), hari terakhir (opsional bila masih
  berjalan), banyaknya (ringan/sedang/deras), dan catatan. Enam catatan
  terakhir tampil di **Riwayat haid** dan bisa diubah atau dihapus. Satu
  tanggal mulai hanya punya satu catatan; mencatat tanggal yang sama akan
  memperbarui catatan lama.
- **Catatan harian**: mood 1–5, energi 1–5, 12 gejala (kram, payudara nyeri,
  kembung, lelah, sakit kepala, mudah marah, mood turun, berenergi, lendir
  bening, jerawat, ngidam, nyeri punggung), dan catatan bebas. Setelah ≥3 hari
  tercatat, kartu **Pola pribadimu** menampilkan gejala yang paling sering
  muncul di tiap fase serta fase dengan mood terendah/tertinggi.
- **Perkiraan 3 siklus ke depan**: tanggal haid berikutnya, perkiraan ovulasi,
  jendela subur, dan awal PMS untuk tiap siklus. Bila haid sudah lewat dari
  perkiraan, muncul satu entri "seharusnya sudah mulai" pada hari ini — bukan
  diam-diam menggeser tanggal tanpa tanda.
- **Siklusmu dalam angka**: panjang siklus khas, rentang terpendek–terpanjang,
  rata-rata, median, simpangan, dan berapa siklus yang keluar dari rentang
  normal 21–35 hari. Bila belum ada satu siklus utuh yang terukur (butuh dua
  tanggal mulai), angka ini ditandai belum cukup data — bukan diisi tebakan
  yang terlihat pasti.
- **Kenapa ovulasi dihitung mundur**: penjelasan singkat plus kurva estrogen &
  progesteron **skematik** (bentuk kurva, bukan hasil tes) agar fase mudah
  dipahami.
- **Ringkasan di beranda**: kartu siklus di tab **Hari Ini** (hanya profil
  perempuan dan bila sudah ada catatan haid) menampilkan hari ke-N atau berapa
  hari terlambat, nama fase, perkiraan haid berikutnya, dan pita fase. Ketuk
  kartu untuk pindah ke tab **Siklus**; saat terlambat ada tombol **Catat**.
- **Pengingat & ekspor** (kartu di tab Siklus):
  - *Pengingat fase siklus* (opsional, mati secara bawaan): satu notifikasi
    pada pukul yang dipilih (bawaan 07:00), **1/2/3/5 hari** sebelum perkiraan
    haid berikutnya (bawaan 2 hari). Timer hanya dipasang pada hari yang tepat
    dan bila jamnya dalam 6 jam ke depan; notifikasi muncul selama aplikasi
    terbuka. Pengingat sholat, agenda, dan siklus punya kunci sendiri sehingga
    tidak saling menghapus.
  - *Kirim ke Kalender (`.ics`)*: perkiraan haid (acara beberapa hari),
    jendela subur, dan awal PMS untuk 1, 3, atau ±6 bulan ke depan — tanpa
    alarm.
  - *Unduh laporan (CSV)*: dua bagian — **periode haid** (tanggal mulai,
    tanggal selesai, lama hari, panjang siklus, banyaknya, catatan) dan
    **catatan harian** (tanggal, fase, mood, energi, gejala, catatan) — dengan
    BOM UTF-8 supaya rapi dibuka di Excel.
- **Kenali tiap fase**: penjelasan menstruasi, folikular, ovulasi, luteal, dan
  PMS — apa yang terjadi, yang sering terasa, tanda yang bisa diamati, dan
  yang bisa membantu.

Cara menghitungnya:

- Ovulasi = panjang siklus − **14 hari** (fase luteal rata-rata; rentang normal
  10–16 hari), bukan selalu "hari ke-14". Untuk siklus 35 hari, ovulasi jatuh
  di hari ke-21.
- Jendela subur = **5 hari sebelum** ovulasi sampai **1 hari sesudahnya**
  (sperma bertahan ±5 hari, sel telur ±24 jam).
- PMS = **5 hari terakhir** sebelum perkiraan haid.
- Panjang siklus normal **21–35 hari**; tanpa data dipakai **28 hari**. Bila
  sudah ≥3 siklus terukur, median dipakai supaya satu siklus panjang/pendek
  tidak langsung menggeser semua perkiraan.
- Haid yang belum ditutup dihitung berjalan sampai hari ini (maksimal 10
  hari). Bila catatan lama dibiarkan terbuka, dipakai lama haid rata-rata 5
  hari supaya fase folikular tidak tertelan.
- Data disimpan di `state.cycles`, `state.cycleLogs`, dan `state.shopping`,
  jadi ikut terbawa saat **Ekspor/Impor data** dan sinkron akun.

> Ini **bukan alat kontrasepsi** dan bukan diagnosis. Hanya sekitar 2 dari 3
> siklus normal yang benar-benar berovulasi, dan tanggal ovulasi bisa bergeser
> karena stres, sakit, kurang tidur, atau perjalanan. Untuk menghindari
> kehamilan, pakai metode kontrasepsi yang terbukti; untuk keluhan haid yang
> mengganggu, konsultasikan ke tenaga kesehatan.

### Cuaca hari ini

- **Ramalan cuaca di beranda** (tab **Hari Ini**), tepat di bawah pengingat sholat:
  suhu sekarang, kondisi, terasa seperti, suhu tertinggi/terendah, kelembapan,
  angin, dan peluang hujan — memakai lokasi yang sama dengan jadwal sholat
  (kecamatan pilihan atau GPS). Tombol **Atur lokasi** membuka pilihan
  provinsi → kota/kabupaten → kecamatan yang sama.
- **Saran singkat** menyesuaikan data nyata: payung bila peluang hujan ≥ 40%,
  minum lebih sering bila terik, jaket bila pagi dingin.
- **Sumber**: Open-Meteo (`api.open-meteo.com`), tanpa API key dan tanpa kirim
  data pribadi — hanya koordinat kota.
- **Cache 30 menit** di `localStorage`: saat offline, data terakhir tetap tampil
  dengan penanda jam pengambilan. Ketuk kartu untuk detail lengkap (matahari
  terbit/terbenam, perkiraan hujan mm, tombol perbarui & atur lokasi).

### Monetra — catatan uang pribadi

Tab **Monetra** (di antara Ibadah dan Atur) adalah buku kas pribadi yang
tersimpan lokal bersama data SYLA lain dan ikut masuk ke **Backup JSON**.
Tampilannya mengikuti tema aktif: netral untuk profil laki-laki, blush pink
untuk profil Perempuan. Khusus di tab Monetra, profil Perempuan tetap memakai
palet pink tetapi **motif pita di latar halaman dan kartu hero dihilangkan**
agar angka, grafik, dan daftar transaksi lebih fokus; tab lain tetap bermotif
pita. Subjudul tab ini berbunyi *Money net tracking*.

- **Ringkasan bulan**: total pengeluaran, pemasukan, selisih, jumlah transaksi,
  sisa anggaran, "boleh dipakai per hari", pengeluaran hari ini, dan hitungan
  hari tanpa pengeluaran. Bulan bisa digeser ke belakang lewat tombol panah.
- **Catat transaksi**: **pengeluaran**, **pemasukan**, atau **transfer** antar
  dompet, lengkap dengan kategori (10 kategori pengeluaran, 6 kategori
  pemasukan), dompet, tanggal (tidak bisa di masa depan), dan catatan. Tombol
  nominal cepat (+10 rb s.d. +100 rb), validasi nominal, serta edit/hapus.
- **Riwayat**: dikelompokkan per hari, bisa dicari (catatan, kategori, dompet,
  nominal), difilter (Semua/Pengeluaran/Pemasukan/Transfer), dan ditampilkan
  bertahap 20 per 20.
- **Dompet & rekening**: mulai dengan Tunai, Bank, dan E-Wallet; bisa ditambah,
  diubah, atau dihapus (minimal satu dompet). Saldo = saldo awal + seluruh
  transaksi; menghapus dompet memindahkan transaksi dan tagihannya ke dompet
  lain.
- **Anggaran bulanan**: batas total (opsional) dan batas per kategori. Bila
  total dikosongkan, total anggaran adalah jumlah batas kategori. Kartu anggaran
  menampilkan progres, peringatan "Lebih Rp…" saat melewati batas, dan sisa per
  kategori.
- **Target tabungan**: nama target, nominal, tenggat (opsional), catatan, dan
  saldo awal. Bisa menambah/menarik dana, melihat riwayat setoran (setiap
  setoran bisa dihapus), serta melihat sisa hari dan saran sisihan per bulan
  menuju tenggat. Tercatat sebagai perencanaan — tidak mengurangi saldo dompet
  secara otomatis.
- **Tagihan rutin**: tagihan bulanan (nama, nominal, kategori, tanggal jatuh
  tempo, dompet, catatan). Tombol **Bayar** mencatat pengeluaran sekaligus
  menandai lunas untuk bulan berjalan; **Batalkan** menghapus transaksi itu dan
  mengembalikan status. Tagihan yang lewat jatuh tempo diberi tanda
  **Terlambat**.
- **Grafik & insight**: batang pengeluaran 14 hari terakhir, tren pemasukan vs
  pengeluaran 6 bulan, dan rincian "ke mana uang pergi" per kategori.
- **Data**: **Ekspor CSV** bulan ini atau semua transaksi (BOM UTF-8, siap
  dibuka di Excel/Google Sheets), serta **Hapus semua data Monetra** (tidak
  menyentuh profil, jadwal, atau catatan makan).
- **Kartu ringkas di beranda**: keluar hari ini, pengeluaran bulan ini, sisa
  anggaran, tombol cepat **Catat pengeluaran** dan **Buka Monetra**.
- **Kompatibilitas**: berkas JSON lama tanpa bagian `finance` tetap bisa
  diimpor; data keuangan yang rusak/tidak lengkap dinormalisasi otomatis
  (dompet default dibuat ulang, nominal tidak valid dibuang).

---

## Struktur file

```
index.html              halaman utama
privasi.html            halaman Kebijakan Privasi (tautan di OAuth consent Google)
ketentuan.html          halaman Ketentuan Penggunaan (tautan di OAuth consent Google)
manifest.webmanifest    metadata PWA (nama, ikon, warna)
sw.js                   service worker (mode offline)
.htaccess               konfigurasi Apache (MIME, cache, HTTPS)
css/style.css           seluruh tampilan
js/foods.js             database pangan inti (per 100 g) & varian diet
js/foods-more.js        tambahan bahan pangan (digabung ke foods.js saat dimuat)
js/plate.js             bentuk makanan & animasi piring penyajian
js/engine.js            rumus gizi (BMR, TDEE, makro, puasa, air minum, proyeksi)
js/routines.js          daftar kategori, preset kegiatan, opsi pengingat
js/schedule.js          deteksi bentrok, cari slot senggang, ekspor .ics
js/cycle.js             hitungan siklus haid: fase, ovulasi, PMS, ramalan
js/store.js             penyimpanan lokal (profil, hari, tugas, rutinitas, sesi puasa, siklus, menu, makanan custom, daftar belanja, keuangan Monetra) + backup
js/prayer.js            hisab jadwal sholat, metode, arah qibla
js/hijri.js             kalender Hijriah, hari besar, doa & sholat sunnah
js/quran.js             teks Al-Qur'an 114 surat (Arab, latin, terjemahan) — offline
js/places.js            data wilayah Indonesia (38 provinsi, 514 kota/kabupaten, 7.230 kecamatan) + zona waktu & pencarian untuk Atur lokasi
js/weather.js           ramalan cuaca hari ini (Open-Meteo) + cache offline
js/notify.js            notifikasi lokal (sholat, agenda, pengingat siklus) lewat Notification API
js/mascot.js            mesin pemilih ekspresi + maskot (kawaii PNG untuk Perempuan, emoticon hybrid SVG untuk Laki-laki/netral)
js/icons.js             registri ikon: pilih PNG Plasticine atau SVG kustom
js/cloud.js             panggilan ke server akun (login, sinkron, masukan)
js/gate.js              layar sambutan: masuk, daftar, mode jelajah, admin
js/community.js         formulir kritik & saran + riwayat masukan
js/admin.js             panel admin: balas masukan & statistik ringkas
js/monetra.js           modul Monetra: transaksi, dompet, anggaran, target tabungan, tagihan, grafik, ekspor CSV
js/app.js               antarmuka & alur
api/config.example.php  contoh konfigurasi (salin menjadi api/config.php lalu isi kredensial)
api/config.php          pengaturan database, admin, batas penyimpanan (tidak di-commit)
api/index.php           endpoint JSON (akun, sinkron, masukan, admin)
api/lib.php             koneksi database, skema tabel, token, kompresi data
api/.htaccess           proteksi berkas konfigurasi dari akses langsung
fonts/                  font lokal (Nunito, Baloo 2, Amiri Quran)
img/                    motif pita samar untuk tampilan Perempuan (coquette*.svg)
icons/                  ikon aplikasi (180/192/512) + favicon + icon-source.png
icons/apple-splash/     splash screen iOS (13 ukuran), dibuat oleh _build-ios.py
icons/_make-icon.py     penggambar ikon splash SYLA (menghasilkan icon-source.png)
icons/_build-ios.py     penurun ukuran ikon & splash iOS (butuh Pillow)
icons/_old/             arsip ikon lama dari versi sebelumnya
icons8/plasticine/      ikon Plasticine (Icons8) yang dipakai
icons/custom/           ikon kustom bergaya Plasticine (SVG) + pembuatnya (_build.mjs)
```

---

## Sistem ikon

Dua sumber, satu pemanggilan (`js/icons.js`):

- **Plasticine (Icons8)** — `icons8/plasticine/*.png`, dipakai untuk bahan makanan,
  aktivitas, dan alat yang memang sudah punya ikon yang pas.
- **Kustom (SVG)** — `icons/custom/*.svg`, dibuat sendiri untuk semua fungsi yang
  belum tercakup: masakan Indonesia, peralatan, kategori rutinitas, aksi tombol.

Semua ikon kustom dibuat oleh satu pembuat: `icons/custom/_build.mjs`
(kanvas 64×64, garis luar `#1F212B` tebal 2.6, sudut membulat, isian pastel
tanah liat, highlight lembut). Jalankan ulang dengan:

```bash
node icons/custom/_build.mjs
```

Pemakaian di kode:

```js
Ic('tempe', 22)        // <img> ikon penuh (Plasticine atau SVG kustom)
Glyph('chevron', 18)   // SVG garis, warna ikut teks (panah, centang, plus, tutup)
```

---

## Cara ekspor pengingat ke Kalender iPhone

1. Buka tab **Jadwal** → tombol **Ke Kalender** (atau **Atur → Ekspor kalender**).
2. Pilih rentang: **Hari ini**, **7 hari**, atau **30 hari**.
3. Di iPhone muncul menu Share → pilih **Kalender** (atau simpan file lalu buka).
4. Kegiatan beserta alarm pengingatnya masuk ke kalender HP.

Kegiatan yang dibuat tanpa jam tidak diekspor, karena bukan acara berjadwal.

---

## Catatan penting

- **Data tersimpan di perangkat** (`localStorage`, kunci `syla.v1`). iOS bisa
  menghapus data situs yang lama tidak dibuka, jadi lakukan **Ekspor data**
  secara berkala (menu **Atur → Ekspor data**). Aplikasi akan mengingatkan lewat
  banner di beranda bila sudah lama tidak backup.
- **Pindah dari versi lama**: karena kunci penyimpanan baru terpisah, data
  lokal versi sebelumnya tidak otomatis terbaca. Ekspor dulu JSON dari versi
  lama, lalu impor lewat **Atur → Impor data** di SYLA. Berkas JSON lama tetap
  bisa dibaca; setelan tema lama diabaikan dan rutinitas contoh baru memakai
  kegiatan netral. Kunci lain yang dipakai: `syla.token`, `syla.user`,
  `syla.syncedAt` (akun) dan `syla.weather.v1` (cache cuaca).
- **Mode jelajah (tamu)** memakai alur pengisian data yang **sama persis**
  dengan pengguna akun (4 langkah: data diri → tinggi, berat, **target berat**
  → aktivitas & tidur → rencana diet). Bedanya hanya penyimpanan: data tamu ada
  di `sessionStorage` sehingga hilang saat tab ditutup dan tidak ikut tersimpan
  permanen saat masuk akun. Bila tab masih punya sesi jelajah, tombol
  "Lihat dulu tanpa akun" melanjutkan sesi itu. Data tamu bisa dipindahkan ke
  akun saat masuk — aplikasi menawarkan pilihan sebelum menimpa data perangkat.
  Data Monetra (transaksi, dompet, anggaran, target tabungan, tagihan) ikut
  tersimpan dan berpindah bersama data lain saat impor/ekspor JSON dan sinkron akun.
- **Akun & sinkron** hanya aktif bila `api/` terpasang di hosting PHP+MySQL.
  Tanpa server, aplikasi tetap penuh fungsi secara offline dan tombol akun
  menampilkan pesan "tidak bisa menghubungi server".
- **Notifikasi sholat** hanya berfungsi saat aplikasi terbuka dan izinnya sudah
  diberikan. Di iPhone, izin baru bisa diminta setelah PWA dipasang ke
  Home Screen. Tidak ada server push, jadi tidak ada adzan otomatis saat
  aplikasi tertutup.
- Aplikasi ini **alat bantu, bukan pengganti nasihat medis**. Konsultasikan ke
  tenaga kesehatan bila punya kondisi khusus (diabetes, gangguan makan,
  hamil/menyusui, atau sedang mengonsumsi obat).
- **Prediksi siklus adalah perkiraan**, bukan alat kontrasepsi dan bukan
  diagnosis. Hanya ±2 dari 3 siklus normal yang benar-benar berovulasi; stres,
  sakit, kurang tidur, dan perjalanan bisa menggeser ovulasi. Untuk mencegah
  kehamilan, gunakan metode kontrasepsi yang terbukti.
- Angka kalori makanan adalah **estimasi** dari tabel komposisi pangan.
  Porsi aktual bisa berbeda tergantung cara masak dan merek.
- **Teks Al-Qur'an** di aplikasi ini memakai teks Arab & terjemahan Kemenag
  (lewat equran.id). Untuk ibadah, tetap jadikan **mushaf cetak/ustadz** sebagai
  rujukan utama; aplikasi ini alat bantu membaca, bukan mushaf resmi.
- **Ramalan cuaca** memakai [Open-Meteo](https://open-meteo.com) (model
  ECMWF/ICON/GFS). Hanya koordinat kota yang dikirim — tanpa akun, tanpa API key,
  tanpa data pribadi. Data bisa berbeda dari BMKG; untuk peringatan dini cuaca
  ekstrem, ikuti BMKG.

---

## Sumber rumus

- **BMR**: Mifflin, M. D., St Jeor, S. T., et al. (1990). *A new predictive
  equation for resting energy expenditure in healthy individuals.*
  Am J Clin Nutr.
- **Kalori terbakar**: MET × berat (kg) × durasi (jam), mengacu pada
  *Compendium of Physical Activities*.
- **Kategori BMI**: potongan Asia-Pasifik (WHO/IASO/IOTF) — lebih relevan
  untuk populasi Indonesia dibanding potongan WHO standar.
- **Nilai gizi pangan**: pola Tabel Komposisi Pangan Indonesia (Kemenkes)
  dan USDA FoodData Central untuk item yang tidak tercakup TKPI.
- **Kebutuhan air — AKG Kemenkes 2019**: total cairan dewasa ±2,3 L (perempuan)
  dan ±2,8 L (laki-laki) per hari; sekitar 70–80% berasal dari minuman,
  sisanya dari makanan. Aplikasi memakai ±75% dari total sebagai target minum.
- **Kebutuhan air — EFSA (2010)**: air minum 2,0 L/hari (perempuan) dan
  2,5 L/hari (laki-laki); total cairan 2,7 L / 3,7 L. *Scientific Opinion on
  Dietary Reference Values for water*, EFSA Journal.
- **Kebutuhan air — IOM (2005)**: total cairan 2,7 L (perempuan) / 3,7 L
  (laki-laki), termasuk air dari makanan.
- **Kebutuhan air — formula praktis**: 30–35 ml per kg berat badan per hari.
- **Tambahan air saat olahraga**: ±500–600 ml per jam latihan (ACSM),
  dipakai ±550 ml/jam di aplikasi.
- **1 kg lemak ≈ 7700 kkal** dipakai untuk proyeksi (estimasi kasar;
  perubahan nyata dipengaruhi air, otot, dan glikogen).
- **Teks Al-Qur'an & terjemahan**: API equran.id — teks Arab mengikuti
  mushaf standar Kemenag RI, terjemahan Kemenag. Dibundel lokal sebagai
  `js/quran.js` agar tetap terbaca offline.
- **Siklus haid**: panjang siklus normal 21–35 hari, fase luteal 10–16 hari
  (rata-rata 14 hari), dan ovulasi yang dihitung mundur dari perkiraan haid
  berikutnya mengacu pada Reed BF, Carr BR & Feingold KR (2018), *The Normal
  Menstrual Cycle and the Control of Ovulation*, Endotext (PMID 25905282);
  Prior JC (2020), *The menstrual cycle: its biology in the context of silent
  ovulatory disturbances*; serta Tortora G (2017), *Principles of Anatomy &
  Physiology* (hlm. 942–946). Jendela subur memakai masa hidup sperma ±5 hari
  dan sel telur ±24 jam.
