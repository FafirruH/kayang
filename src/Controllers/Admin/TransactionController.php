<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Config;
use App\Db;
use App\Http;
use App\HttpException;
use App\Input;
use App\Transactions;
use App\Wa;

final class TransactionController
{
    private const TIPE = ['IN', 'OUT', 'ADJ_IN', 'ADJ_OUT'];
    private const STATUS = ['PENDING', 'COMPLETED', 'CANCELLED', 'EXPIRED'];

    public static function index(): void
    {
        Transactions::refreshExpired();
        [$page, $per, $off] = Http::paging();

        $where = [];
        $args  = [];

        $tipe = Http::query('tipe');
        if ($tipe !== '') {
            if (!in_array($tipe, self::TIPE, true)) {
                throw new HttpException('Tipe transaksi tidak valid', 422);
            }
            $where[] = 'tipe_transaksi = :tipe';
            $args['tipe'] = $tipe;
        }
        $status = Http::query('status');
        if ($status !== '') {
            if (!in_array($status, self::STATUS, true)) {
                throw new HttpException('Status tidak valid', 422);
            }
            $where[] = 'status = :status';
            $args['status'] = $status;
        }
        $q = Http::query('q');
        if ($q !== '') {
            $like = '%' . addcslashes($q, '%_\\') . '%';
            $where[] = '(no_faktur ILIKE :q1 OR nama_pelanggan ILIKE :q2 OR nama_supplier ILIKE :q3)';
            $args += ['q1' => $like, 'q2' => $like, 'q3' => $like];
        }
        foreach (['from' => '>= CAST(:from AS date)', 'to' => '< CAST(:to AS date) + 1'] as $k => $cond) {
            $d = Http::query($k);
            if ($d !== '') {
                if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) {
                    throw new HttpException("Parameter $k harus berformat YYYY-MM-DD", 422);
                }
                $where[] = "tgl_transaksi $cond";
                $args[$k] = $d;
            }
        }
        $w = $where ? implode(' AND ', $where) : 'TRUE';

