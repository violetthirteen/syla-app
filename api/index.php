<?php
/* ==========================================================================
   index.php — satu pintu API (PHP + MySQL)
   Panggil: /api/index.php?a=login  (atau /api/login bila rewrite aktif)
   ========================================================================== */

declare(strict_types=1);

require __DIR__ . '/lib.php';

header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: same-origin');

$action = strtolower(trim((string)($_GET['a'] ?? '')));
if ($action === '') {
    $path = trim((string)parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/');
    $parts = explode('/', $path);
    $last = end($parts);
    if ($last && $last !== 'index.php' && $last !== 'api') $action = strtolower($last);
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

try {
    db();
    ensure_admin();
} catch (Throwable $e) {
    json_out(['ok' => false, 'error' => 'Database belum siap. Periksa api/config.php.'], 500);
}

switch ($action) {

    /* ======================================================================
       INFO PUBLIK
       ====================================================================== */
    case 'config':
    case 'info': {
        json_out([
            'ok' => true,
            'app' => cfg('app_name', 'SYLA'),
            'instagram' => cfg('instagram', ''),
            'registration_open' => (bool)cfg('registration_open', false),
            'google_client_id' => trim((string)cfg('google_client_id', '')),
            'max_feedback' => (int)cfg('max_feedback', 2000),
        ]);
        break;
    }

    /* ======================================================================
       AKUN
       ====================================================================== */
    case 'register': {
        if (!(bool)cfg('registration_open', false)) {
            fail('Pendaftaran akun sedang ditutup sementara. Silakan coba lagi nanti.', 403);
        }
        throttle('register', 5, 3600);

        $email = strtolower(sfield('email', 160));
        $pass  = (string)field('password', '');
        $name  = sfield('name', 80);

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Email tidak valid.', 422, 'email');
        if (strlen($pass) < 8) fail('Password minimal 8 karakter.', 422, 'password');
        if (find_user($email)) fail('Email sudah terdaftar. Coba masuk.', 409, 'email');

        $pdo = db();
        $st = $pdo->prepare('INSERT INTO users (login, pass_hash, name, email, role, created_at)
                             VALUES (?, ?, ?, ?, "user", ?)');
        $st->execute([$email, password_hash($pass, PASSWORD_DEFAULT), $name, $email, now()]);
        $id = (int)$pdo->lastInsertId();

        json_out([
            'ok' => true,
            'token' => create_session($id),
            'user' => ['name' => $name, 'email' => $email, 'role' => 'user'],
        ]);
        break;
    }

    /* Daftar / masuk dengan Google. Bila email Google belum punya akun,
       akun baru dibuat otomatis (tanpa password; masuk selalu lewat Google). */
    case 'google': {
        $clientId = trim((string)cfg('google_client_id', ''));
        if ($clientId === '') {
            fail('Daftar dengan Google belum diaktifkan di server ini.', 503);
        }
        throttle('google', 20, 3600);

        $cred = (string) field('credential', '');
        if ($cred === '') fail('Token Google kosong.', 422, 'credential');

        $g = google_verify_id_token($cred);
        $email = $g['email'];
        $pdo = db();

        $u = find_user($email);
        $created = false;
        if (!$u) {
            $name = $g['name'] !== '' ? $g['name'] : strstr($email, '@', true);
            $name = function_exists('mb_substr') ? mb_substr((string)$name, 0, 80, 'UTF-8') : substr((string)$name, 0, 80);
            /* Password acak yang tidak pernah dibagikan: akun ini hanya bisa
               dimasuki lewat Google (atau reset password oleh admin). */
            $pass = bin2hex(random_bytes(24));
            $pdo->prepare('INSERT INTO users (login, pass_hash, name, email, role, created_at)
                           VALUES (?, ?, ?, ?, "user", ?)')
                ->execute([$email, password_hash($pass, PASSWORD_DEFAULT), $name, $email, now()]);
            $u = find_user($email);
            $created = true;
        }
        if (!$u) fail('Gagal membuat akun Google.', 500);

        $pdo->prepare('UPDATE users SET last_login = ? WHERE id = ?')->execute([now(), (int)$u['id']]);
        $hasState = (bool)$pdo->query('SELECT 1 FROM userdata WHERE user_id = ' . (int)$u['id'])->fetch();

        json_out([
            'ok' => true,
            'created' => $created,
            'via' => 'google',
            'token' => create_session((int)$u['id']),
            'user' => [
                'name' => (string)($u['name'] ?: $email),
                'email' => (string)($u['email'] ?: $email),
                'role' => (string)$u['role'],
            ],
            'has_state' => $hasState,
        ]);
        break;
    }

    case 'login': {
        throttle('login', (int)cfg('login_tries', 8), (int)cfg('login_window', 900));

        $email = strtolower(sfield('email', 160));
        $pass  = (string)field('password', '');

        $u = find_user($email);
        if (!$u || !check_password($u, $pass)) {
            fail('Email atau password salah.', 401);
        }

        $pdo = db();
        $pdo->prepare('UPDATE users SET last_login = ? WHERE id = ?')->execute([now(), (int)$u['id']]);
        $pdo->prepare('DELETE FROM throttle WHERE k LIKE ?')->execute(['login|' . client_ip() . '%']);

        $hasState = (bool)$pdo->query('SELECT 1 FROM userdata WHERE user_id = ' . (int)$u['id'])->fetch();

        json_out([
            'ok' => true,
            'token' => create_session((int)$u['id']),
            'user' => [
                'name' => (string)($u['name'] ?: $email),
                'email' => (string)($u['email'] ?: $email),
                'role' => (string)$u['role'],
            ],
            'has_state' => $hasState,
        ]);
        break;
    }

    case 'logout': {
        $tok = bearer();
        if ($tok !== '') db()->prepare('DELETE FROM sessions WHERE token = ?')->execute([$tok]);
        json_out(['ok' => true]);
        break;
    }

    case 'me': {
        $u = auth_user(true);
        $st = db()->prepare('SELECT updated_at, bytes FROM userdata WHERE user_id = ?');
        $st->execute([$u['id']]);
        $d = $st->fetch();
        json_out([
            'ok' => true,
            'user' => [
                'id' => (int)$u['id'],
                'login' => (string)$u['login'],
                'name' => (string)($u['name'] ?: $u['login']),
                'email' => (string)($u['email'] ?: $u['login']),
                'role' => (string)$u['role'],
            ],
            'has_state' => (bool)$d,
            'updated_at' => $d ? (int)$d['updated_at'] : 0,
            'bytes' => $d ? (int)$d['bytes'] : 0,
        ]);
        break;
    }

    /* ======================================================================
       SINKRONISASI DATA (gzip base64)
       ====================================================================== */
    case 'state': {
        $u = auth_user(true);
        $st = db()->prepare('SELECT payload, updated_at, bytes FROM userdata WHERE user_id = ?');
        $st->execute([$u['id']]);
        $d = $st->fetch();
        if (!$d) {
            json_out(['ok' => true, 'empty' => true, 'updated_at' => 0, 'data' => null]);
        }
        json_out([
            'ok' => true,
            'empty' => false,
            'updated_at' => (int)$d['updated_at'],
            'bytes' => (int)$d['bytes'],
            'data' => unpack_state((string)$d['payload']),
        ]);
        break;
    }

    case 'sync': {
        $u = auth_user(true);
        throttle('sync', 120, 3600);

        $data = field('data', '');
        if (!is_string($data) || $data === '') fail('Data kosong.', 422, 'data');
        if (strlen($data) > (int)cfg('max_state_raw', 8388608)) fail('Data terlalu besar.', 413, 'data');

        $ts = int_field('ts', 0);
        if ($ts <= 0) $ts = (int)round(microtime(true) * 1000);

        $pdo = db();
        $st = $pdo->prepare('SELECT updated_at, payload FROM userdata WHERE user_id = ?');
        $st->execute([$u['id']]);
        $row = $st->fetch();

        if ($row && (int)$row['updated_at'] > $ts) {
            json_out([
                'ok' => true,
                'conflict' => true,
                'updated_at' => (int)$row['updated_at'],
                'data' => unpack_state((string)$row['payload']),
            ]);
        }

        [$b64, $bytes] = pack_state($data);
        if ($bytes > (int)cfg('max_state_bytes', 1572864)) {
            fail('Data melebihi batas akun (1,5 MB). Hapus riwayat lama atau hubungi admin.', 413);
        }

        $pdo->prepare('REPLACE INTO userdata (user_id, payload, updated_at, bytes) VALUES (?, ?, ?, ?)')
            ->execute([$u['id'], $b64, $ts, $bytes]);

        json_out(['ok' => true, 'conflict' => false, 'updated_at' => $ts, 'bytes' => $bytes]);
        break;
    }

    /* ======================================================================
       KRITIK, SARAN, PERMINTAAN FITUR
       ====================================================================== */
    case 'feedback': {
        throttle('feedback', 6, 3600);

        $u = auth_user(false);
        $kind = strtolower(sfield('kind', 24, 'saran'));
        $allow = ['saran', 'kritik', 'bug', 'request', 'pujian'];
        if (!in_array($kind, $allow, true)) $kind = 'saran';

        $msg = sfield('message', (int)cfg('max_feedback', 2000));
        if (strlen($msg) < 8) fail('Tulis sedikit lebih panjang (minimal 8 karakter).', 422, 'message');

        $want = int_field('want_reply', 0) ? 1 : 0;
        $ctype = '';
        $contact = '';
        if ($want) {
            $ctype = strtolower(sfield('contact_type', 20, ''));
            if (!in_array($ctype, ['email', 'whatsapp', 'instagram', 'lain'], true)) $ctype = 'lain';
            $contact = sfield('contact', 160);
            if ($contact === '') fail('Isi kontak yang bisa dihubungi, atau matikan opsi balasan.', 422, 'contact');
        }

        $name = $u ? (string)($u['name'] ?: '') : sfield('name', 80);

        db()->prepare('INSERT INTO feedback
            (user_id, name, kind, message, want_reply, contact_type, contact, ip, ua, app_version, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([
                $u ? (int)$u['id'] : null,
                $name, $kind, $msg, $want,
                $ctype ?: null, $contact ?: null,
                client_ip(), user_agent(), sfield('app_version', 32), now(),
            ]);

        json_out(['ok' => true, 'id' => (int)db()->lastInsertId()]);
        break;
    }

    /* ======================================================================
       ADMIN
       ====================================================================== */
    case 'admin_login': {
        throttle('admin_login', 5, 900);
        $login = strtolower(sfield('login', 64, (string)cfg('admin_user', 'admin')));
        $pass  = (string)field('password', '');

        $u = find_user($login);
        if (!$u || $u['role'] !== 'admin' || !check_password($u, $pass)) {
            fail('Login admin salah.', 401);
        }
        db()->prepare('UPDATE users SET last_login = ? WHERE id = ?')->execute([now(), (int)$u['id']]);
        json_out([
            'ok' => true,
            'token' => create_session((int)$u['id']),
            'user' => ['name' => (string)$u['name'], 'role' => 'admin'],
        ]);
        break;
    }

    case 'admin_feedback': {
        auth_admin();
        $status = sfield('status', 16);
        $pdo = db();

        $sql = 'SELECT id, user_id, name, kind, message, want_reply, contact_type, contact,
                       status, admin_reply, replied_at, created_at
                FROM feedback';
        $args = [];
        if (in_array($status, ['baru', 'dibaca', 'dibalas', 'selesai'], true)) {
            $sql .= ' WHERE status = ?';
            $args[] = $status;
        }
        $sql .= ' ORDER BY id DESC LIMIT 200';

        $st = $pdo->prepare($sql);
        $st->execute($args);
        $rows = $st->fetchAll();

        $counts = [];
        foreach ($pdo->query('SELECT status, COUNT(*) c FROM feedback GROUP BY status') as $r) {
            $counts[$r['status']] = (int)$r['c'];
        }

        json_out(['ok' => true, 'items' => $rows, 'counts' => $counts]);
        break;
    }

    case 'admin_reply': {
        auth_admin();
        $id = int_field('id', 0);
        $reply = sfield('reply', 4000);
        $status = strtolower(sfield('status', 16, 'dibalas'));
        if (!in_array($status, ['baru', 'dibaca', 'dibalas', 'selesai'], true)) $status = 'dibalas';
        if ($id <= 0) fail('ID tidak valid.', 422);

        $pdo = db();
        $st = $pdo->prepare('UPDATE feedback SET admin_reply = ?, status = ?, replied_at = ? WHERE id = ?');
        $st->execute([$reply !== '' ? $reply : null, $status, $reply !== '' ? now() : null, $id]);

        json_out(['ok' => true]);
        break;
    }

    case 'admin_stats': {
        auth_admin();
        $pdo = db();
        $g = fn(string $sql) => (int)$pdo->query($sql)->fetch()['c'];

        json_out([
            'ok' => true,
            'users' => $g('SELECT COUNT(*) c FROM users WHERE role = "user"'),
            'feedback' => $g('SELECT COUNT(*) c FROM feedback'),
            'feedback_new' => $g('SELECT COUNT(*) c FROM feedback WHERE status = "baru"'),
            'db_bytes' => (int)($pdo->query('SELECT COALESCE(SUM(bytes),0) s FROM userdata')->fetch()['s']),
        ]);
        break;
    }

    /* ======================================================================
       RIWAYAT BALASAN untuk pengguna (opsional, kalau login)
       ====================================================================== */
    case 'my_feedback': {
        $u = auth_user(true);
        $st = db()->prepare('SELECT id, kind, message, status, admin_reply, replied_at, created_at
                             FROM feedback WHERE user_id = ? ORDER BY id DESC LIMIT 50');
        $st->execute([$u['id']]);
        json_out(['ok' => true, 'items' => $st->fetchAll()]);
        break;
    }

    default:
        json_out([
            'ok' => false,
            'error' => 'Aksi tidak dikenal.',
            'hint' => 'Gunakan ?a=config, login, register, google, me, state, sync, feedback, admin_login.',
        ], 404);
}
