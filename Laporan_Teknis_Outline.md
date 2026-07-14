# Panduan & Outline Laporan Teknis UAS: Keamanan Informasi
**Judul:** Penerapan Model Role-Based Access Control (RBAC) pada Web App Berbasis Supabase
**Penulis:** [Nama Anda]
**NIM:** [NIM Anda]

Dokumen ini disusun untuk membantu Anda menyusun Laporan Teknis PDF (10–15 halaman) sesuai dengan ketentuan tugas Case Study Keamanan Informasi. Anda dapat menyalin dan mengembangkan poin-poin di bawah ini ke program pengolah kata (seperti Microsoft Word atau Google Docs) lalu mengekspornya menjadi format PDF.

---

## DAFTAR ISI LAPORAN YANG DISARANKAN
1. **BAB I: PENDAHULUAN** (Latar belakang, rumusan masalah, tujuan proyek)
2. **BAB II: ARSITEKTUR CLOUD & DIAGRAM SISTEM** (Topologi cloud, komponen, relasi antar layanan)
3. **BAB III: METODOLOGI & LANGKAH IMPLEMENTASI** (Langkah pendaftaran Supabase & Vercel, setup framework)
4. **BAB IV: KONFIGURASI KEAMANAN SISTEM** (Analisis mendalam autentikasi JWT, RLS policies, PostgreSQL triggers, enkripsi data)
5. **BAB V: PENGUJIAN KEAMANAN & SANDBOX SIMULATOR** (Hasil skenario pengujian penetrasi/sandbox, analisis log audit)
6. **BAB VI: ANALISIS RISIKO & MITIGASI** (Identifikasi ancaman potensial dan solusi penanganannya)
7. **BAB VII: KESIMPULAN & SARAN** (Ringkasan hasil implementasi dan pengembangan ke depan)

---

## BAB I: PENDAHULUAN

### 1.1 Latar Belakang
Perkembangan teknologi cloud computing (PaaS, IaaS, SaaS) telah mendemokratisasi pengembangan aplikasi web, memungkinkan siapa saja melakukan deployment nyata dengan biaya minimum atau memanfaatkan *Free Tier*. Namun, kemudahan ini sering kali mengabaikan faktor keamanan. Banyak pengembang pemula yang hanya menerapkan validasi keamanan di sisi frontend (client-side), yang sangat rentan terhadap teknik bypass (misalnya memodifikasi kode JavaScript lokal, intercept request menggunakan burp suite, atau memicu API secara langsung dengan Postman).

Untuk mengatasi kerentanan tersebut, mekanisme keamanan harus dipindahkan sedekat mungkin dengan data (data-centric security). PostgreSQL di cloud melalui layanan **Supabase** menawarkan fitur **Row Level Security (RLS)** yang memungkinkan kebijakan keamanan didefinisikan langsung di tingkat tabel database. Laporan ini membahas perancangan dan implementasi sistem web dinamis berbasis Role-Based Access Control (RBAC) menggunakan Supabase RLS sebagai pertahanan utama keamanan informasi cloud.

### 1.2 Rumusan Masalah
1. Bagaimana mengimplementasikan otorisasi dinamis (RBAC) yang aman menggunakan database cloud gratis?
2. Bagaimana cara melindungi resource data dari percobaan bypass client-side atau identity theft?
3. Bagaimana cara memantau mutasi data sensitif secara otomatis demi memenuhi aspek akuntabilitas (*non-repudiation*)?

### 1.3 Tujuan
1. Merancang arsitektur cloud aman dengan skema database relational terenkripsi.
2. Mengamankan aplikasi web dari eskalasi hak istimewa (Privilege Escalation) menggunakan database triggers.
3. Membuktikan efektivitas RLS melalui simulator Security Sandbox.

---

## BAB II: ARSITEKTUR CLOUD & DIAGRAM SISTEM

### 2.1 Arsitektur Komponen Cloud
Sistem dirancang menggunakan integrasi dua platform cloud gratis utama:
1. **Frontend Hosting (Vercel / Netlify)**: Men-deploy aplikasi single-page (SPA) berbasis React. Komunikasi data menggunakan HTTPS terenkripsi penuh.
2. **Backend & Database (Supabase Cloud)**: Menyediakan layanan autentikasi (Auth) berbasis JWT, database relasional (PostgreSQL), penyimpanan data terenkripsi, serta framework RLS.

### 2.2 Diagram Aliran Keamanan (Flow Diagram)
Gambarkan diagram alur berikut menggunakan diagram bertipe flowchart atau UML di laporan Anda:

