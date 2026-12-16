<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Db;
use App\Http;
use App\HttpException;
use App\Input;
use App\ProductFilter;
use App\Transactions;

final class ProductController
{
    private const LIST_COLS = 'product_id, kode_barang, nama_barang, category_id, category_name, jenis_barang, merk, harga_beli, harga_jual,
        stok, tertahan, tersedia, stok_minimal, status_stok, aktif,
        (SELECT p.gambar FROM products p WHERE p.id = v_stok_barang.product_id) AS gambar';

    public static function index(): void
    {
        [$page, $per, $off] = Http::paging();
        [$where, $args]     = ProductFilter::build(true);

        $total = (int) Db::val("SELECT COUNT(*) FROM v_stok_barang WHERE $where", $args);
        $rows  = Db::all(
            'SELECT ' . self::LIST_COLS . " FROM v_stok_barang WHERE $where
              ORDER BY nama_barang LIMIT :lim OFFSET :off",
            $args + ['lim' => $per, 'off' => $off]
        );
        Http::ok($rows, Http::meta($page, $per, $total));
    }

    public static function categories(): void
    {
        Http::ok(Db::all(
            'SELECT id, name FROM categories ORDER BY LOWER(TRIM(name)), id'
        ));
    }

    public static function show(array $params): void
    {
        $row = Db::one(
            'SELECT v.*, p.diperbarui_pada AS updated_at, p.gambar
               FROM v_stok_barang v JOIN products p ON p.id = v.product_id
              WHERE v.product_id = :id',
            ['id' => $params['id']]
        );
        if ($row === null) {
            throw new HttpException('Barang tidak ditemukan', 404);
        }
        Http::ok($row);
    }

