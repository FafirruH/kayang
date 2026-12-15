<?php
declare(strict_types=1);

namespace App;

final class Wa
{
    public const PHONE_PATTERN = '/^(08|62)\d{8,13}$/';

    public static function orderText(array $t): string
    {
        $lines = ['Halo, berikut pesanan Anda di Sumber Lancar:'];
        foreach ($t['items'] as $i) {
            $lines[] = '- ' . $i['nama_barang'] . ' x' . $i['jumlah'];
        }
        $lines[] = 'Total: Rp ' . number_format((int) $t['total_bayar'], 0, ',', '.');
        $lines[] = 'Faktur: ' . $t['no_faktur'];
        return implode("\n", $lines);
    }

    public static function normalizePhone(string $phone): ?string
    {
        $d = preg_replace('/\D+/', '', $phone) ?? '';
        if ($d === '') {
            return null;
        }
        return str_starts_with($d, '0') ? '62' . substr($d, 1) : $d;
    }

    public static function url(string $digits, string $text): string
    {
        return 'https://wa.me/' . $digits . '?text=' . rawurlencode($text);
    }
}
