# Academic Management System (AMS)

**Academic Management System** adalah platform manajemen akademik sekolah berbasis web yang dirancang untuk menggantikan pengelolaan tugas, pengumpulan pekerjaan, penilaian, dan buku nilai fisik dengan sistem digital yang terstruktur, aman, dan terintegrasi lintas semester.

---

## 1. Apa Saja yang Ada di Website Ini?

Website ini memiliki **3 portal khusus dengan peran, navigasi, dan hak akses berbeda**:

### A. Portal Siswa (`/student/*`)
- **Dashboard (`/student/dashboard`)**: Sapaan sesuai waktu, identitas siswa (NIS, kelas, jurusan, angkatan), ringkasan jumlah tugas, rata-rata akademik, pengumuman sekolah/kelas, dan daftar deadline terdekat.
- **Tugas Saya (`/student/assignments`)**: Melihat tugas per kelas, membaca instruksi, mengunduh lampiran dari guru, menyimpan progres (*In Progress*), mengunggah file jawaban (`PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, JPG, JPEG, PNG` maks 15 MB) atau teks. Status keterlambatan (`Submitted`, `Late Submitted`, `Missing`, `Graded`, `Revision Requested`) dihitung otomatis berdasarkan waktu kumpul dan deadline.
- **Buku Nilai Digital (`/student/grades`)**: Menampilkan tabel nilai tiap mata pelajaran secara otomatis saat tugas dinilai, lengkap dengan rata-rata tertimbang yang adil serta filter semester dan tahun ajaran sebelumnya.
- **Analitik Akademik (`/student/analytics`)**: Menampilkan *Assignment Completion Rate*, *On-Time Submission Rate*, *Academic Average*, *Missing Assignments*, grafik tren nilai, perbandingan antarmapel, kebiasaan pengumpulan, dan *Academic Insights* berbasis data nyata.
- **Prestasi Non-Akademik (`/student/achievements`)**: Mencatat pencapaian lomba, programming, desain, olahraga, organisasi, pelatihan, dan sertifikasi lengkap dengan bukti sertifikat dan status verifikasi sekolah (`Pending`, `Verified`, `Rejected`).
- **Jadwal Sekolah (`/student/schedule`)**: Jadwal pelajaran, ujian, dan kegiatan kelas beserta lokasi ruangan.
- **Riwayat Akademik (`/student/history`)**: Rekam jejak kelas dari tahun ajaran sebelumnya dan arsip nilai lintas semester.
- **Profil Siswa & Profil Guru (`/student/profile`, `/student/teachers/[id]`)**: Mengelola data diri pribadi dan melihat profil guru yang mengajar di kelasnya (siswa lain tidak bisa saling membuka profil).

### B. Portal Guru (`/teacher/*`)
- **Dashboard (`/teacher/dashboard`)**: Ringkasan kelas yang diajar, jumlah siswa, tugas aktif, **Pending Grading**, rata-rata nilai per kelas, serta jadwal mengajar.
- **Manajemen Tugas (`/teacher/assignments`)**: Membuat tugas untuk **satu atau banyak kelas sekaligus**, dengan daftar pengumpulan dan penilaian yang tetap terpisah per kelas.
- **Penilaian & Bulk Grading (`/teacher/submissions`)**: Memeriksa jawaban teks dan file siswa, memberi nilai & feedback, meminta revisi, melakukan **Bulk Grading** dalam satu tabel, serta melihat **Riwayat Perubahan Nilai** (*Grade History*).
- **Buku Nilai Digital (`/teacher/gradebook`)**: Tabel nilai per mata pelajaran dan kelas dengan kolom tugas otomatis, edit nilai langsung di tabel, rata-rata tertimbang siswa & kelas, serta **ekspor ke Excel dan PDF**.
- **Analitik Kelas (`/teacher/analytics`)**: Performa antarkelas, distribusi nilai, analitik per tugas, performa siswa, aktivitas pengajaran, dan *Classroom Insights*.
- **Kelas, Jadwal & Pengumuman (`/teacher/classes`, `/teacher/schedule`, `/teacher/announcements`)**: Melihat daftar siswa dan prestasi mereka, lokasi ruangan mengajar, serta mengirim pengumuman ke kelas yang diajar.

