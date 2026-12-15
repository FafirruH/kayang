<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Db;
use App\HttpException;

final class ImageController
{
    public static function show(string $file): never
    {
        $row = Db::one(
            "SELECT mime, encode(data, 'base64') AS b64 FROM product_images WHERE nama_file = :f",
            ['f' => pathinfo($file, PATHINFO_FILENAME) . '.' . pathinfo($file, PATHINFO_EXTENSION)]
        );
        if ($row === null) {
            throw new HttpException('Gambar tidak ditemukan', 404);
        }
        $bin = base64_decode(str_replace(["\n", "\r"], '', (string) $row['b64']), true);
        if ($bin === false) {
            throw new HttpException('Gambar rusak', 500);
        }
        header('Content-Type: ' . $row['mime']);
        header('X-Content-Type-Options: nosniff');

        header('Cache-Control: public, max-age=31536000, immutable');
        header('Content-Length: ' . strlen($bin));
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
            echo $bin;
        }
        exit;
    }
}
