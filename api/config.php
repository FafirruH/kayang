<?php

header('Content-Type: application/json; charset=utf-8');

$CONFIG_FILE = __DIR__ . '/config.json';

$DEFAULTS = [
    'wa_number'        => '6285804600649',
    'wa_nama'          => 'Admin Sumber Lancar',
    'format_pesanan'   => "Halo Admin, saya ingin memesan:\n{items}\nTotal: {total}\nNo. Invoice: {invoice}",
    'format_lupa_password' => "Halo Admin Sumber Lancar, saya lupa password akun saya:\n\nUsername: {username}\nNama Lengkap: {nama}\n\nMohon bantuannya untuk reset password. Terima kasih.",
    'format_panggilan' => "Halo Admin Sumber Lancar, saya ingin memanggil montir:\n\nNama: {nama}\nLokasi: {alamat}\nKendaraan: {kendaraan}\nKeluhan: {keluhan}\n\nMohon segera dibantu. Terima kasih.",
];

function json_ok(mixed $data): never
{
    echo json_encode(['ok' => true, 'data' => $data], JSON_UNESCAPED_UNICODE);
    exit;
}

function json_err(string $msg, int $code = 400): never
{
    http_response_code($code);
    echo json_encode(['ok' => false, 'message' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once dirname(__DIR__) . '/src/bootstrap.php';

function load_config(string $file, array $defaults): array
{
    $data = [];
    try {
        foreach (App\Db::all('SELECT kunci, nilai FROM app_settings') as $row) {
            $data[$row['kunci']] = $row['nilai'];
        }
    } catch (\Throwable $e) {
        error_log('[config] app_settings tidak terbaca: ' . $e->getMessage());
    }
    if (!$data && is_file($file)) {
        $legacy = json_decode((string) file_get_contents($file), true);
        $data = is_array($legacy) ? $legacy : [];
    }
    return array_merge($defaults, array_intersect_key($data, $defaults));
}

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

$originAllowed = App\Http::cors('GET, POST, OPTIONS', 'Content-Type', true);

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'OPTIONS') {
    if ($origin !== '' && !$originAllowed) {
        json_err('Origin tidak diizinkan', 403);
    }
    http_response_code(204);
    exit;
}

if ($method === 'GET') {
    json_ok(load_config($CONFIG_FILE, $DEFAULTS));
}

if ($method === 'POST') {
    if (!$originAllowed) {
        json_err('Origin tidak diizinkan', 403);
    }
    $contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '', 2)[0]));
    if ($contentType !== 'application/json') {
        json_err('Content-Type harus application/json', 415);
    }

    $user = App\Auth::user();
    if ($user === null) {
        json_err('Silakan login terlebih dahulu', 401);
    }
    if (($user['role'] ?? '') !== 'ADMIN') {
        json_err('Akses ditolak', 403);
    }

    $raw  = file_get_contents('php://input');
    $data = json_decode($raw, true);
    if (!is_array($data)) json_err('Request body harus JSON.');

    $config  = load_config($CONFIG_FILE, $DEFAULTS);
    $isMainAdmin = isset($user['username']) && strtolower((string) $user['username']) === 'admin';
    if (!$isMainAdmin && array_key_exists('wa_number', $data)) {
        $requestedNumber = preg_replace('/[\s\-().+]/', '', (string) $data['wa_number']);
        $currentNumber = preg_replace('/[\s\-().+]/', '', (string) $config['wa_number']);
        if ($requestedNumber !== $currentNumber) {
            json_err('Hanya Admin Utama yang dapat mengubah nomor WhatsApp.', 403);
        }
    }

    $allowed = array_keys($DEFAULTS);

    foreach ($allowed as $key) {
        if (array_key_exists($key, $data)) {
            $config[$key] = trim((string)$data[$key]);
        }
    }

    $num = preg_replace('/[\s\-().+]/', '', $config['wa_number']);
    if (!preg_match(App\Wa::PHONE_PATTERN, $num)) {
        json_err('Nomor WhatsApp tidak valid. Gunakan format 08xxx atau 62xxx.');
    }
    $config['wa_number'] = $num;

    try {
        App\Db::tx(static function () use ($config, $isMainAdmin, $num): void {
            if ($isMainAdmin) {
                $updated = App\Db::exec(
                    'UPDATE users SET no_telepon = :number
                      WHERE LOWER(nama_pengguna) = \'admin\'',
                    ['number' => $num]
                );
                if ($updated === 0) {
                    throw new \RuntimeException('Akun Admin Utama tidak ditemukan.');
                }
            }

            foreach ($config as $key => $value) {
                App\Db::exec(
                    'INSERT INTO app_settings (kunci, nilai, diperbarui_pada) VALUES (:k, :v, now())
                     ON CONFLICT (kunci) DO UPDATE SET nilai = EXCLUDED.nilai, diperbarui_pada = now()',
                    ['k' => $key, 'v' => (string) $value]
                );
            }
        });
    } catch (\Throwable $e) {
        error_log('[config] gagal menyimpan atau menyinkronkan nomor admin: ' . $e->getMessage());
        json_err('Gagal menyimpan pengaturan WhatsApp atau menyinkronkan nomor Admin Utama.', 500);
    }

    json_ok($config);
}

json_err('Method tidak didukung.', 405);
