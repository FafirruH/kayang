<?php
declare(strict_types=1);

namespace App;

final class RateLimiter
{
    private static function key(string $key): string
    {
        return sha1($key);
    }

    public static function assertAllowed(string $key, int $max, int $window): void
    {
        $n = (int) Db::val(
            'SELECT COUNT(*) FROM rate_limit_hits
              WHERE kunci = :k AND waktu > now() - make_interval(secs => CAST(:w AS double precision))',
            ['k' => self::key($key), 'w' => $window]
        );
        if ($n >= $max) {
            throw new HttpException('Terlalu banyak percobaan login. Coba lagi beberapa menit lagi.', 429);
        }
    }

    public static function fail(string $key, int $window): void
    {
        Db::exec('INSERT INTO rate_limit_hits (kunci) VALUES (:k)', ['k' => self::key($key)]);

        if (random_int(1, 20) === 1) {
            Db::exec(
                "DELETE FROM rate_limit_hits WHERE waktu < now() - interval '1 day'"
            );
        }
    }

    public static function clear(string $key): void
    {
        Db::exec('DELETE FROM rate_limit_hits WHERE kunci = :k', ['k' => self::key($key)]);
    }
}
