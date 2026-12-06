# Laporan Audit Manajemen Transaksi & Hak Akses User
**Sistem Informasi Pemesanan & Manajemen Restoran — Warkop Agam Medan**  
**Auditor / Penanggung Jawab:** Gabriel (Kelompok 3 MSBD USU)

---

## Bagian 1: Audit Manajemen Transaksi Database (`ACID & Concurrency Control`)

### 1.1. Di Mana Manajemen Transaksi Sudah Diimplementasikan
Sebelum audit dan perbaikan, transaksi database (`prisma.$transaction` dan `START TRANSACTION` di Stored Procedure) sudah diterapkan pada area inti berikut:
- **Checkout Pelanggan (`src/actions/orders.ts` — `createOrder`):** Membungkus pembuatan sesi meja (`table_sessions`), pengurangan stok, pembuatan `orders`, `order_items`, `order_item_options`, `payments`, update status meja, dan sinkronisasi keranjang (`carts`).
- **Pembayaran Midtrans (`src/actions/payments.ts` — `applyMidtransPaymentUpdate`, `simulatePaymentSuccess`, `simulateStatusUpdate`):** Membungkus pembaruan `payments`, `payment_transactions`, `orders`, `product_stocks`, dan `stock_movements`.
- **Operasional Kasir (`src/app/actions/cashier.ts` — `confirmCashPaymentAction`, `updateOrderStatusCashierAction`, `createPosOrderAction`, `setTableStatusCashierAction`):** Membungkus pelunasan tunai, pembatalan pesanan + rilis stok, pembuatan POS manual, dan pembersihan meja.
- **Operasional Admin (`src/app/actions/admin.ts` — `saveProductAction`, `setDailyStockAction`, `adjustStockAction`, `updateTableAction`, `toggleTableStatusAction`, `regenerateTableQrAction`):** Membungkus mutasi katalog/varian, stok, dan rotasi QR meja.
- **Stored Procedures (`prisma/db_objects_mysql.sql`):** `sp_complete_and_clear_table` dan `sp_rotate_table_qr_token` menggunakan `START TRANSACTION` + `EXIT HANDLER FOR SQLEXCEPTION ROLLBACK`.

### 1.2. Celah & Bug yang Ditemukan Saat Audit (dan Sudah Diperbaiki)
1. **TOCTOU (*Time-of-Check to Time-of-Use*) pada Pembayaran & Pembatalan:**
   - Sebelumnya `confirmCashPaymentAction`, `updateOrderStatusCashierAction`, `cancelPendingOrderAction`, `applyMidtransPaymentUpdate`, dan `simulatePaymentSuccess` membaca `order` & `payment` **di luar** `prisma.$transaction`, baru memulai `$transaction`. Jika dua request datang bersamaan (double-click / webhook + polling Midtrans), keduanya bisa membaca status lama dan mengurangi `reserved_qty` atau mengembalikan stok dua kali.
   - **Perbaikan:** Seluruh pengecekan status dan penguncian baris (`lockOrderForUpdate` / `SELECT ... FOR UPDATE`) dipindahkan ke **dalam** transaksi ACID melalui `runDbTransaction` (`src/lib/db/transaction.ts`).
2. **Kurangnya Pessimistic Row-Level Locking (`FOR UPDATE`) pada Checkout & POS:**
   - `createOrder` dan `createPosOrderAction` sebelumnya membaca `product_stocks` dan `tables` tanpa `FOR UPDATE`. Saat stok tinggal 1 porsi dan 2 pelanggan checkout bersamaan, keduanya berisiko lolos pengecekan.
   - **Perbaikan:** Ditambahkan `lockProductStockForUpdate` dan `lockTableForUpdate` (`SELECT ... FOR UPDATE`) di dalam `createOrder` dan `createPosOrderAction`.
3. **Aksi Admin & Cetak Struk Belum Atomik + Audit Log Terpisah:**
   - `upsertCategoryAction`, `softDeleteCategoryAction`, `restoreCategoryAction`, `softDeleteProductAction`, `restoreProductAction`, `createTableAction`, `updateStoreSettingsAction`, `createStaffAction`, `toggleStaffStatusAction`, `deleteStaffAction`, dan `recordReceiptPrintAction` sebelumnya berjalan tanpa `prisma.$transaction`, dan seluruh `recordAuditLog()` dijalankan di luar transaksi utama.
   - **Perbaikan:** Seluruhnya dibungkus ke dalam `runDbTransaction` + `recordAuditLogInTx` agar mutasi data dan jejak audit bersifat atomik (*all-or-nothing*), serta dilengkapi mekanisme *deadlock retry* (`P2034` / `ER_LOCK_DEADLOCK`) dan level isolasi `RepeatableRead`.
