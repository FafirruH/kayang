<?php
declare(strict_types=1);

namespace App;

final class Kernel
{
    public static function run(): void
    {
        try {
            Http::cors();
            $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
            $path = self::path();

            if ($method === 'OPTIONS') {
                http_response_code(204);
                exit;
            }

            if (($method === 'GET' || $method === 'HEAD')
                && preg_match('#^/uploads/products/([a-f0-9]{32}\.(?:jpg|png|webp))$#D', $path, $m) === 1) {
                Controllers\ImageController::show($m[1]);
            }

            if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
                $ct = strtolower($_SERVER['CONTENT_TYPE'] ?? $_SERVER['HTTP_CONTENT_TYPE'] ?? '');
                $imageUpload = $method === 'POST'
                    && preg_match('#^/api/admin/products/[0-9]+/image$#D', $path) === 1;
                if ($imageUpload) {
                    if (!str_starts_with($ct, 'multipart/form-data;')) {
                        throw new HttpException('Content-Type harus multipart/form-data', 415);
                    }
                    if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'XMLHttpRequest') {
                        throw new HttpException('Header permintaan tidak valid', 403);
                    }
                } elseif (!str_starts_with($ct, 'application/json')) {
                    throw new HttpException('Content-Type harus application/json', 415);
                }
            }

            $router = new Router();
            (require __DIR__ . '/routes.php')($router);
            $router->dispatch($method, $path);
        } catch (HttpException $e) {
            Http::error($e->getMessage(), $e->status, $e->details);
        } catch (\PDOException $e) {
            Http::fromPdo($e);
        } catch (\Throwable $e) {
            error_log('[ERR] ' . $e::class . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
            Http::error(
                (bool) Config::get('app.debug') ? $e->getMessage() : 'Terjadi kesalahan pada server',
                500
            );
        }
    }

    private static function path(): string
    {
        $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $uri = rawurldecode($uri);
        $rewritten = preg_match('#/api/index\.php$#', $uri) === 1;

        if (!$rewritten && preg_match('#(/(?:api|uploads/products)(?:/.*)?)$#', $uri, $m) === 1) {
            return '/' . trim($m[1], '/');
        }

        $forced = $_GET['__p'] ?? null;
        if ($rewritten && is_string($forced) && preg_match('#^/(?:api|uploads/products)(?:/|$)#', $forced) === 1) {
            return '/' . trim(rawurldecode($forced), '/');
        }

        return '/' . trim($uri, '/');
    }
}