```mermaid
sequenceDiagram
    actor Client as Client Browser (React)
    participant Auth as Supabase Auth (JWT)
    participant DB as PostgreSQL (RLS Engine)
    participant Log as Audit Logs (Immutable)

    Client->>Auth: 1. Login Credentials (Email/Password)
    Auth-->>Client: 2. Return Session + JWT (Signed)
    Client->>DB: 3. Fetch Documents (Include JWT)
    Note over DB: DB evaluates public.get_my_role()
    Note over DB: DB applies RLS Policies
    DB-->>Client: 4. Returns only authorized rows (filtered)
    
    Client->>DB: 5. Attempt Ilegal Update (Privilege Escalation)
    Note over DB: check_role_change trigger fires
    DB-->>Client: 6. Operation Rejected (403 Forbidden)
    Note over DB: Auto write to Audit Logs
    DB->>Log: 7. Store security attempt detail
```

---

## BAB III: METODOLOGI & LANGKAH IMPLEMENTASI

### 3.1 Tools & Kredensial Platform
- **Vite & React (Frontend Framework)**: Dipilih karena performa tinggi, struktur komponen rahasia yang teratur, dan integrasi mudah dengan SDK Supabase.
- **Supabase (BaaS)**: Menyediakan database Postgres instan yang mendukung pembuatan fungsi dan trigger kustom di SQL Editor.
- **Lucide React**: Digunakan untuk ikon-ikon keamanan.

### 3.2 Langkah Inisialisasi
1. Menginisialisasi proyek React menggunakan perintah `npx create-vite` dengan opsi template React JS.
2. Mengonfigurasi client koneksi di berkas `src/supabase.js` untuk mendukung inisialisasi runtime dari antarmuka web, memudahkan pengujian tanpa perlu menyunting file env terus-menerus.
3. Menyusun berkas `supabase_schema.sql` yang berisi query DDL tabel `profiles`, `documents`, dan `audit_logs`.

---

## BAB IV: KONFIGURASI KEAMANAN SISTEM

### 4.1 Autentikasi JWT (JSON Web Token)
Ketika pengguna login, Supabase mengeluarkan JWT yang ditandatangani menggunakan algoritma HMAC-SHA256 dengan kunci rahasia backend. Token ini berisi klaim seperti ID pengguna (`sub`), email, dan masa berlaku token (`exp`). Di database PostgreSQL, Supabase menyediakan fungsi pembantu seperti `auth.uid()` yang membaca identitas pengguna langsung dari klaim token JWT tersebut secara aman.

### 4.2 Analisis RLS (Row Level Security)
RLS membatasi akses baris data pada tabel PostgreSQL. Tanpa RLS, siapa pun yang memiliki kunci API publik anonim dapat melakukan query SELECT/UPDATE/DELETE pada seluruh baris tabel. Dengan RLS aktif, database mengevaluasi setiap query menggunakan kebijakan (Policies) SQL kustom:
- **Tabel `documents`**:
  - Kebijakan SELECT mengevaluasi: `auth.uid() = owner_id OR public.get_my_role() IN ('admin', 'moderator')`
  - Kebijakan INSERT mengevaluasi: `auth.uid() = owner_id AND public.get_my_role() IN ('admin', 'user')`
  Hal ini menjamin integritas data pemilik, mencegah user menaruh UUID orang lain saat melakukan insert.

### 4.3 Database Triggers & Audit Logging
Untuk menjamin akuntabilitas keamanan, diimplementasikan trigger otomatis:
1. `on_auth_user_created`: Terpicu saat baris baru masuk ke skema internal `auth.users` Supabase. Fungsi ini otomatis membuat baris profil di tabel publik `profiles` dengan role default `user` atau menyeleksi admin berdasarkan daftar email khusus (`admin@test.com`).
2. `check_role_change`: Mengamankan data dari eskalasi hak wewenang. Trigger dijalankan `BEFORE UPDATE` pada tabel `profiles`. Jika terdeteksi perubahan role dan pengguna yang melakukan update bukan 'admin', transaksi dibatalkan (`RAISE EXCEPTION`).
3. `on_document_change`: Mencatat riwayat mutasi dokumen ke tabel `audit_logs` secara otomatis termasuk detail nilai lama (*old values*) dan nilai baru (*new values*) dalam format JSONB.

---

## BAB V: PENGUJIAN KEAMANAN & SANDBOX SIMULATOR

Dalam laporan Anda, lampirkan tangkapan layar (screenshot) antarmuka aplikasi, khususnya tab **Sandbox Simulator** yang menunjukkan output konsol berwarna merah dan hijau.

### 5.1 Tabel Hasil Pengujian (UAT Keamanan)

