# src/ — struktur namespace (PSR-4)

Namespace `App` terkait 15 file di root (`src/`), masing-masing class satu file.

| Level | Total kelas | File contoh |
|---|---|---|
| `App` | 15 | `Auth.php`, `Db.php`, `Http.php`, `Config.php` |
| `App\Controllers` | 7 | `AuthController.php`, `CatalogController.php`, `OrderController.php` |
| `App\Controllers\Admin` | 7 | `ProductController.php`, `TransactionController.php`, `UserController.php` |
| `App\Controllers\Order` | 1 | `OrderController.php` |
| `App\Controllers\Admin\User` | 1 | `UserController.php` |
| `App\Controllers\Admin\Product` | 1 | `ProductController.php` |
| `App\Controllers\Admin\Transaction` | 1 | `TransactionController.php` |
| `App\Controllers\Admin\Supplier` | 1 | `SupplierController.php` |

## Entry points

- **Vercel**: `GET /api/health` → `src/bootstrap.php` → `Kernel::run()` → Router → Controller
- **Apache/Laragon**: `GET /` → `public/index.php` → yang sama (`Kernel::run()` → Router → Controller)
- `api/config.php` → konfigurasi WhatsApp (diri sendiri, tidak merambat Controller)

## Blokir (tidak digabung)

Kelas berikut sangat sering dirujuk; rename menyebabkan pengerusak 10+ file:

| Kelas | Referensi | File yang terpengaruh |
|---|---|---|
| **Auth** | 4 file lain | AuthController, Kernel, Auth.php sendiri |
| **Http** | 13 file lain | Http.php, semua Controller |
| **Db** | 15 file lain | semua Controller, Kernel |
| **HttpException** | 17 file lain | semua penangan error |
| **Input** | 7 file lain | AuthController, UserController, transaksi & dsb |
| **Router** | 3 file lain | AuthController, Kernel, Transaksi |
| **Transactions** | 5 file lain | Transaksi, Controller Admin |

## Rekomendasi dokumentasi tambahan

Tambah komentar 1 baris di kepala file berikut (tidak mengubah nama):

- `src/Config.php` → `// Runtime config storage (App\Config::load())`
- `src/Http.php` → `// HTTP client & helper (App\Http::cors(), json(), error())`
- `src/Wa.php` → `// WhatsApp utility (orderText, normalizePhone, url)`
- `src/Router.php` → `// Dispatch request ke Controller`
- `src/Kernel.php` → `// Bootstrap Laravel tanpa framework`

Sisa file lainnya sudah jelas fungsinya (Auth mengelola session, Db mengelola query, dll).

---

*Struktur ini mengikuti konvensi PSR-4: folder = namespace. File satu kelas per file.*