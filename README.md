# Penerapan Model Role-Based Access Control (RBAC) pada Web App Berbasis Supabase

Tugas Project Case Study (Perorangan) - Ujian Akhir Semester
**Mata Kuliah:** Keamanan Informasi / Keamanan Sistem Informasi

---

## 🛡️ Deskripsi Proyek
Proyek ini adalah implementasi sistem web dinamis yang aman dengan menerapkan **Role-Based Access Control (RBAC)** menggunakan layanan cloud database **Supabase (PostgreSQL)** di backend dan **Vite + React** di frontend.

Tujuan utama dari proyek ini adalah mendemonstrasikan bagaimana otorisasi dan kontrol akses (RBAC) dapat ditegakkan secara aman langsung di level database cloud (**Database-Level Security**) menggunakan **Row Level Security (RLS)** dan **Database Triggers**, bukan sekadar disembunyikan di antarmuka pengguna (UI) frontend.

Aplikasi ini dilengkapi dengan **Security Sandbox Simulator** yang memungkinkan penguji untuk mencoba melakukan bypass keamanan (seperti privilege escalation dan cross-user data manipulation) dan melihat respon penolakan asli dari mesin database secara real-time.

---

## 🔒 Fitur Keamanan yang Diterapkan
1. **Autentikasi Aman (JWT)**: Menggunakan Supabase Auth untuk registrasi dan login. Token JWT yang ditandatangani secara kriptografis dikirim pada setiap request untuk mengidentifikasi identitas user dan rolenya.
2. **Row Level Security (RLS) PostgreSQL**: Menerapkan kebijakan kontrol akses baris data pada tabel `documents` dan `profiles` sehingga:
   - `Admin`: Memiliki hak penuh CRUD (Create, Read, Update, Delete) pada semua dokumen dan profil.
   - `Moderator`: Hanya memiliki hak Read & Update dokumen untuk moderasi konten (tidak bisa Create/Delete).
   - `User`: Hanya memiliki hak CRUD pada dokumen miliknya sendiri (ditentukan oleh matching `auth.uid() = owner_id`).
3. **Trigger Proteksi Role**: Mencegah serangan eskalasi hak istimewa (*Privilege Escalation*). Trigger database `check_role_change` akan menolak transaksi jika ada pengguna non-admin yang mencoba merubah kolom `role` mereka sendiri di tabel `profiles`.
4. **Immutable Audit Logs**: Setiap kali ada operasi modifikasi dokumen (`INSERT`, `UPDATE`, `DELETE`) atau perubahan wewenang pengguna, database trigger akan secara otomatis mencatat detail aktivitas tersebut ke tabel `audit_logs`. Tabel ini disetel *read-only* oleh admin dan tidak memiliki kebijakan RLS untuk UPDATE/DELETE (tidak bisa dihapus/diubah).

---

## 📂 Struktur Repositori
- `supabase_schema.sql` : Script inisialisasi database PostgreSQL, trigger, dan kebijakan RLS (Row Level Security).
- `src/App.jsx` : Dashboard frontend React, halaman Auth, JWT viewer, dan Security Sandbox Simulator.
- `src/index.css` : Desain antarmuka premium bertema dark-glassmorphism.
- `src/supabase.js` : Konfigurasi client Supabase dengan opsi input kredensial dinamis.

---

## ⚙️ Petunjuk Pemasangan dan Konfigurasi Cloud

