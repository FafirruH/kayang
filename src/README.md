# Backend `src/`

Backend ini memakai PHP Native dengan PostgreSQL melalui PDO; proyek tidak menggunakan Laravel atau framework backend lain. File PHP mengikuti namespace `App\` dan dimuat oleh autoloader sederhana di `bootstrap.php`.

## Alur request

- Apache/Laragon: `public/index.php`
- Vercel: `api/index.php`
- Keduanya memuat `src/bootstrap.php`, lalu meneruskan request ke `Kernel` dan `Router`.
- Daftar endpoint dan role akses didefinisikan di `routes.php`.
- Controller menangani validasi request, query melalui `Db`, dan respons melalui `Http`.

## Struktur

```text
src/
├── Controllers/
│   ├── Admin/
│   │   ├── ProductController.php
│   │   ├── ReportController.php
│   │   ├── SupplierController.php
│   │   ├── TransactionController.php
│   │   └── UserController.php
│   ├── AuthController.php
│   ├── CatalogController.php
│   ├── ImageController.php
│   └── OrderController.php
├── Auth.php                 # Sesi dan identitas pengguna
├── Config.php               # Konfigurasi runtime
├── Db.php                   # Koneksi PDO dan transaksi database
├── DbSessionHandler.php     # Penyimpanan sesi di PostgreSQL
├── Http.php                 # Request, respons JSON, CORS, dan pagination
├── HttpException.php        # Error HTTP terstruktur
├── Input.php                # Validasi input
├── Kernel.php               # Bootstrap dan dispatch request
├── ProductFilter.php        # Pencarian/filter katalog dan stok
├── RateLimiter.php          # Pembatasan request autentikasi
├── Router.php               # Pencocokan route
├── Transactions.php         # Operasi dan query transaksi
├── Wa.php                   # Format pesan/URL WhatsApp
├── bootstrap.php            # Autoloader dan konfigurasi awal
└── routes.php               # Definisi endpoint dan role akses
```

## Database

Skema PostgreSQL, trigger, fungsi, dan view bootstrap berada di `sql/bengkel.sql`. Migrasi untuk database yang sudah ada berada di `sql/migrations/`. Query aplikasi menggunakan `App\Db`; operasi yang perlu atomik dibungkus dengan `Db::tx()`.

Untuk konfigurasi database dan langkah instalasi, lihat [README proyek](../README.md).
