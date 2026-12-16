<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Db;
use App\Http;
use App\HttpException;
use App\ProductFilter;

final class CatalogController
{

    public static function health(): void
    {
        $ok = true;
        try {
            Db::val('SELECT 1');
        } catch (\Throwable) {
            $ok = false;
        }
        Http::ok(['status' => $ok ? 'ok' : 'db_error'], null, $ok ? 200 : 503);
    }

    public static function products(): void
    {
        [$page, $per, $off] = Http::paging();
        [$where, $args]     = ProductFilter::build(false);

        $total = (int) Db::val("SELECT COUNT(*) FROM v_stok_barang WHERE $where", $args);
        $rows  = Db::all(
            "SELECT product_id, kode_barang, nama_barang, category_id, category_name,
                    category_name AS jenis_barang, merk, harga_jual, tersedia, status_stok,
                    (SELECT p.gambar FROM products p WHERE p.id = v_stok_barang.product_id) AS gambar
               FROM v_stok_barang
              WHERE $where
              ORDER BY (status_stok = 'Habis'), nama_barang
              LIMIT :lim OFFSET :off",
            $args + ['lim' => $per, 'off' => $off]
        );
        Http::ok($rows, Http::meta($page, $per, $total));
    }

    public static function product(array $params): void
    {
        $row = Db::one(
            'SELECT product_id, kode_barang, nama_barang, category_id, category_name,
                    category_name AS jenis_barang, merk, harga_jual, tersedia, status_stok,
                    (SELECT p.gambar FROM products p WHERE p.id = v_stok_barang.product_id) AS gambar
               FROM v_stok_barang
              WHERE product_id = :id AND aktif',
            ['id' => $params['id']]
        );
        if ($row === null) {
            throw new HttpException('Produk tidak ditemukan', 404);
        }
        Http::ok($row);
    }

    public static function categories(): void
    {
        Http::ok(Db::all(
            'SELECT c.id, c.name, c.name AS jenis, COUNT(*) AS jumlah
               FROM categories c
               JOIN products p ON p.category_id = c.id
              WHERE p.aktif
              GROUP BY c.id, c.name
              ORDER BY LOWER(TRIM(c.name)), c.id'
        ));
    }
}