    public static function create(): void
    {
        $in           = new Input(Http::body());
        $nama         = $in->str('nama_barang', 2, 100);
        $categoryId   = $in->int('category_id', 1, 2000000000, false);
        $newCategory  = $in->str('new_category', 2, 100, false);
        $merk         = $in->str('merk', 1, 50, false);
        $jual         = $in->int('harga_jual_default', 0, 2000000000, false) ?? 0;
        $min          = $in->int('stok_minimal', 0, 1000000, false) ?? 5;
        if ($categoryId !== null && $newCategory !== null) {
            $in->error('new_category', 'Pilih kategori yang ada atau masukkan kategori baru, bukan keduanya.');
        } elseif ($categoryId === null && $newCategory === null) {
            $in->error('category_id', 'Pilih kategori atau masukkan kategori baru.');
        }
        foreach (['stok_awal', 'supplier_id', 'harga_beli_default'] as $field) {
            if ($in->has($field)) {
                $in->error($field, 'Stok dan harga beli dicatat melalui transaksi Barang Masuk');
            }
        }
        $in->check();

        $id = Db::tx(static function () use ($nama, $categoryId, $newCategory, $merk, $jual, $min): int {
            $id = (int) Db::val("SELECT nextval(pg_get_serial_sequence('products', 'id'))");
            $baseCode = 'BRG-' . str_pad((string) $id, 5, '0', STR_PAD_LEFT);
            $code = $baseCode;
            $suffix = 1;
            while (Db::val('SELECT 1 FROM products WHERE kode_barang = :code', ['code' => $code]) !== null) {
                $code = $baseCode . '-' . $suffix++;
            }

            $resolvedCategoryId = self::resolveCategoryId($categoryId, $newCategory);
            Db::exec(
                'INSERT INTO products (id, kode_barang, nama_barang, category_id, merk,
                                       harga_jual_default, stok_minimal)
                 VALUES (:id, :k, :n, :category_id, :m, :h, :s)',
                ['id' => $id, 'k' => $code, 'n' => $nama, 'category_id' => $resolvedCategoryId, 'm' => $merk,
                 'h' => $jual, 's' => $min]
            );
            return $id;
        });
        Http::ok(Db::one('SELECT ' . self::LIST_COLS . ' FROM v_stok_barang WHERE product_id = :id', ['id' => $id]), null, 201);
    }

    public static function update(array $params, ?array $user): void
    {
        $in = new Input(Http::body());
        if ($in->has('stok')) {
            $in->error('stok', 'Stok tidak diubah langsung; gunakan penyesuaian stok atau transaksi barang masuk');
        }
        if ($in->has('harga_beli_default')) {
            $in->error('harga_beli_default', 'Harga beli dicatat melalui transaksi Barang Masuk');
        }

        $f = [];
        $categoryWasProvided = $in->has('category_id');
        $categoryId = $in->int('category_id', 1, 2000000000, false);
        $newCategory = $in->str('new_category', 2, 100, false);
        if ($categoryId !== null && $newCategory !== null) {
            $in->error('new_category', 'Pilih kategori yang ada atau masukkan kategori baru, bukan keduanya.');
        }
        $v = $in->str('nama_barang', 2, 100, false);
        if ($v !== null) { $f['nama_barang'] = $v; }
        $v = $in->str('merk', 1, 50, false);
        if ($v !== null) { $f['merk'] = $v; }
        elseif ($in->has('merk') && is_string($in->raw('merk')) && trim($in->raw('merk')) === '') { $f['merk'] = null; }
        foreach (['harga_jual_default', 'stok_minimal'] as $k) {
            $n = $in->int($k, 0, 2000000000, false);
            if ($n !== null) { $f[$k] = $n; }
        }
        $b = $in->bool('aktif');
        if ($b !== null) { $f['aktif'] = Db::bool($b); }
        $in->check();

        $categoryWasProvided = $categoryWasProvided || $newCategory !== null;
        if (!$f && !$categoryWasProvided) {
            throw new HttpException('Tidak ada data yang diubah', 422);
        }

        Db::tx(static function () use ($f, $categoryWasProvided, $categoryId, $newCategory, $params): void {
            if ($categoryWasProvided) {
                $f['category_id'] = self::resolveCategoryId($categoryId, $newCategory);
            }
            $set = implode(', ', array_map(static fn(string $k): string => "$k = :$k", array_keys($f)));
            $n = Db::exec("UPDATE products SET $set, diperbarui_pada = now() WHERE id = :id", $f + ['id' => $params['id']]);
            if ($n === 0) {
                throw new HttpException('Barang tidak ditemukan', 404);
            }
        });
        self::show($params);
    }

    private static function resolveCategoryId(?int $categoryId, ?string $newCategory): ?int
    {
        if ($newCategory !== null) {
            return (int) Db::val(
                'INSERT INTO categories (name) VALUES (:name)
                 ON CONFLICT ((LOWER(TRIM(name)))) DO UPDATE SET name = categories.name
                 RETURNING id',
                ['name' => $newCategory]
            );
        }
        if ($categoryId === null) {
            return null;
        }
        if (Db::val('SELECT 1 FROM categories WHERE id = :id', ['id' => $categoryId]) === null) {
            throw new HttpException('Data tidak valid', 422, ['category_id' => 'Kategori tidak ditemukan.']);
        }
        return $categoryId;
    }

    public static function destroy(array $params): void
    {
        $n = Db::exec('UPDATE products SET aktif = false, diperbarui_pada = now() WHERE id = :id', ['id' => $params['id']]);
        if ($n === 0) {
            throw new HttpException('Barang tidak ditemukan', 404);
        }
        Http::ok(['product_id' => $params['id'], 'aktif' => false]);
    }

    public static function uploadImage(array $params): void
    {
        $product = Db::one('SELECT id, gambar FROM products WHERE id = :id', ['id' => $params['id']]);
        if ($product === null) {
            throw new HttpException('Barang tidak ditemukan', 404);
        }

        $file = $_FILES['gambar'] ?? null;
        if (!is_array($file)) {
            throw new HttpException('Pilih gambar barang terlebih dahulu', 422);
        }

        $uploadError = $file['error'] ?? UPLOAD_ERR_NO_FILE;
        if ($uploadError !== UPLOAD_ERR_OK) {
            if ($uploadError === UPLOAD_ERR_INI_SIZE || $uploadError === UPLOAD_ERR_FORM_SIZE) {
                throw new HttpException('Ukuran gambar melebihi batas upload server', 413);
            }
            if ($uploadError === UPLOAD_ERR_NO_FILE) {
                throw new HttpException('Pilih gambar barang terlebih dahulu', 422);
            }
            throw new HttpException('Gagal menerima file gambar', 400);
        }

        $tmpPath = $file['tmp_name'] ?? '';
        $size = is_string($tmpPath) && is_file($tmpPath) ? filesize($tmpPath) : false;
        if (!is_string($tmpPath) || $size === false || $size < 1) {
            throw new HttpException('File gambar tidak valid', 422);
        }
        if ($size > 2 * 1024 * 1024) {
            throw new HttpException('Ukuran gambar maksimal 2 MB', 413);
        }

        $image = @getimagesize($tmpPath);
        $mime = is_array($image) ? ($image['mime'] ?? '') : '';
        $extensions = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
        if (!isset($extensions[$mime])) {
            throw new HttpException('Format gambar harus JPG, PNG, atau WebP', 422);
        }
        $width = (int) ($image[0] ?? 0);
        $height = (int) ($image[1] ?? 0);
        if ($width < 1 || $height < 1 || $width * $height > 24000000) {
            throw new HttpException('Dimensi gambar terlalu besar', 422);
        }

        $binary = file_get_contents($tmpPath);
        if ($binary === false || $binary === '') {
            throw new HttpException('File gambar tidak dapat dibaca', 422);
        }

        $filename = bin2hex(random_bytes(16)) . '.' . $extensions[$mime];
        $pid = (int) $params['id'];
        $oldImage = $product['gambar'] ?? null;

        Db::tx(static function () use ($filename, $pid, $mime, $binary, $oldImage): void {
            Db::exec(
                "INSERT INTO product_images (nama_file, id_barang, mime, data)
                 VALUES (:f, :id, :m, decode(:b64, 'base64'))",
                ['f' => $filename, 'id' => $pid, 'm' => $mime, 'b64' => base64_encode($binary)]
            );
            $updated = Db::exec(
                'UPDATE products SET gambar = :gambar, diperbarui_pada = now() WHERE id = :id',
                ['gambar' => $filename, 'id' => $pid]
            );
            if ($updated === 0) {
                throw new HttpException('Barang tidak ditemukan', 404);
            }
            if (is_string($oldImage) && $oldImage !== $filename) {
                Db::exec('DELETE FROM product_images WHERE nama_file = :f', ['f' => $oldImage]);
            }
        });

        if (is_string($oldImage) && preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $oldImage) === 1) {
            $oldPath = dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . 'public'
                . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'products'
                . DIRECTORY_SEPARATOR . $oldImage;
            if (is_file($oldPath)) {
                @unlink($oldPath);
            }
        }

        Http::ok(['product_id' => $params['id'], 'gambar' => $filename]);
    }

    public static function deleteImage(array $params): void
    {
        $product = Db::one('SELECT id, gambar FROM products WHERE id = :id', ['id' => $params['id']]);
        if ($product === null) {
            throw new HttpException('Barang tidak ditemukan', 404);
        }

        $filename = $product['gambar'] ?? null;
        if (!is_string($filename)) {
            Http::ok(['product_id' => $params['id'], 'gambar' => null]);
        }

        $updated = Db::exec(
            'UPDATE products SET gambar = NULL, diperbarui_pada = now()
              WHERE id = :id AND gambar = :gambar',
            ['id' => $params['id'], 'gambar' => $filename]
        );
        if ($updated === 0) {
            throw new HttpException('Gambar barang berubah. Muat ulang data lalu coba lagi.', 409);
        }

        Db::exec('DELETE FROM product_images WHERE nama_file = :f', ['f' => $filename]);

        if (preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $filename)) {
            $path = dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . 'public'
                . DIRECTORY_SEPARATOR . 'uploads'
                . DIRECTORY_SEPARATOR . 'products'
                . DIRECTORY_SEPARATOR . $filename;
            if (is_file($path) && !@unlink($path)) {
                error_log('[product-image] Gagal menghapus gambar: ' . $path);
            }
        }

        Http::ok(['product_id' => $params['id'], 'gambar' => null]);
    }

    public static function adjust(?array $user): void
    {
        $in    = new Input(Http::body());
        $pid   = $in->int('product_id', 1);
        $arah  = $in->enum('arah', ['TAMBAH', 'KURANG']);
        $qty   = $in->int('jumlah', 1, 100000);
        $alasan = $in->str('catatan', 3, 500);
        $in->check();

        $tid = (int) Db::tx(static function () use ($user, $pid, $arah, $qty, $alasan) {

            $stok = Db::val('SELECT stok FROM products WHERE id = :id AND aktif FOR UPDATE', ['id' => $pid]);
            if ($stok === null) {
                throw new HttpException('Barang tidak ditemukan atau nonaktif', 404);
            }
            if ($arah === 'KURANG') {
                $tersedia = (int) Db::val('SELECT tersedia FROM v_stok_barang WHERE product_id = :id', ['id' => $pid]);
                if ($qty > $tersedia) {
                    throw new HttpException(
                        "Jumlah melebihi stok tersedia ($tersedia); sebagian stok sedang tertahan pesanan atau tidak cukup",
                        422
                    );
                }
            }
            return self::postAdjustment($user['id'], $pid, $arah === 'TAMBAH' ? 'ADJ_IN' : 'ADJ_OUT', $qty, $alasan);
        });

        Http::ok(Transactions::find($tid), null, 201);
    }

    private static function postAdjustment(int $staffId, int $productId, string $tipe, int $qty, string $catatan): int
    {
        $tid = (int) Db::val(
            'INSERT INTO transactions (tipe_transaksi, dicatat_oleh, catatan) VALUES (:t, :u, :c) RETURNING id',
            ['t' => $tipe, 'u' => $staffId, 'c' => $catatan]
        );
        Db::exec(
            'INSERT INTO transaction_details (id_transaksi, id_barang, jumlah) VALUES (:t, :p, :j)',
            ['t' => $tid, 'p' => $productId, 'j' => $qty]
        );
        Db::exec(
            "UPDATE transactions SET status = 'COMPLETED', diselesaikan_oleh = :u WHERE id = :t",
            ['u' => $staffId, 't' => $tid]
        );
        return $tid;
    }
}
