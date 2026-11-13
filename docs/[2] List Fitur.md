# List Fitur - Extension QA Linkreator

Tanggal: 13 November 2026
Status: brainstorming, belum final
Target browser: Brave dan Chrome
Konteks: QA manual website Linkreator

---

## 1. Fitur versi pertama

| Fitur | Kegunaan | Contoh saat ngetes |
|---|---|---|
| Stiker identitas halaman | Menampilkan label kecil di pojok: website asli atau staging, versi, dan akun yang sedang login. | Mau lapor bug, langsung ketahuan ini dari staging dan akun seller, bukan buyer. |
| Pencatat error | Menyimpan pesan error yang muncul di balik layar, yang biasanya hanya terlihat lewat DevTools. | Tombol bayar gagal, extension sudah pegang pesan error-nya. |
| Spidol screenshot | Mengambil gambar layar, lalu bisa digambar panah, kotak, tulisan, dan disensor. | Tunjukkan tombol yang salah posisi tanpa perlu menjelaskan panjang. |
| Perekam langkah | Mencatat 50 langkah terakhir: halaman dibuka, tombol diklik, isian diketik. Password disamarkan. | Lupa urutan langkah reproduksi, tinggal lihat catatan. |
| Formulir laporan otomatis | Menyiapkan laporan yang sudah terisi modul, langkah, hasil, environment, dan gambar. | Tidak mulai dari halaman kosong, tinggal lengkapi sedikit lalu copy. |
| Map bukti | Membungkus laporan, gambar, error, dan langkah jadi satu file zip. | Kirim satu file ke developer atau lampirkan ke tiket. |

## 2. Fitur lanjutan

| Fitur | Kegunaan | Contoh saat ngetes |
|---|---|---|
| Ganti akun test | Menyimpan beberapa akun test dan pindah akun dengan satu klik, tanpa login ulang. | Cek checkout sebagai buyer, lalu balik jadi seller tanpa ketik password. |
| Pengisi data palsu | Mengisi form dengan data contoh Indonesia secara otomatis. | Bikin 10 produk dummy tanpa ngarang nama dan nomor WA. |
| Penunjuk elemen | Mode klik satu elemen, lalu extension memberi "alamat" elemen tersebut. | Siapkan automation nanti tanpa cari-cari kode HTML. |
| Daftar ceklis | Daftar hal yang harus dites per modul, dengan status lulus atau gagal. | Regression sebelum release tidak ada yang terlewat. |
| Cermin ukuran layar | Melihat website dalam ukuran HP, tablet, dan laptop tanpa ubah jendela browser. | Cek landing page tetap rapi di layar HP. |

## 3. Tidak dibuat

| Fitur | Alasan |
|---|---|
| Rekaman video terus-menerus | File besar dan berisiko menyimpan data pembeli. |
| Otomatis bayar | Menyentuh uang nyata. |
| Buka semua halaman otomatis | Banyak halaman butuh login, hasilnya menyesatkan. |
| Sistem automation penuh | Itu tugas Playwright, bukan extension. |

## 4. Belum diputuskan

| Hal | Pilihan |
|---|---|
| Tujuan laporan bug | Copy lalu tempel sendiri, atau langsung masuk Google Sheets |
| Format laporan | Mengikuti template yang sudah dipakai tim, perlu contoh |
| Akun test | Daftar persona yang dipakai harian, perlu konfirmasi |
| Akses admin | Perlu izin Cloudflare Access atau tidak diuji |

## 5. Catatan risiko

1. Fitur ganti akun menyimpan tanda login di browser. Hanya boleh untuk akun test, jangan akun produksi.
2. Data pembeli dan nominal uang wajib disensor sebelum screenshot keluar dari komputer.
3. Jangan ada upload otomatis ke server mana pun tanpa persetujuan.
