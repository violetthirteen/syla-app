# Deploy SYLA ke hosting gratis IndoWebsite + domain murah `.my.id`

Panduan ini ditulis untuk paket **Hosting Gratis StartUp Edition** dari
[IndoWebsite](https://www.indowebsite.co.id/hosting-gratis)
(PT Tujuh Ion Indonesia, `indowebsite.co.id`) dan domain **`.my.id`**.
Semua langkah di bawah bisa dikerjakan dari browser; tidak perlu SSH.

> Catatan: pembelian domain, pendaftaran akun hosting, dan pengisian
> kredensial harus dilakukan oleh pemilik akun (butuh data KTP, nomor HP,
> email, dan pembayaran). Berkas siap unggah dan panduannya sudah disiapkan
> di folder ini.

---

## 1. Ringkasan biaya & kecukupan

| Komponen | Harga | Catatan |
|---|---|---|
| Hosting Gratis StartUp Edition | **Rp 0 / selamanya** | 150 MB SSD, 1 database MySQL, 1 email, bandwidth unlimited, SSL gratis, server Indonesia, panel CWP, PHP + MySQL |
| Domain `.my.id` (IndoWebsite) | **Rp 11.000** tahun pertama (+ PPN ± Rp 1.210) | perpanjangan **Rp 24.000/tahun**; sudah termasuk DNS management, WHOIS privacy, auto-renewal |
| **Total tahun pertama** | **± Rp 12.000** | tahun berikutnya ± Rp 26.000–27.000 |

**Apakah 150 MB cukup? Cukup, dengan sisa sangat banyak.**

- Seluruh aplikasi + API (`index.html`, `css/`, `js/`, `fonts/`, `icons/`,
  `icons8/`, `img/`, `api/`) hanya **9,57 MB** (paket zip: **6,13 MB**),
  sekitar **6,4%** dari kuota 150 MB.
- Sisa ± 140 MB untuk database MySQL dan 1 akun email.
- Satu database MySQL cukup: SYLA hanya memakai satu database
  (`users`, `sessions`, `userdata`, `feedback`). Tabel dibuat otomatis
  oleh `api/lib.php` saat pertama kali API diakses.
- Folder `promo/` dan `promo-referensi/` (materi video, ± 100 MB) **tidak**
  ikut diunggah dan tidak ada di zip.

### Syarat hosting gratis IndoWebsite (dari halaman resmi)

- Warga Negara Indonesia (WNI) dan memakai **domain berbayar yang aktif**
  (`.my.id` termasuk; domain gratis seperti `.tk`/`.cf` tidak diterima).
- **Nameserver domain harus diarahkan ke IndoWebsite**.
- Data registrasi (nama, email, HP) harus valid.
- Tidak ada backup otomatis dan tidak ada support teknis aplikasi; akun
  aktif selama domain aktif dan nameserver benar.

### Jika ingin backup harian otomatis + support

Paket **Hosting Murah GO** di IndoWebsite: **Rp 12.500/bulan** (kontrak
3 tahun, 1 GB SSD, cPanel penuh, 1 MySQL, backup harian otomatis, support
24/7, garansi 30 hari). Ini opsional; untuk mulai, paket gratis sudah cukup.

---

## 2. Pilihan nama domain

Dicek dengan RDAP resmi PANDI (`https://rdap.pandi.id/rdap/domain/<nama>`)
pada 23 Desember 2026:

| Domain | Status |
|---|---|
| `syla.my.id` | sudah terdaftar |
| `monetra.my.id` | sudah terdaftar |
| `sylaapp.my.id` | tersedia |
| `sylaid.my.id` | tersedia |
| `get-syla.my.id` | tersedia |
| `sylahq.my.id` | tersedia |
| `mysyla.my.id` | tersedia |
| `sylapro.my.id` | tersedia |
| `sylaapps.my.id` | tersedia |
| `syladaily.my.id` | tersedia |
| `sylaassist.my.id` | tersedia |
| `sylamonetra.my.id` | tersedia |
| `monetrasyla.my.id` | tersedia |
| `syla.id` | tersedia, tapi Rp 230.000/tahun (bukan `.my.id`) |

Rekomendasi: **`sylaapp.my.id`** atau **`sylaid.my.id`** — pendek dan mudah
diingat. Ketersediaan bisa berubah kapan saja; cek ulang saat checkout.

---

## 3. Beli domain `.my.id`

1. Buka <https://www.indowebsite.co.id/domain>, cari nama pilihanmu.
2. Pilih ekstensi `.my.id`, periode 1 tahun.
3. Buat akun di Platform IndoWebsite, isi data pemilik sesuai KTP, lalu
   selesaikan pembayaran.
4. Domain aktif dalam 5–15 menit dan muncul di menu **Domain** dashboard
   `platform.indowebsite.co.id`.

---

## 4. Daftar hosting gratis

1. Buka <https://www.indowebsite.co.id/hosting-gratis> → **Daftar gratis
   sekarang**, lalu login ke Platform IndoWebsite.
2. Pilih paket **Hosting Gratis StartUp Edition (Rp 0)** dan masukkan
   domain `.my.id` yang baru dibeli.
3. Arahkan **nameserver domain ke nameserver IndoWebsite**. Nameserver yang
   harus dipakai tertera di halaman pendaftaran/email aktivasi. Untuk domain
   yang dibeli di IndoWebsite, atur di menu **Domain → Nameserver / Manage
   DNS**; bila perlu, minta bantuan support untuk mengarahkannya.
4. Tunggu propagasi DNS 5–30 menit (kadang sampai 1–2 jam) lalu buka
   dashboard hosting.
5. Catat dari panel CWP: alamat panel, username, password, serta kredensial
   database yang dibuat di langkah berikut.

---

## 5. Buat database

1. Di CWP buka **MySQL Databases** (atau menu serupa).
2. Buat database + user + password, lalu berikan **ALL PRIVILEGES** user
   tersebut ke database itu. Di CWP, buat database dan user secara terpisah
   (opsi "Create a new user" sekaligus kadang gagal), lalu klik ikon pensil
   pada user → centang **Check All** → **Save**. Tanpa hak `CREATE`/`ALTER`,
   API akan gagal membuat tabel (`CREATE command denied`).
3. Catat nama lengkap database dan user (biasanya berawalan username
   hosting, misalnya `sylafree_syla` dan `sylafree_db`). Host biasanya
   `localhost`.

Tabel tidak perlu dibuat manual — `api/lib.php` menjalankan migrasi otomatis
pada permintaan API pertama.

---

## 6. Isi `api/config.php`

Di laptop, edit `api/config.php` (sudah tersedia di folder proyek dan di
dalam zip):

```php
'db' => [
  'driver' => 'mysql',
  'host'   => 'localhost',
  'port'   => 3306,
  'name'   => 'ISI_NAMA_DATABASE',
  'user'   => 'ISI_USER_DATABASE',
  'pass'   => 'ISI_PASSWORD_DATABASE',
  'charset'=> 'utf8mb4',
],
'admin_user'      => 'email-admin-kamu',
'admin_pass'      => 'password-admin-yang-kuat',
'registration_open' => true,
'google_client_id'  => '',   // isi di langkah 8, atau biarkan dulu
```

- `admin_pass` dipakai untuk masuk ke panel admin lewat **Atur → Buka panel
  admin** (login memakai formulir **Masuk ke akun** yang sama).
- `registration_open` biarkan `true` agar pengguna umum bisa mendaftar.
- **Jangan** mengunggah `api/config.local.php` (file pengembangan lokal) —
  file itu memang tidak disertakan di zip.
- Simpan `api/config.php` sebagai **UTF-8 tanpa BOM**. BOM (3 byte di awal
  file, mis. dari `Set-Content -Encoding utf8` di Windows PowerShell 5.1)
  ikut tercetak sebelum JSON `config` dan bisa merusak header/response.

---

## 7. Unggah aplikasi

1. Ekstrak `deploy/syla-upload.zip` → akan muncul folder `syla/` berisi:
   `index.html`, `.htaccess`, `manifest.webmanifest`, `sw.js`, `api/`,
   `css/`, `fonts/`, `icons/`, `icons8/`, `img/`, `js/`.
2. Di CWP buka **File Manager**, masuk ke `public_html`, lalu unggah zip
   (atau unggah seluruh isi folder `syla/` lewat FTP).
3. Bila memakai zip: ekstrak di `public_html`, lalu pindahkan isi folder
   `syla/` ke `public_html` itu sendiri. Pastikan `index.html` dan `api/`
   berada **langsung** di `public_html` (bukan `public_html/syla/`).
4. Buka `https://domainmu.my.id/api/index.php?a=config`. Hasil yang benar:
   `{"ok":true,"app":"SYLA",...,"registration_open":true,...}`.
   - `{"ok":false,"error":"Database belum siap..."}` → periksa lagi
     `name`/`user`/`pass`/`host` di `api/config.php`.
   - Halaman error 500 pada `/api/` → hapus blok `Options -Indexes` di
     `api/.htaccess`, lalu muat ulang (sebagian server tidak mengizinkan
     directive itu).
   - API selalu menjawab `"Belum masuk. Silakan login."` padahal baru saja
     login → pastikan `api/.htaccess` memuat `CGIPassAuth On` dan blok
     `SetEnvIfNoCase ^Authorization$ ...` (sudah ada di zip) agar header
     `Authorization: Bearer` diteruskan ke PHP.
5. Buka `https://domainmu.my.id/`. Sertifikat SSL gratis dari IndoWebsite
   aktif otomatis; pastikan selalu memakai `https://`.

---

## 8. Aktifkan Google Sign-In (opsional)

Pendaftaran lewat email + password sudah langsung jalan tanpa langkah ini.
Tombol Google tetap tampil, tetapi sampai `google_client_id` diisi akan
memberi tahu bahwa pendaftaran Google belum diaktifkan.

1. Buka <https://console.cloud.google.com>, buat project bernama **SYLA**.
2. **Google Auth Platform → Get started / Branding**: isi nama aplikasi
   SYLA, email pendukung, email kontak developer. Di bagian **App domain**,
   isi *Application home page* `https://domainmu.my.id/`, tautan
   kebijakan privasi `https://domainmu.my.id/privasi.html`, tautan
   ketentuan `https://domainmu.my.id/ketentuan.html`, dan *Authorized
   domains* `domainmu.my.id` (halaman `privasi.html` dan `ketentuan.html`
   sudah tersedia di paket aplikasi). Lalu **Save**.
3. **Audience**: pilih *External*, lalu **Publish app → Confirm** sampai
   status menjadi *In production* (tombol Publish baru aktif setelah
   Branding lengkap). Scope `openid`, `email`, `profile` sudah diminta oleh
   GIS dan tidak butuh verifikasi tambahan.
4. **Clients → Create client → Web application**:
   **Authorized JavaScript origins**: `https://domainmu.my.id` (tanpa garis
   miring di akhir). Tambahkan `http://localhost:8765` bila ingin menguji di
   laptop.
5. Salin **Client ID** (berakhiran `.apps.googleusercontent.com`) ke
   `'google_client_id'` di `api/config.php`. Client Secret tidak diperlukan.
6. Muat ulang halaman **Buat akun baru** → tombol resmi Google muncul.
   Akun Google baru dibuat otomatis saat pertama kali masuk (email harus
   sudah terverifikasi oleh Google); email yang sudah terdaftar langsung
   masuk ke akun itu.

---

## 9. Pasang sebagai aplikasi di HP (PWA)

- **Android (Chrome)**: buka `https://domainmu.my.id` → menu ⋮ → **Instal
  aplikasi / Tambahkan ke layar utama**.
- **iPhone (Safari)**: buka → **Share** → **Add to Home Screen**.

`.htaccess` sudah mengatur MIME type (agar service worker bekerja), cache,
paksa HTTPS, kompresi, dan memblokir akses ke `README.md` serta `.htaccess`.

---

## 10. Daftar uji setelah deploy

- [ ] `/api/index.php?a=config` mengembalikan `ok: true`.
- [ ] Halaman gerbang: tombol **Buat akun baru** membuka formulir email +
      tombol Google; tidak ada teks Instagram.
- [ ] Daftar dengan email → berhasil masuk, muncul panduan singkat.
- [ ] Logout lalu login lagi dengan email tersebut → berhasil.
- [ ] Isi data di aplikasi, tekan tombol sinkron (jika tampil) → data masuk
      ke server; login dari browser lain → data muncul.
- [ ] Tab **Monetra**: tambah pengeluaran, buat anggaran & target tabungan.
- [ ] Mode pesawat → aplikasi tetap terbuka dan bisa mencatat (offline).
- [ ] Google Sign-In (bila diaktifkan) → tombol resmi muncul dan berhasil.

---

## 11. Backup & perawatan

- Hosting gratis **tidak punya backup otomatis**. Lakukan rutin:
  - Di aplikasi: menu ekspor/backup JSON (simpan di luar hosting).
  - Di CWP: backup database sesekali (export via phpMyAdmin), simpan di
    laptop/Google Drive.
- Jangan lupa **perpanjang domain** sebelum kedaluwarsa (aktifkan
  auto-renewal dan siapkan saldo/kartu). Domain nonaktif → hosting gratis
  ikut terhapus.
- Setiap kali memperbarui kode JS/CSS, naikkan angka `CACHE` di `sw.js`
  agar pengguna mendapat versi baru, lalu unggah ulang file yang berubah.
  Service worker kini memakai `cache: 'reload'` saat instal dan
  `cache: 'no-cache'` saat fetch, jadi file baru tidak tertahan cache HTTP.
- `js/places.js` (±237 KB) berisi data 38 provinsi, 514 kota/kabupaten, dan
  7.230 kecamatan untuk **Atur lokasi**. Unggah lewat **File Manager → Upload**
  (bukan editor kode) agar tidak terpotong; setelah itu naikkan `CACHE` di
  `sw.js` dan unggah ulang `sw.js`.
- Bila ingin pindah hosting: unduh file + database, lalu ulangi langkah 5–7
  di hosting baru dan arahkan nameserver domain.
