<?php
declare(strict_types=1);

namespace App;

final class DbSessionHandler implements \SessionHandlerInterface, \SessionUpdateTimestampHandlerInterface
{
    public function __construct(private int $ttl)
    {
    }

    public function open(string $path, string $name): bool
    {
        return true;
    }

    public function close(): bool
    {
        return true;
    }

    public function read(string $id): string|false
    {
        $v = Db::val(
            'SELECT data FROM app_sessions
              WHERE id = :id AND diperbarui_pada > now() - make_interval(secs => CAST(:ttl AS double precision))',
            ['id' => $id, 'ttl' => $this->ttl]
        );
        return is_string($v) ? $v : '';
    }

    public function write(string $id, string $data): bool
    {
        Db::exec(
            'INSERT INTO app_sessions (id, data, diperbarui_pada) VALUES (:id, :d, now())
             ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, diperbarui_pada = now()',
            ['id' => $id, 'd' => $data]
        );
        return true;
    }

    public function destroy(string $id): bool
    {
        Db::exec('DELETE FROM app_sessions WHERE id = :id', ['id' => $id]);
        return true;
    }

    public function gc(int $max_lifetime): int|false
    {
        return Db::exec(
            'DELETE FROM app_sessions WHERE diperbarui_pada < now() - make_interval(secs => CAST(:ttl AS double precision))',
            ['ttl' => max($max_lifetime, $this->ttl)]
        );
    }

    public function validateId(string $id): bool
    {
        return Db::val(
            'SELECT 1 FROM app_sessions
              WHERE id = :id AND diperbarui_pada > now() - make_interval(secs => CAST(:ttl AS double precision))',
            ['id' => $id, 'ttl' => $this->ttl]
        ) !== null;
    }

    public function updateTimestamp(string $id, string $data): bool
    {
        Db::exec('UPDATE app_sessions SET diperbarui_pada = now() WHERE id = :id', ['id' => $id]);
        return true;
    }
}