### C. Portal Super Admin (`/admin/*`)
- **Dashboard Super Admin (`/admin/dashboard`)**: Ringkasan siswa aktif, guru aktif, kelas, mapel, jurusan, rata-rata sekolah, kondisi ruangan, tren nilai bulanan, dan perbandingan jurusan/angkatan.
- **Manajemen Siswa (`/admin/students`)**: Siswa tidak mendaftar sendiri—Super Admin membuat akun satuan maupun **impor massal Excel**, otomatis membuat **password sementara unik** per siswa (wajib diganti saat login pertama), mengatur penempatan kelas, mereset password, menonaktifkan, atau mengarsipkan akun tanpa menghapus riwayat nilai.
- **Manajemen Guru (`/admin/teachers`)**: Meninjau pendaftaran mandiri guru berstatus `Pending` (Setujui atau Tolak dengan alasan), serta menetapkan mata pelajaran dan kelas yang diajar.
- **Jurusan & Kelas (`/admin/academics`)**: Mengelola 5 jurusan (**DKV, RPL, MP, AKL, BR**), 3 tingkat (**X, XI, XII**), jumlah rombongan belajar yang fleksibel per jurusan/angkatan, dan mata pelajaran.
- **Tahun Ajaran & Kenaikan Kelas (`/admin/academic-years`)**: Mengelola tahun ajaran dan semester, serta menerapkan kenaikan kelas terstruktur (`X → XI`, `XI → XII`, `XII → Alumni`) lengkap dengan pratinjau dan pengecualian siswa (tidak naik kelas, pindah jurusan/kelas, pindah sekolah) tanpa menghapus riwayat nilai dan kelas sebelumnya.
- **Manajemen & Penjadwalan Ruangan (`/admin/rooms`, `/admin/scheduling`)**: Mengelola seluruh ruangan Lantai 1 (`103–107`), Lantai 2 (`202–207`), Lantai 3 (`301–308`), dan Area Luar (`Panggung, Atas Masjid, Bawah Masjid, Perpustakaan`). Fitur penjadwalan **drag-and-drop interaktif** mendukung Daily View, Weekly View, ketersediaan ruangan, jadwal berulang, pemindahan jadwal, riwayat jadwal, dan **pencegahan konflik otomatis** (satu ruangan tidak bisa dipakai dua kelas sekaligus, dan satu kelas tidak bisa dijadwalkan di dua ruangan bersamaan).
- **Verifikasi Prestasi (`/admin/achievements`)**: Memverifikasi atau menolak pengajuan prestasi non-akademik siswa.
- **Analitik Sekolah & Laporan (`/admin/analytics`, `/admin/reports`)**: Analitik gabungan seluruh sekolah termasuk **Student At-Risk Monitoring** untuk pendampingan awal guru BK, serta laporan akademik multi-filter yang dapat diekspor ke **Excel dan PDF**.
- **Pengumuman, Activity Logs & Pengaturan (`/admin/announcements`, `/admin/activity-logs`, `/admin/settings`)**: Pengumuman tertarget, audit log aktivitas sensitif, serta pengaturan KKM, bobot, dan informasi sekolah.

---

## 2. Keamanan & Kontrol Akses

- **Registrasi Terkontrol**: Siswa tidak dapat mendaftar secara publik. Halaman `/register` hanya untuk pendaftaran mandiri guru dengan status awal `Pending` hingga disetujui Super Admin.
- **Wajib Ganti Password Sementara**: Akun siswa baru menerima password sementara acak yang unik dan otomatis diarahkan ke `/change-password` saat login pertama.
- **Otorisasi Ketat di Server**: Setiap halaman, Server Action, dan API memverifikasi sesi, role (`STUDENT`, `TEACHER`, `SUPER_ADMIN`), dan kepemilikan data di sisi server. Siswa tidak dapat melihat data atau profil siswa lain; guru hanya dapat mengakses kelas dan mapel yang ditugaskan kepadanya.
- **Privasi Data Sensitif**: Password di-hash menggunakan `scrypt` melalui Better Auth. Data sensitif seperti NIK dan catatan konseling BK dibatasi hanya untuk Super Admin.
- **Audit Log**: Perubahan nilai, manajemen akun, promosi kelas, dan perubahan jadwal ruangan tercatat di `ActivityLog`.

---

## 3. Cara Menjalankan Secara Lokal

1. **Instalasi dependensi**:
   ```bash
   npm install
   ```
2. **Salin dan isi environment variables**:
   ```bash
   cp .env.example .env
   ```
   Isi `DATABASE_URL` dengan connection string Neon PostgreSQL Anda dan `BETTER_AUTH_SECRET` minimal 32 karakter acak.
3. **Generate Prisma Client & terapkan skema ke Neon PostgreSQL**:
   ```bash
   npm run db:generate
   npm run db:push
   ```
4. **Jalankan seed data simulasi & akun awal**:
   ```bash
   npm run db:seed
   ```
   Akun simulasi default yang dibuat oleh `prisma/seed.ts`:
   - **Super Admin**: `admin@ams-school.sch.id` / `SuperAdmin123!`
   - **Guru (Active)**: `budi.santoso@ams-school.sch.id` / `Teacher123!`
   - **Siswa (Active)**: `alya.putri@student.ams-school.sch.id` / `Student123!`
5. **Jalankan server development**:
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`.

---

## 4. Deployment ke Vercel & Neon

1. Push proyek ke GitHub (pastikan `.env` tidak ikut ter-commit).
2. Hubungkan repositori ke **Vercel** dan atur environment variables (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, serta opsional `RESEND_API_KEY` dan `BLOB_READ_WRITE_TOKEN` untuk penyimpanan file lampiran).
3. Pastikan skema database sudah diterapkan ke database Neon produksi dan jalankan `npm run db:seed` satu kali untuk membuat akun Super Admin awal serta data jurusan/ruangan sekolah.
