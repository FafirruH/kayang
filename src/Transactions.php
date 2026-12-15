<?php
declare(strict_types=1);

namespace App;

final class Transactions
{
    public const COLS = 'transaction_id, no_faktur, tipe_transaksi, status, tgl_transaksi, expired_at, completed_at,
        customer_id, nama_pelanggan, nama_supplier, dicatat_oleh, jumlah_jenis, jumlah_item, subtotal, total_bayar';

    public static function refreshExpired(): void
    {
        Db::val('SELECT expire_pending()');
    }

    public static function createSale(
        int $staffId,
        array $items,
        ?int $customerId,
        ?string $customerName,
        int $holdHours
    ): int {
        return (int) Db::tx(static function () use ($staffId, $items, $customerId, $customerName, $holdHours): int {
            $id = Db::val(
                "INSERT INTO transactions (
                    tipe_transaksi, id_pelanggan, nama_pelanggan, dicatat_oleh, kedaluwarsa_pada
                 ) VALUES (
                    'OUT', CAST(:customer AS integer), CAST(:name AS text), CAST(:staff AS integer),
                    now() + make_interval(hours => CAST(:hours AS integer))
                 ) RETURNING id",
                [
                    'customer' => $customerId,
                    'name' => $customerName,
                    'staff' => $staffId,
                    'hours' => $holdHours,
                ]
            );
            if (!is_numeric($id) || (int) $id < 1) {
                throw new \RuntimeException('Pembuatan penjualan tidak menghasilkan ID transaksi');
            }

            foreach ($items as $item) {
                Db::exec(
                    'INSERT INTO transaction_details (id_transaksi, id_barang, jumlah, harga_satuan_real)
                     VALUES (:transaction, :product, :quantity, :price)',
                    [
                        'transaction' => (int) $id,
                        'product' => $item['product_id'],
                        'quantity' => $item['jumlah'],
                        'price' => $item['harga'],
                    ]
                );
            }
            return (int) $id;
        });
    }

    public static function items(int $id): array
    {
        return Db::all(
            'SELECT d.id_barang AS product_id, p.kode_barang, p.nama_barang,
                    d.jumlah, d.harga_satuan_real, d.subtotal
               FROM transaction_details d
               JOIN products p ON p.id = d.id_barang
              WHERE d.id_transaksi = :id
              ORDER BY p.nama_barang',
            ['id' => $id]
        );
    }

    public static function find(int $id, ?int $customerId = null): ?array
    {
        $sql  = 'SELECT ' . self::COLS . ' FROM v_transaksi_header WHERE transaction_id = :id';
        $args = ['id' => $id];
        if ($customerId !== null) {
            $sql .= ' AND customer_id = :cid';
            $args['cid'] = $customerId;
        }
        $head = Db::one($sql, $args);
        if ($head === null) {
            return null;
        }
        $extra = Db::one(
            'SELECT metode_bayar, no_referensi, catatan FROM transactions WHERE id = :id',
            ['id' => $id]
        ) ?? [];
        return array_merge($head, $extra, ['items' => self::items($id)]);
    }
}
