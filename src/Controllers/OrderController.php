<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Config;
use App\Db;
use App\Http;
use App\HttpException;
use App\Input;
use App\Transactions;
use App\Wa;

final class OrderController
{

    public static function create(?array $user): void
    {
        $in    = new Input(Http::body());
        $items = Input::items($in->raw('items'), false);

        $id = Transactions::createSale(
            (int) $user['id'],
            $items,
            (int) $user['id'],
            null,
            (int) Config::get('app.hold_hours', 24)
        );

        $order = Transactions::find($id, $user['id']);
        if ($order === null) {
            throw new HttpException('Pesanan tidak dapat dimuat setelah dibuat', 500);
        }
        $order['wa_url'] = Wa::url(
            (string) Config::get('app.wa_number', ''),
            Wa::orderText($order)
        );
        Http::ok($order, null, 201);
    }

    public static function index(?array $user): void
    {
        Transactions::refreshExpired();
        [$page, $per, $off] = Http::paging();

        $total = (int) Db::val(
            "SELECT COUNT(*) FROM v_transaksi_header WHERE customer_id = :cid AND tipe_transaksi = 'OUT'",
            ['cid' => $user['id']]
        );
        $rows = Db::all(
            "SELECT " . Transactions::COLS . "
               FROM v_transaksi_header
              WHERE customer_id = :cid AND tipe_transaksi = 'OUT'
              ORDER BY tgl_transaksi DESC
              LIMIT :lim OFFSET :off",
            ['cid' => $user['id'], 'lim' => $per, 'off' => $off]
        );
        Http::ok($rows, Http::meta($page, $per, $total));
    }

    public static function show(array $params, ?array $user): void
    {
        Transactions::refreshExpired();
        $order = Transactions::find($params['id'], $user['id']);
        if ($order === null) {
            throw new HttpException('Pesanan tidak ditemukan', 404);
        }
        Http::ok($order);
    }

    public static function cancel(array $params, ?array $user): void
    {
        $n = Db::exec(
            "UPDATE transactions
                SET status = 'CANCELLED', catatan = COALESCE(catatan, 'Dibatalkan pelanggan')
              WHERE id = :id AND id_pelanggan = :cid AND tipe_transaksi = 'OUT' AND status = 'PENDING'",
            ['id' => $params['id'], 'cid' => $user['id']]
        );
        if ($n === 0) {
            if (Transactions::find($params['id'], $user['id']) === null) {
                throw new HttpException('Pesanan tidak ditemukan', 404);
            }
            throw new HttpException('Hanya pesanan berstatus PENDING yang dapat dibatalkan', 409);
        }
        Http::ok(Transactions::find($params['id'], $user['id']));
    }
}
