<?php
declare(strict_types=1);

$env = static fn(string $key, string $default): string =>
    ($v = getenv($key)) !== false && $v !== '' ? $v : $default;

$db = [
    'host'    => $env('DB_HOST', '127.0.0.1'),
    'port'    => $env('DB_PORT', '5432'),
    'name'    => $env('DB_NAME', 'bengkel2'),
    'user'    => $env('DB_USER', 'postgres'),
    'pass'    => $env('DB_PASS', 'postgres'),
    'sslmode' => $env('DB_SSLMODE', 'prefer'),
    'options' => $env('DB_OPTIONS', ''),
];

$url = '';
foreach (['DATABASE_URL', 'POSTGRES_URL_NON_POOLING', 'POSTGRES_URL'] as $name) {
    $candidate = getenv($name);
    if (is_string($candidate) && $candidate !== '') {
        $url = $candidate;
        break;
    }
}
if ($url !== '' && is_array($p = parse_url($url)) && isset($p['host'])) {
    parse_str((string) ($p['query'] ?? ''), $q);
    $db['host']    = $p['host'];
    $db['port']    = (string) ($p['port'] ?? 5432);
    $db['name']    = rawurldecode(ltrim((string) ($p['path'] ?? ''), '/')) ?: $db['name'];
    $db['user']    = rawurldecode((string) ($p['user'] ?? $db['user']));
    $db['pass']    = rawurldecode((string) ($p['pass'] ?? ''));
    $db['sslmode'] = in_array($q['sslmode'] ?? '', ['disable', 'allow', 'prefer', 'require', 'verify-ca', 'verify-full'], true)
        ? $q['sslmode']
        : 'require';
}

$config = [
    'db' => $db,
    'app' => [
        'debug'           => $env('APP_DEBUG', '0') === '1',
        'timezone'        => 'Asia/Jakarta',

        'allowed_origins' => array_values(array_filter(array_map('trim', explode(
            ',',
            $env('ALLOWED_ORIGINS', 'http://localhost:5500,http://127.0.0.1:5500')
        )))),
        'wa_number'       => $env('WA_NUMBER', '6285804600649'),
        'hold_hours'      => 24,
        'per_page'        => 12,
        'max_per_page'    => 50,
        'session_hours'   => 8,
    ],
];

$local = __DIR__ . '/config.local.php';
if (is_file($local)) {
    $config = array_replace_recursive($config, require $local);
}

return $config;