4. **Bug Parameter Stored Procedure `sp_complete_and_clear_table`:**
   - Di `src/app/actions/cashier.ts`, pemanggilan `CALL sp_complete_and_clear_table(?, ?)` sebelumnya mengirim `tbl.id` padahal definisi SP di `prisma/db_objects_mysql.sql` menerima `p_table_number` — dan SP tersebut belum menutup `table_sessions` yang `ACTIVE`.
   - **Perbaikan:** Memperbaiki argumen pemanggilan menjadi `tbl.table_number` dan menambahkan penutupan `table_sessions` di dalam transaksi `sp_complete_and_clear_table`.

---

## Bagian 2: Audit Manajemen Hak Akses User (Database vs Aplikasi)

### 2.1. Hasil Pemeriksaan Awal: Sebagian Besar di Aplikasi, Belum Terhubung Penuh ke Database
Saat diaudit, ditemukan kondisi nyata sebagai berikut:
1. **Di Lapisan Aplikasi (Sudah Berjalan):**
   - Routing edge (`src/proxy.ts` + `src/lib/auth/rbac.ts`) dan Server Actions (`src/lib/auth/session.ts`) mengecek role dari cookie JWT (`ADMIN`, `CASHIER`, `CHEF`, `CUSTOMER`).
   - **Kelemahan yang ditemukan:** `requireRole()` di `session.ts` sebelumnya hanya memercayai isi payload JWT (yang berlaku 7 hari) tanpa mengecek ulang ke tabel `users` di database apakah akun sudah dinonaktifkan, di-soft-delete (`deleted_at`), atau dicabut rolenya.
2. **Di Lapisan Database (Sebelumnya Belum Terhubung Penuh):**
   - `prisma/db_objects_mysql.sql` sudah mendefinisikan `CREATE ROLE` (`warkop_admin_role`, `warkop_cashier_role`, `warkop_chef_role`, `warkop_customer_role`) beserta `GRANT`, namun:
     - Daftar privilege `GRANT` belum lengkap (melewatkan `table_sessions`, `stock_movements`, `carts`, `cart_items`, `order_items`, `audit_logs`, `sp_release_expired_orders`).
     - Belum ada user MySQL (`CREATE USER`) yang diikat ke masing-masing role database tersebut.
     - Aplikasi hanya terhubung sebagai 1 akun superuser (`DATABASE_URL`) dan tidak pernah mengikat `@app_current_user_id` / `@app_current_user_role` di dalam transaksi sehingga trigger audit selalu mencatat `'SYSTEM'`.
     - Stored Procedure sensitif (`sp_adjust_product_stock`, `sp_complete_and_clear_table`, `sp_rotate_table_qr_token`) belum memverifikasi role aktor di level DBMS.

### 2.2. Perbaikan Enforcement Hak Akses di Database & Aplikasi
1. **Verifikasi Hak Akses Live ke Database (`src/lib/db/db-access.ts` & `src/lib/auth/session.ts`):**
   - `requireRole()` sekarang memanggil `verifyLiveUserRoleAccess()` untuk mengecek langsung `users.role`, `users.is_active`, dan `users.deleted_at IS NULL` ke MySQL pada setiap operasi terproteksi.
2. **Dukungan Koneksi Least-Privilege Per Role (`getRoleScopedPrisma`):**
   - Disediakan pemetaan koneksi per role via environment variable opsional (`DATABASE_URL_ADMIN`, `DATABASE_URL_CASHIER`, `DATABASE_URL_CHEF`, `DATABASE_URL_CUSTOMER`) dan didefinisikan akun MySQL (`warkop_admin_app`, `warkop_cashier_app`, `warkop_chef_app`, `warkop_customer_app`) beserta `SET DEFAULT ROLE ALL` di `prisma/db_objects_mysql.sql`.
3. **Database-Level Authorization Guard & Audit Trigger (`prisma/db_objects_mysql.sql`):**
   - Menambahkan prosedur **`sp_assert_actor_authorization(p_actor_id, p_allowed_roles)`** yang mengecek status aktif, `deleted_at`, dan role user langsung di dalam MySQL (mengangkat `SIGNAL SQLSTATE '45000'` bila tidak berwenang) dan menerapkannya di `sp_adjust_product_stock`, `sp_complete_and_clear_table`, serta `sp_rotate_table_qr_token`.
   - Menambahkan trigger **`trg_audit_user_role_or_status_change`** pada tabel `users` untuk merekam perubahan role/status aktif/soft-delete di level DBMS.
   - Mengikat `@app_current_user_id` dan `@app_current_user_role` di dalam koneksi transaksi via `bindActorToTransaction()` (`src/lib/db/transaction.ts`).