### Langkah 1: Setup Database Supabase (Gratis)
1. Buat akun gratis di [Supabase.com](https://supabase.com/).
2. Buat project baru (misal: `RBAC-Security-Demo`).
3. Masuk ke menu **SQL Editor** di sidebar dashboard Supabase Anda.
4. Klik **New Query**, salin seluruh konten dari file [supabase_schema.sql](file:///d:/Keamanan%20Sistem%20Informasi/supabase_schema.sql) di repositori ini, dan tempelkan di SQL Editor tersebut.
5. Klik **Run** untuk mengeksekusi script. Pastikan query berhasil dijalankan tanpa error. Ini akan membuat tabel `profiles`, `documents`, `audit_logs`, trigger functions, dan kebijakan RLS.

### Langkah 2: Setup Kredensial Frontend
Anda dapat menghubungkan frontend dengan database Supabase Anda melalui dua cara:

**Cara A: Melalui UI Web App (Direkomendasikan & Sangat Mudah)**
Saat pertama kali aplikasi dijalankan, akan muncul modal overlay. Anda cukup menyalin URL proyek dan Anon API Key Anda dari menu **Project Settings > API** di Supabase, lalu menempelkannya langsung ke kolom input di web. Kredensial akan disimpan dengan aman di `localStorage` browser Anda.

**Cara B: Menggunakan File `.env`**
Buat file bernama `.env` di root direktori proyek ini dan masukkan variabel berikut:
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

---

## 🚀 Cara Menjalankan Aplikasi Secara Lokal

1. Pastikan Anda telah menginstal [Node.js](https://nodejs.org/).
2. Buka terminal di folder proyek ini dan jalankan perintah untuk menginstal dependensi:
   ```bash
   npm install
   ```
3. Jalankan server pengembangan lokal:
   ```bash
   npm run dev
   ```
4. Buka tautan yang muncul di terminal (biasanya `http://localhost:5173`) di browser Anda.

---

## 🧪 Skenario Pengujian UAS (Demo Guide)

Untuk memudahkan dosen penguji/penilai melakukan verifikasi, aplikasi ini menyediakan tombol **Quick Fill** kredensial akun demo pada halaman login. 

> 💡 **Info Akun Demo (Sandi: password123)**
> - **Admin:** `admin@test.com` (Akses penuh ke semua tab, User Management, & Audit Logs)
> - **Moderator:** `moderator@test.com` (Bisa melihat & mengedit semua dokumen, tidak bisa hapus atau buat baru)
> - **User 1 (Alice):** `user1@test.com` (Hanya bisa CRUD dokumen miliknya sendiri)
> - **User 2 (Bob):** `user2@test.com` (Hanya bisa CRUD dokumen miliknya sendiri)

### Pengujian Keamanan via Sandbox Simulator (Tab "Sandbox Simulator")
Login menggunakan salah satu akun **User (Alice atau Bob)**, masuk ke tab **Sandbox Simulator**, lalu uji beberapa skenario berikut:

1. **Skenario 1 (Ambil Semua Dokumen)**: Menjalankan query membaca semua data. Konsol akan menampilkan data dokumen milik Anda saja. RLS memfilter baris data user lain secara otomatis.
2. **Skenario 2 (Baca Dokumen User Lain)**: Pengujian bypass query eksplisit untuk mencari data user lain. Hasilnya akan dikembalikan kosong (0 baris) karena RLS memblokir pembacaan baris milik user lain.
3. **Skenario 3 (Spoofing ID Pemilik)**: Percobaan menyisipkan dokumen baru namun menaruh UUID user lain sebagai pemilik (`owner_id`). Database akan mendeteksi pelanggaran kebijakan RLS dan mengembalikan pesan error `403 Forbidden` (RLS Policy Violation).
4. **Skenario 4 (Hapus Dokumen User Lain)**: Percobaan menghapus dokumen yang bukan milik Anda. Operasi akan ditolak oleh database.
5. **Skenario 5 (Eskalasi Hak Istimewa - Privilege Escalation)**: Penyerang mencoba mengganti role dirinya sendiri dari `user` menjadi `admin` dengan menembak langsung tabel `profiles`. Database trigger `check_role_change` akan segera membatalkan transaksi dan mengembalikan pengecualian error: *"Only administrators can change user roles."*

---

## 📝 Kesimpulan Analisis Keamanan
Melalui arsitektur ini, terbukti bahwa dengan memanfaatkan fitur bawaan cloud platform gratis seperti **Supabase Row Level Security (RLS)** dan **PostgreSQL Triggers**, pengembang dapat membangun aplikasi web yang sangat aman tanpa biaya sepeser pun. 

Keamanan data tidak lagi bergantung pada validasi frontend yang mudah dimanipulasi (di-bypass lewat inspect element/Postman), melainkan dikunci langsung di server cloud database, menjamin integritas dan kerahasiaan informasi pengguna sesuai dengan prinsip-prinsip utama Keamanan Informasi.
