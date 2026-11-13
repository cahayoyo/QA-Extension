# Tech Spec Framework - Extension QA Linkreator

Tanggal: 13 November 2026
Status: keputusan awal, belum scaffold
Target browser: Chrome dan Brave

---

## 1. Keputusan

| Hal | Pilihan |
|---|---|
| Bahasa | TypeScript |
| Framework extension | WXT |
| UI panel | HTML, CSS, DOM biasa |
| Framework UI | Tidak ada (tanpa React/Vue) |
| Backend | Tidak ada, semua data lokal |
| Build output | MV3, folder `.output/chrome-mv3` |
| Cara pasang | Load unpacked di `chrome://extensions` atau `brave://extensions` |

---

## 2. Alasan

1. Chrome dan Brave sama-sama Chromium, satu manifest dan satu codebase.
2. WXT menangani manifest, service worker, content script, dan side panel otomatis.
3. Reload otomatis saat development.
4. Output tetap extension MV3 standar, tidak terikat selamanya ke WXT.
5. TypeScript menangkap kesalahan nama field dan struktur data sebelum dijalankan.

---

## 3. Perbandingan opsi

| Opsi | Kelebihan | Kekurangan |
|---|---|---|
| TypeScript + WXT | Paling sedikit koding awal, reload otomatis, dokumentasi bagus | Ada satu dependency build |
| TypeScript + Vite + CRXJS | Lebih eksplisit, konfigurasi terlihat | Setup lebih banyak, plugin tambahan |
| JavaScript murni tanpa build | Nol tooling, langsung load | Tidak ada pemeriksa tipe, susah saat fitur bertambah |

Keputusan: TypeScript + WXT.

---

## 4. Struktur project

```
QA-Extension/
  entrypoints/
    background.ts          otak: penyimpanan, unduhan, koordinasi
    content.ts             mata dan telinga di halaman Linkreator
    page-hook.content.ts   perekam console dan navigasi di dunia halaman
    sidepanel/
      index.html
      main.ts
      style.css
  utils/
    report.ts              susun laporan Markdown
    storage.ts             baca tulis pengaturan
    messaging.ts           tipe pesan antar bagian
  public/
    icon/                  ikon 16, 48, 128
  wxt.config.ts            manifest dan izin
  tsconfig.json
  package.json
```

WXT memakai folder `entrypoints/`. Setiap file di dalamnya menjadi bagian extension. Build output masuk `.output/`.

---

## 5. Pembagian tugas tiap bagian

| Bagian | Tugas | Tidak boleh |
|---|---|---|
| Content script | Baca URL, build ID, akun aktif, console error, langkah pengguna | Menyimpan data permanen |
| Background | Simpan pengaturan, kumpulkan langkah, unduh file | Mengubah DOM halaman |
| Side panel | Form laporan, daftar langkah, anotasi screenshot | Mengakses DOM langsung tanpa pesan |
| Storage | Pengaturan, daftar akun test, template laporan | Menyimpan token tanpa peringatan |

Alur data:

1. Content script menangkap kejadian di halaman.
2. Dikirim ke background lewat pesan.
3. Background menyimpan 50 langkah terakhir di memori.
4. Saat tombol capture ditekan, side panel meminta data.
5. Laporan disusun, file diunduh lewat API downloads.

---

## 6. Izin manifest

| Izin | Alasan |
|---|---|
| `storage` | Simpan pengaturan dan daftar akun test |
| `activeTab` | Ambil screenshot tab aktif saat diminta |
| `sidePanel` | Panel QA di samping browser |
| `webRequest` | Catat request API yang gagal (URL, status, durasi) |

Izin `scripting` dan `downloads` tidak dipakai. Content script didaftarkan lewat manifest, dan unduhan memakai link unduh biasa dari panel.

Host permission dibatasi:

- `https://linkreator.id/*`
- `https://staging.linkreator.id/*`
- `https://api-sebari.linkreator.id/*`

Tidak ada akses ke semua situs. Tidak ada izin `debugger` di v1.

---

## 7. Batasan teknis MV3

1. `webRequest` tidak bisa membaca isi response. v1 hanya mencatat URL, status, dan durasi.
2. Screenshot full page butuh penggabungan scroll atau API debugger. v1 hanya viewport aktif.
3. Console error ditangkap dengan script yang membungkus `console.error` dan `window.onerror`, bukan API browser.
4. Service worker bisa berhenti saat idle. Data penting disimpan di `chrome.storage`, bukan variabel global.
5. Halaman extension tidak boleh memakai inline script (CSP MV3).

Catatan implementasi: untuk menangkap error dari konteks halaman, content script berjalan di dunia terisolasi lalu menyuntik script kecil ke dunia utama. Komunikasi lewat `window.postMessage`. Isi pesan divalidasi sebelum dipakai.

---

## 8. Rencana data lokal

| Data | Lokasi | Masa simpan |
|---|---|---|
| Pengaturan | `chrome.storage.local` | Sampai dihapus |
| Daftar akun test | `chrome.storage.local` | Sampai dihapus |
| Template laporan | `chrome.storage.local` | Sampai dihapus |
| 50 langkah terakhir | `chrome.storage.session` | Hilang saat browser ditutup |
| Screenshot | Memori panel | Hilang setelah diunduh |

Tidak ada data yang dikirim ke server.

---

## 9. Cara menjalankan

1. `npm install`
2. `npm run dev`
3. Buka `chrome://extensions` atau `brave://extensions`
4. Aktifkan Developer mode
5. Load unpacked, pilih `.output/chrome-mv3`
6. Buka `linkreator.id`, klik ikon extension, panel terbuka

---

## 10. Yang sengaja tidak dipakai

| Hal | Alasan |
|---|---|
| React/Vue | Panel hanya beberapa tab dan form |
| Backend atau database | v1 harus jalan tanpa server |
| Playwright | Untuk automation, bukan pendamping QA manual |
| Izin debugger | Terlalu luas untuk v1 |
| Akses semua situs | Tidak perlu dan berisiko |

---

## 11. Belum diputuskan

1. Nama dan versi extension.
2. Apakah laporan cukup copy Markdown atau langsung ke Google Sheets.
3. Format laporan yang dipakai tim.
4. Apakah daftar akun test disimpan terenkripsi atau biasa.
5. Apakah admin diuji lewat extension yang sama.

---

## 12. Risiko

1. WXT menambah satu lapisan build. Kalau bermasalah, output tetap MV3 standar dan bisa dilepas.
2. Penyimpanan tanda login akun test berisiko jika dipakai untuk akun produksi.
3. Izin `webRequest` dan host permission akan muncul sebagai peringatan saat install. Perlu dijelaskan ke pengguna.
4. Perubahan struktur halaman Linkreator bisa mematahkan perekam langkah.
