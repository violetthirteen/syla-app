<?php
/* ==========================================================================
   config.php — isi bagian ini setelah upload ke hosting (mis. IndoWebsite)
   Jangan pernah commit file ini ke tempat publik kalau isinya password asli.

   Untuk pengembangan di laptop, buat file api/config.local.php yang berisi
   array pengganti; nilainya otomatis menimpa isi di bawah tanpa mengubah
   file ini. File itu tidak ikut terpakai di hosting (tidak perlu diunggah).
   ========================================================================== */

$cfg = [

  /* ---------- Database (dari panel hosting: CWP / cPanel) ---------- */
  'db' => [
    'driver' => 'mysql',
    'host'   => 'localhost',
    'port'   => 3306,
    'name'   => 'nama_database',           // contoh: u1234567_sehat
    'user'   => 'user_database',             // contoh: u1234567_db
    'pass'   => 'ISI_PASSWORD_DATABASE',
    'charset'=> 'utf8mb4',
  ],

  /* ---------- Admin (kamu) ---------- */
  /* Isi salah satu. Lebih aman pakai hash:
     php -r "echo password_hash('passwordmu', PASSWORD_DEFAULT);"
     lalu tempel hasilnya ke admin_pass_hash, dan kosongkan admin_pass. */
  'admin_user'      => 'admin',
  'admin_pass'      => '',
  'admin_pass_hash' => 'ISI_HASH_PASSWORD_ADMIN',

  /* ---------- Pendaftaran akun ---------- */
  /* true = siapa saja boleh membuat akun baru (email + password atau Google).
     false = pendaftaran ditutup sementara (tombol daftar akan menampilkan
     pesan dari server). */
  'registration_open' => true,

  /* ---------- Daftar / masuk dengan Google ---------- */
  /* Isi dengan OAuth 2.0 Client ID (tipe Web application) dari Google Cloud
     Console. Tambahkan juga alamat halaman aplikasi (mis.
     https://domainmu.com/) ke "Authorized JavaScript origins".
     Kosongkan bila belum dipakai: tombol Google akan memberi tahu bahwa
     pendaftaran Google belum diaktifkan, sedangkan daftar via email tetap jalan. */
  'google_client_id' => '',

  /* ---------- Info developer ---------- */
  'instagram'   => '',
  'app_name'    => 'SYLA',

  /* ---------- Batas penyimpanan ---------- */
  /* Satu akun dibatasi 1,5 MB data terkompresi (state disimpan gzip di
     kolom userdata; hosting gratis IndoWebsite memberi 1 database MySQL). */
  'max_state_bytes' => 1572864,     // 1,5 MB setelah gzip
  'max_state_raw'   => 8388608,     // 8 MB JSON mentah sebelum gzip
  'max_feedback'    => 2000,        // karakter pesan kritik/saran

  /* ---------- Keamanan ---------- */
  'session_days'    => 60,
  'login_tries'     => 8,           // percobaan login per 15 menit per IP
  'login_window'    => 900,
];

/* Timpa dengan config.local.php bila ada (hanya untuk pengembangan). */
$localFile = __DIR__ . '/config.local.php';
if (is_file($localFile)) {
    $local = require $localFile;
    if (is_array($local)) {
        foreach ($local as $k => $v) {
            if (is_array($v) && isset($cfg[$k]) && is_array($cfg[$k])) {
                $cfg[$k] = array_merge($cfg[$k], $v);
            } else {
                $cfg[$k] = $v;
            }
        }
    }
}

return $cfg;
