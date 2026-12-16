<?php
declare(strict_types=1);

namespace App;

final class ProductFilter
{

    public static function build(bool $admin): array
    {
        $where = [];
        $args  = [];

        $aktif = $admin ? Http::query('aktif', 'true') : 'true';
        if ($aktif === 'true') {
            $where[] = 'aktif';
        } elseif ($aktif === 'false') {
            $where[] = 'NOT aktif';
        }

        $q = Http::query('q');
        if ($q !== '') {
            $like = '%' . addcslashes($q, '%_\\') . '%';
            $where[] = '(nama_barang ILIKE :q1 OR category_name ILIKE :q2 OR kode_barang ILIKE :q3)';
            $args += ['q1' => $like, 'q2' => $like, 'q3' => $like];
        }

        $jenis = Http::query('jenis');
        if ($jenis !== '' && strtolower($jenis) !== 'semua') {
            $where[] = 'LOWER(TRIM(category_name)) = LOWER(TRIM(:jenis))';
            $args['jenis'] = $jenis;
        }

        $status = $admin ? Http::query('status') : '';
        if ($status !== '') {
            if (!in_array($status, ['Habis', 'Menipis', 'Tersedia'], true)) {
                throw new HttpException('Status stok harus Habis, Menipis, atau Tersedia', 422);
            }
            $where[] = 'status_stok = :status';
            $args['status'] = $status;
        }

        return [$where ? implode(' AND ', $where) : 'TRUE', $args];
    }
}