        $total = (int) Db::val("SELECT COUNT(*) FROM v_transaksi_header WHERE $w", $args);
        $rows  = Db::all(
            'SELECT ' . Transactions::COLS . " FROM v_transaksi_header WHERE $w
              ORDER BY tgl_transaksi DESC LIMIT :lim OFFSET :off",
            $args + ['lim' => $per, 'off' => $off]
        );
        Http::ok($rows, Http::meta($page, $per, $total));
    }

    public static function show(array $params): void
    {
        Transactions::refreshExpired();
        $t = Transactions::find($params['id']);
        if ($t === null) {
            throw new HttpException('Transaksi tidak ditemukan', 404);
        }
        Http::ok($t);
    }

    public static function createSale(?array $user): void
    {
        $in   = new Input(Http::body());
        $cust = $in->int('customer_id', 1, 2000000000, false);
        $nama = $in->str('nama_pelanggan', 2, 100, false);
        $jam  = $in->int('jam_tahan', 1, 168, false) ?? (int) Config::get('app.hold_hours', 24);
        if (($cust === null) === ($nama === null)) {
            $in->error('customer_id', 'Isi salah satu: customer_id (pelanggan terdaftar) atau nama_pelanggan (pembeli umum)');
        }
        $in->check();
        $items = Input::items($in->raw('items'), true);

        if ($cust !== null) {
            $ok = Db::val("SELECT 1 FROM users WHERE id = :id AND peran = 'CUSTOMER' AND aktif", ['id' => $cust]);
            if ($ok === null) {
                throw new HttpException('Data tidak valid', 422, ['customer_id' => 'Pelanggan tidak ditemukan']);
            }
        }

        $id = Transactions::createSale((int) $user['id'], $items, $cust, $nama, $jam);
        $transaction = Transactions::find($id);
        if ($transaction === null) {
            throw new HttpException('Penjualan tidak dapat dimuat setelah dibuat', 500);
        }
        Http::ok($transaction, null, 201);
    }

    public static function createPurchase(?array $user): void
    {
        $in  = new Input(Http::body());
        $sup = $in->int('supplier_id', 1);
        $ref = $in->str('no_referensi', 1, 50, false);
        $cat = $in->str('catatan', 1, 500, false);
        $updateDefaultPrice = $in->bool('update_harga_beli_default') ?? false;
        $in->check();
        $items = Input::items($in->raw('items'), true);
        usort($items, static fn(array $a, array $b): int => $a['product_id'] <=> $b['product_id']);

        if (Db::val('SELECT 1 FROM suppliers WHERE id = :id AND aktif', ['id' => $sup]) === null) {
            throw new HttpException('Data tidak valid', 422, ['supplier_id' => 'Supplier tidak ditemukan']);
        }

        $id = (int) Db::tx(static function () use ($user, $sup, $ref, $cat, $items, $updateDefaultPrice) {
            $id = (int) Db::val(
                "INSERT INTO transactions (
                    tipe_transaksi, id_supplier, dicatat_oleh, no_referensi, catatan, update_harga_beli_default
                 ) VALUES ('IN', :s, :u, :r, :c, :update_default) RETURNING id",
                [
                    's' => $sup,
                    'u' => $user['id'],
                    'r' => $ref,
                    'c' => $cat,
                    'update_default' => Db::bool($updateDefaultPrice),
                ]
            );
            foreach ($items as $i) {
                Db::exec(
                    'INSERT INTO transaction_details (id_transaksi, id_barang, jumlah, harga_satuan_real)
                     VALUES (:t, :p, :j, :h)',
                    ['t' => $id, 'p' => $i['product_id'], 'j' => $i['jumlah'], 'h' => $i['harga']]
                );
            }
            return $id;
        });
        Http::ok(Transactions::find($id), null, 201);
    }

    public static function updateStatus(array $params, ?array $user): void
    {
        $in      = new Input(Http::body());
        $status  = $in->enum('status', ['COMPLETED', 'CANCELLED']);
        $metode  = $in->enum('metode_bayar', ['TUNAI', 'TRANSFER', 'QRIS'], false);
        $catatan = $in->str('catatan', 1, 500, false);
        $in->check();

        $t = Db::one('SELECT tipe_transaksi, status FROM transactions WHERE id = :id', ['id' => $params['id']]);
        if ($t === null) {
            throw new HttpException('Transaksi tidak ditemukan', 404);
        }
        if ($t['status'] !== 'PENDING') {
            throw new HttpException('Transaksi sudah ' . $t['status'] . ' dan tidak bisa diubah lagi', 409);
        }
        if ($status === 'COMPLETED' && in_array($t['tipe_transaksi'], ['IN', 'OUT'], true) && $metode === null) {
            throw new HttpException('Data tidak valid', 422, ['metode_bayar' => 'Wajib diisi saat transaksi diselesaikan']);
        }

        $n = Db::exec(
            "UPDATE transactions
                SET status       = :s,
                    metode_bayar = COALESCE(CAST(:m AS varchar), metode_bayar),
                    catatan      = COALESCE(CAST(:c AS text), catatan),
                    diselesaikan_oleh = CAST(:actor AS integer)
              WHERE id = :id AND status = 'PENDING'",
            ['s' => $status, 'm' => $metode, 'c' => $catatan,
             'actor' => $status === 'COMPLETED' ? $user['id'] : null, 'id' => $params['id']]
        );
        if ($n === 0) {
            throw new HttpException('Status transaksi baru saja berubah, muat ulang data', 409);
        }
        Http::ok(Transactions::find($params['id']));
    }

    public static function whatsapp(array $params): void
    {
        $t = Transactions::find($params['id']);
        if ($t === null) {
            throw new HttpException('Transaksi tidak ditemukan', 404);
        }
        if ($t['tipe_transaksi'] !== 'OUT') {
            throw new HttpException('Hanya tersedia untuk transaksi penjualan', 422);
        }
        $phone = Db::val(
            'SELECT u.no_telepon FROM transactions t JOIN users u ON u.id = t.id_pelanggan WHERE t.id = :id',
            ['id' => $params['id']]
        );
        $text   = Wa::orderText($t);
        $digits = $phone !== null ? Wa::normalizePhone((string) $phone) : null;
        Http::ok(['text' => $text, 'url' => $digits !== null ? Wa::url($digits, $text) : null]);
    }
}
