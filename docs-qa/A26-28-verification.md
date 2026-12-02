# Verifikasi integrasi A26-26 dan A26-28

Tanggal: 2 Desember 2026. Backend A26-26 (`a4fbaf1`) terintegrasi pada branch UI A26-28.

## Hasil pengujian database nyata

Pengujian melalui UI lokal dan API aktual dengan PostgreSQL yang dikonfigurasi pada backend, tanpa mock API:

1. Tambah produk dari UI dengan foto; data dan gambar tersimpan di PostgreSQL.
2. Edit harga dari UI; perubahan tetap tersedia setelah pemuatan ulang.
3. Stok berubah 5 → 8 → 2 → 0 → 5; badge dan filter konsisten dengan Tersedia, Menipis, dan Habis.
4. Lima catatan pergerakan stok sesuai nilai database dan tampil pada riwayat UI.
5. Stok yang sudah berubah ditolak dengan 409; stok negatif dan pecahan ditolak dengan 400, tanpa mengubah stok.
6. Arsipkan dan pulihkan produk dari UI; status tersimpan di database.
7. Hapus produk dari UI; produk dan riwayat terkait terhapus.
8. Dua permintaan tambah produk bersamaan berhasil dengan ID berbeda.
9. Seluruh produk sementara dibersihkan; semua kolom dari 18 produk awal dibandingkan dengan snapshot awal dan tidak berubah.

Tidak ditemukan error JavaScript browser pada pengujian tersebut.

## Pemeriksaan kode dan tampilan

- Backend: `npm run lint` lulus.
- Frontend: `npm run lint` dan `npm run build` lulus.
- Pemeriksaan UI sebelumnya mencakup lebar 320, 390, 768, dan 1440 piksel, kondisi gagal/coba lagi/kosong, navigasi, serta pagination menggunakan mock API.
- Jumlah stok masuk dan penyesuaian memakai kontrol minus/plus yang sama. Fokus kontrol tidak melampaui batasnya.
- Respons pencarian lama diabaikan agar tidak menimpa hasil terbaru; halaman daftar menyesuaikan setelah jumlah halaman berkurang.

## Menjalankan integrasi

Konfigurasi standar tetap backend port 5000 dan frontend `VITE_API_BASE_URL=http://localhost:5000/api/v1`. Salin konfigurasi contoh dan isi koneksi database sesuai lingkungan.

Sesi verifikasi menggunakan backend 5001 dan frontend 5174 untuk menghindari proses lain yang memakai port standar. Halaman produk: `http://127.0.0.1:5174/admin/products`.

Verifikasi ini membuktikan integrasi lokal dengan database nyata; deployment dan pengujian lingkungan produksi tidak termasuk pemeriksaan ini.
