<?php
/* ==========================================================================
   lib.php — koneksi database, skema otomatis, dan fungsi bantu
   ========================================================================== */

declare(strict_types=1);

function cfg(string $key, $default = null)
{
    static $c = null;
    if ($c === null) {
        $c = require __DIR__ . '/config.php';
    }
    return array_key_exists($key, $c) ? $c[$key] : $default;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;

    $d = cfg('db');
    $dsn = sprintf(
        '%s:host=%s;port=%d;dbname=%s;charset=%s',
        $d['driver'], $d['host'], (int)$d['port'], $d['name'], $d['charset']
    );

    $pdo = new PDO($dsn, $d['user'], $d['pass'], [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);

    migrate($pdo);
    return $pdo;
}

function migrate(PDO $pdo): void
{
    static $done = false;
    if ($done) return;

    $pdo->exec("CREATE TABLE IF NOT EXISTS users (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        login VARCHAR(64) NOT NULL,
        pass_hash VARCHAR(255) NOT NULL,
        name VARCHAR(80) NULL,
        email VARCHAR(160) NULL,
        role ENUM('user','admin') NOT NULL DEFAULT 'user',
        created_at DATETIME NOT NULL,
        last_login DATETIME NULL,
        last_seen DATETIME NULL,
        UNIQUE KEY uq_login (login)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    /* Email (login) bisa sampai 160 karakter; perlebar kolom lama yang 64. */
    $col = $pdo->query("SHOW COLUMNS FROM users LIKE 'login'")->fetch();
    if ($col && isset($col['Type']) && stripos((string)$col['Type'], 'varchar(160)') === false) {
        try { $pdo->exec("ALTER TABLE users MODIFY login VARCHAR(160) NOT NULL"); } catch (Throwable $e) {}
    }

    /* Waktu aktif terakhir untuk status online di panel admin. */
    $seenCol = $pdo->query("SHOW COLUMNS FROM users LIKE 'last_seen'")->fetch();
    if (!$seenCol) {
        try { $pdo->exec("ALTER TABLE users ADD COLUMN last_seen DATETIME NULL AFTER last_login"); } catch (Throwable $e) {}
    }

    $pdo->exec("CREATE TABLE IF NOT EXISTS sessions (
        token CHAR(64) PRIMARY KEY,
        user_id INT UNSIGNED NOT NULL,
        created_at DATETIME NOT NULL,
        expires_at DATETIME NOT NULL,
        ip VARCHAR(45) NULL,
        ua VARCHAR(200) NULL,
        KEY idx_user (user_id),
        KEY idx_exp (expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    $pdo->exec("CREATE TABLE IF NOT EXISTS userdata (
        user_id INT UNSIGNED PRIMARY KEY,
        payload LONGTEXT NOT NULL,
        updated_at BIGINT NOT NULL,
        bytes INT UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    $pdo->exec("CREATE TABLE IF NOT EXISTS feedback (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id INT UNSIGNED NULL,
        name VARCHAR(80) NULL,
        kind VARCHAR(24) NOT NULL,
        message TEXT NOT NULL,
        want_reply TINYINT(1) NOT NULL DEFAULT 0,
        contact_type VARCHAR(20) NULL,
        contact VARCHAR(160) NULL,
        status ENUM('baru','dibaca','dibalas','selesai') NOT NULL DEFAULT 'baru',
        admin_reply TEXT NULL,
        replied_at DATETIME NULL,
        ip VARCHAR(45) NULL,
        ua VARCHAR(200) NULL,
        app_version VARCHAR(32) NULL,
        created_at DATETIME NOT NULL,
        KEY idx_status (status),
        KEY idx_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    $pdo->exec("CREATE TABLE IF NOT EXISTS throttle (
        k VARCHAR(120) PRIMARY KEY,
        n INT UNSIGNED NOT NULL DEFAULT 0,
        reset_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    $done = true;
}

/* ---------- Keluaran JSON ---------- */

function json_out($data, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $msg, int $code = 400, string $field = ''): void
{
    json_out(['ok' => false, 'error' => $msg, 'field' => $field], $code);
}

function body(): array
{
    static $b = null;
    if ($b !== null) return $b;

    $raw = file_get_contents('php://input');
    $type = $_SERVER['CONTENT_TYPE'] ?? '';

    if (stripos($type, 'application/json') !== false) {
        $j = json_decode($raw ?: '[]', true);
        $b = is_array($j) ? $j : [];
    } else {
        $b = $_POST ?: [];
    }
    if (!is_array($b)) $b = [];
    return $b;
}

function field(string $k, $default = '')
{
    $b = body();
    if (array_key_exists($k, $b)) return $b[$k];
    if (array_key_exists($k, $_GET)) return $_GET[$k];
    return $default;
}

function sfield(string $k, int $max = 500, $default = ''): string
{
    $v = field($k, $default);
    if (is_array($v)) return $default;
    $v = trim((string)$v);
    $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $v) ?? '';
    if (function_exists('mb_substr')) {
        return mb_substr($v, 0, $max, 'UTF-8');
    }
    return substr($v, 0, $max);
}

function int_field(string $k, int $default = 0): int
{
    $v = field($k, $default);
    if (is_array($v)) return $default;
    return (int)$v;
}

function now(): string
{
    return gmdate('Y-m-d H:i:s');
}

function client_ip(): string
{
    foreach (['HTTP_CF_CONNECTING_IP', 'HTTP_X_FORWARDED_FOR', 'REMOTE_ADDR'] as $k) {
        if (!empty($_SERVER[$k])) {
            $ip = explode(',', (string)$_SERVER[$k])[0];
            $ip = trim($ip);
            if (filter_var($ip, FILTER_VALIDATE_IP)) return $ip;
        }
    }
    return '0.0.0.0';
}

function user_agent(): string
{
    $ua = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
    return function_exists('mb_substr') ? mb_substr($ua, 0, 200) : substr($ua, 0, 200);
}

/* ---------- Throttle sederhana (per IP + aksi) ---------- */

function throttle(string $key, int $limit, int $window): void
{
    $pdo = db();
    $now = time();
    $k = substr($key . '|' . client_ip(), 0, 120);

    $pdo->prepare('DELETE FROM throttle WHERE reset_at < ?')->execute([$now]);

    $st = $pdo->prepare('SELECT n, reset_at FROM throttle WHERE k = ?');
    $st->execute([$k]);
    $row = $st->fetch();

    if ($row && (int)$row['reset_at'] > $now) {
        if ((int)$row['n'] >= $limit) {
            $wait = (int)$row['reset_at'] - $now;
            fail('Terlalu banyak percobaan. Coba lagi dalam ' . max(1, (int)ceil($wait / 60)) . ' menit.', 429);
        }
        $pdo->prepare('UPDATE throttle SET n = n + 1 WHERE k = ?')->execute([$k]);
    } else {
        $pdo->prepare('REPLACE INTO throttle (k, n, reset_at) VALUES (?, 1, ?)')
            ->execute([$k, $now + $window]);
    }
}

/* ---------- Sesi ---------- */

function bearer(): string
{
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (!$h && function_exists('apache_request_headers')) {
        $ah = apache_request_headers();
        foreach ($ah as $k => $v) {
            if (strcasecmp($k, 'Authorization') === 0) { $h = $v; break; }
        }
    }
    if (preg_match('/Bearer\s+([a-f0-9]{64})/i', (string)$h, $m)) return strtolower($m[1]);
    return '';
}

function auth_user(bool $required = true): ?array
{
    $tok = bearer();
    if ($tok === '') {
        if ($required) fail('Belum masuk. Silakan login.', 401);
        return null;
    }

    $pdo = db();
    $st = $pdo->prepare('SELECT u.id, u.login, u.name, u.email, u.role, u.last_seen, s.expires_at
                         FROM sessions s JOIN users u ON u.id = s.user_id
                         WHERE s.token = ? LIMIT 1');
    $st->execute([$tok]);
    $row = $st->fetch();

    if (!$row || strtotime($row['expires_at'] . ' UTC') < time()) {
        if ($row) $pdo->prepare('DELETE FROM sessions WHERE token = ?')->execute([$tok]);
        if ($required) fail('Sesi berakhir. Silakan login ulang.', 401);
        return null;
    }

    /* Sesi bergulir (sliding): selama akun dipakai, masa berlakunya diperpanjang
       otomatis sehingga pengguna tidak perlu login ulang saat membuka aplikasi. */
    $days = max(1, (int)cfg('session_days', 60));
    $exp = strtotime($row['expires_at'] . ' UTC');
    if ($exp > 0 && ($exp - time()) < intdiv($days * 86400, 2)) {
        $newExp = gmdate('Y-m-d H:i:s', time() + $days * 86400);
        $pdo->prepare('UPDATE sessions SET expires_at = ? WHERE token = ?')->execute([$newExp, $tok]);
    }

    /* Catat aktivitas terakhir (maks. sekali per 30 detik) untuk status
       online di panel admin. */
    $rawSeen = trim((string)($row['last_seen'] ?? ''));
    $seen = $rawSeen !== '' ? strtotime($rawSeen . ' UTC') : 0;
    if ($seen <= 0 || (time() - $seen) > 30) {
        $pdo->prepare('UPDATE users SET last_seen = ? WHERE id = ?')->execute([now(), (int)$row['id']]);
        $row['last_seen'] = now();
    }

    unset($row['expires_at']);
    unset($row['last_seen']);
    $row['id'] = (int)$row['id'];
    return $row;
}

function auth_admin(): array
{
    $u = auth_user(true);
    if (($u['role'] ?? '') !== 'admin') fail('Hanya admin.', 403);
    return $u;
}

function new_token(): string
{
    return bin2hex(random_bytes(32));
}

function create_session(int $userId): string
{
    $pdo = db();
    $tok = new_token();
    $days = (int)cfg('session_days', 60);

    $pdo->prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?')
        ->execute([$userId, gmdate('Y-m-d H:i:s')]);

    $pdo->prepare('INSERT INTO sessions (token, user_id, created_at, expires_at, ip, ua)
                   VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([
            $tok, $userId, now(),
            gmdate('Y-m-d H:i:s', time() + $days * 86400),
            client_ip(), user_agent(),
        ]);
    return $tok;
}

/* ---------- Akun ---------- */

function find_user(string $login): ?array
{
    $st = db()->prepare('SELECT * FROM users WHERE login = ? LIMIT 1');
    $st->execute([strtolower(trim($login))]);
    $r = $st->fetch();
    return $r ?: null;
}

function check_password(array $u, string $pass): bool
{
    return password_verify($pass, (string)$u['pass_hash']);
}

/* ---------- Google Sign-In: verifikasi ID token ----------
   Token (JWT) dari Google Identity Services diperiksa ke endpoint tokeninfo
   milik Google; lalu audiens, penerbit, masa berlaku, dan status verifikasi
   email dipastikan cocok dengan google_client_id di config. */
function google_verify_id_token(string $idToken): array
{
    $clientId = trim((string)cfg('google_client_id', ''));
    if ($clientId === '') {
        fail('Daftar dengan Google belum diaktifkan di server ini.', 503);
    }

    $parts = explode('.', $idToken);
    if (count($parts) !== 3) fail('Token Google tidak valid.', 401);

    $url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' . rawurlencode($idToken);
    $raw = false;

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 6,
            CURLOPT_TIMEOUT        => 10,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_HTTPHEADER     => ['Accept: application/json'],
        ]);
        $raw = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($raw === false || $code !== 200) fail('Gagal memeriksa token Google. Coba lagi.', 401);
    } else {
        $ctx = stream_context_create(['http' => ['timeout' => 10, 'ignore_errors' => true, 'header' => "Accept: application/json\r\n"]]);
        $raw = @file_get_contents($url, false, $ctx);
        $status = (string)($http_response_header[0] ?? '');
        if ($raw === false || strpos($status, '200') === false) fail('Gagal memeriksa token Google. Coba lagi.', 401);
    }

    $d = json_decode((string)$raw, true);
    if (!is_array($d)) fail('Token Google tidak valid.', 401);
    if ((string)($d['aud'] ?? '') !== $clientId) fail('Token Google bukan untuk aplikasi ini.', 401);

    $iss = (string)($d['iss'] ?? '');
    if ($iss !== 'accounts.google.com' && $iss !== 'https://accounts.google.com') {
        fail('Penerbit token Google tidak dikenal.', 401);
    }
    if ((int)($d['exp'] ?? 0) <= time()) fail('Token Google kedaluwarsa. Coba lagi.', 401);

    $verified = $d['email_verified'] ?? false;
    if (!($verified === true || $verified === 'true' || $verified === 1 || $verified === '1')) {
        fail('Email Google belum terverifikasi.', 401);
    }

    $email = strtolower(trim((string)($d['email'] ?? '')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Email Google tidak valid.', 401);

    return [
        'email' => $email,
        'name'  => trim((string)($d['name'] ?? '')),
        'sub'   => (string)($d['sub'] ?? ''),
    ];
}

/* Pastikan akun admin dari config ada dan sesuai.
   Config adalah sumber kebenaran: bila password di config diganti, hash di
   database ikut diperbarui (tanpa ini, admin lama tidak bisa masuk lagi). */
function ensure_admin(): void
{
    $pdo = db();

    $login = strtolower(trim((string)cfg('admin_user', 'admin')));
    $hash  = trim((string)cfg('admin_pass_hash', ''));
    $plain = (string)cfg('admin_pass', '');

    if ($hash === '') {
        /* Belum dikonfigurasi: jangan buat akun dengan password contoh. */
        if ($plain === '' || $plain === 'ganti-password-admin') return;
        $hash = password_hash($plain, PASSWORD_DEFAULT);
    }

    $st = $pdo->prepare('SELECT id, pass_hash, role, email FROM users WHERE login = ? LIMIT 1');
    $st->execute([$login]);
    $row = $st->fetch();

    if (!$row) {
        $name = trim((string)cfg('admin_name', 'Admin'));
        if ($name === '') $name = 'Admin';
        $email = filter_var($login, FILTER_VALIDATE_EMAIL) ? $login : null;
        $ins = $pdo->prepare('INSERT INTO users (login, pass_hash, name, email, role, created_at)
                              VALUES (?, ?, ?, ?, "admin", ?)');
        $ins->execute([$login, $hash, $name, $email, now()]);
        return;
    }

    /* Password di config diganti → samakan hash dan pastikan role admin. */
    $same = $plain !== ''
        ? password_verify($plain, (string)$row['pass_hash'])
        : hash_equals($hash, (string)$row['pass_hash']);
    if ($row['role'] !== 'admin' || !$same) {
        $upd = $pdo->prepare('UPDATE users SET pass_hash = ?, role = "admin" WHERE id = ?');
        $upd->execute([$hash, (int)$row['id']]);
    }

    /* Akun admin lama mungkin belum punya kolom email; isi dari login bila berupa email. */
    if (empty($row['email']) && filter_var($login, FILTER_VALIDATE_EMAIL)) {
        $pdo->prepare('UPDATE users SET email = ? WHERE id = ?')->execute([$login, (int)$row['id']]);
    }
}

/* ---------- Data aplikasi (gzip) ---------- */

function pack_state(string $json): array
{
    $raw = strlen($json);
    $gz = gzencode($json, 6);
    if ($gz === false) $gz = $json;
    return [base64_encode($gz), strlen($gz), $raw];
}

function unpack_state(string $b64): string
{
    $bin = base64_decode($b64, true);
    if ($bin === false) return '';
    $out = @gzdecode($bin);
    return $out === false ? $bin : $out;
}