| ID Tes | Skenario Pengujian | Hasil yang Diharapkan | Hasil Riil / Output | Status |
|---|---|---|---|---|
| TC-01 | Login Akun Demo dengan Role Berbeda (Admin, Mod, User) | UI menyesuaikan menu navigasi berdasarkan wewenang masing-masing. | UI berhasil mendeteksi role dari profil database dan menyesuaikan visibilitas tab. | **PASSED** |
| TC-02 | User biasa membaca dokumen (SELECT * FROM documents) | Database hanya mengembalikan baris dokumen milik user bersangkutan (RLS bekerja). | Sukses. Alice hanya melihat dokumen Alice. Bob hanya melihat dokumen Bob. | **PASSED** |
| TC-03 | User biasa mencoba membaca data milik user lain secara eksplisit | PostgreSQL menyaring hasil query dan mengembalikan 0 baris data. | Sukses. Query berhasil dikirim tapi mengembalikan array kosong `[]`. | **PASSED** |
| TC-04 | Percobaan spoofing `owner_id` saat menyisipkan dokumen baru | Database menolak request dengan error `403 Forbidden` / policy violation. | Gagal disisipkan. Menampilkan error: *"new row violates row-level security policy"* | **PASSED** |
| TC-05 | Percobaan eskalasi role (Alice mencoba mengupdate rolenya menjadi admin) | Database menolak operasi karena trigger `check_role_change` mendeteksi pelanggaran. | Transaksi dibatalkan. Menampilkan error Postgres: *"Only administrators can change user roles."* | **PASSED** |
| TC-06 | Menghapus data dokumen milik user lain | Operasi ditolak karena kebijakan RLS DELETE membatasi hak hapus hanya untuk admin atau pemilik asli. | Ditolak oleh database. Dokumen user lain tetap aman. | **PASSED** |

---

## BAB VI: ANALISIS RISIKO & MITIGASI

Analisis risiko disajikan menggunakan kerangka kerja CIA Triad (Confidentiality, Integrity, Availability):

### 6.1 Identifikasi Ancaman Keamanan (Threat Modeling)
1. **Privilege Escalation (Eskalasi Wewenang)**: Pengguna memodifikasi request API secara langsung ke endpoint Supabase untuk mengganti role dari `user` menjadi `admin`.
   - *Dampak:* Tinggi (Kerahasiaan & Integritas hancur).
   - *Mitigasi:* Trigger tingkat database `check_role_change` menolak mutasi kolom role jika dilakukan oleh non-admin.
2. **Access Token Theft (Pencurian Token JWT)**: Penyerang mencuri token JWT dari `localStorage` browser menggunakan serangan Cross-Site Scripting (XSS).
   - *Dampak:* Sedang-Tinggi (Penyerang dapat menyamar sebagai korban).
   - *Mitigasi:* Menyetel masa kedaluwarsa token JWT Supabase sependek mungkin (default 1 jam) dan memaksa koneksi HTTPS SSL penuh di Vercel untuk mencegah sniffing.
3. **Data Tampering (Manipulasi Data)**: Pengguna memanipulasi parameter ID dokumen di browser untuk mengedit data milik orang lain.
   - *Dampak:* Tinggi (Merusak integritas data).
   - *Mitigasi:* Kebijakan RLS UPDATE `auth.uid() = owner_id` memvalidasi kepemilikan dokumen secara ketat di sisi server.

---

## BAB VII: KESIMPULAN & SARAN

### 7.1 Kesimpulan
1. **Kekuatan Database-Level Security**: Implementasi Row Level Security (RLS) di Supabase terbukti sangat tangguh untuk membatasi hak akses data. RLS bertindak sebagai firewall internal database yang tidak dapat dilewati oleh manipulasi client-side.
2. **Penerapan RBAC Berhasil**: Model RBAC dengan 3 tingkatan wewenang (`admin`, `moderator`, `user`) berhasil diintegrasikan secara dinamis dengan UI React dan diuji keandalannya menggunakan Sandbox Simulator.
3. **Audit Log Mandiri**: Penggunaan PostgreSQL Triggers menjamin pencatatan aktivitas yang berintegritas tinggi dan objektif karena berjalan otomatis di balik layar database.

### 7.2 Saran Pengembangan
1. **Multi-Factor Authentication (MFA)**: Menambahkan otentikasi dua faktor untuk login admin guna memitigasi risiko kebocoran sandi.
2. **Penyimpanan Token Aman**: Mengalihkan penyimpanan token JWT dari `localStorage` ke cookie HTTP-only untuk meminimalkan paparan serangan pencurian token XSS.
3. **IP Whitelisting**: Mengonfigurasi firewall Cloudflare di depan Supabase untuk membatasi akses API backend hanya dari domain resmi frontend Vercel.
