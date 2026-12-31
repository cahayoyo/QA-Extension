# Fitur apa yang harus ditambahkan ke Screenshot Editor? {#fitur-editor}

Kerjakan **fondasi editing lebih dulu**, lalu tambah **Redact solid, Step marker bernomor, dan Crop non-destruktif**. Zoom/pan 100% menjadi item berikutnya. Semua fitur ini bisa berjalan lokal tanpa backend.

- Label “Free Hand” sebenarnya Select, dan editor belum punya redo atau Delete.
- Pixelasi yang ada sekarang bukan jaminan redaksi untuk password, token, atau data pembeli. [](source:klavity)
- Step marker dan crop sudah menjadi standar editor screenshot modern. [](source:snagit) [](source:sharex)
- Tidak ada fitur yang membutuhkan server, akun, atau dependency UI baru.

@answer scope="Riset 3 subagent · audit codebase v1.4.16 + benchmark vendor · 18 Des 2026"
@meta locale=en style=product
@source notarus title="How to annotate screenshots for bug reports" url=https://notarus.ai/blog/how-to-annotate-screenshots
@source klavity title="How to redact PII and secrets from bug reports" url=https://klavity.in/blog/redact-pii-and-secrets-from-bug-reports
@source snagit title="Snagit: How to edit a screenshot" url=https://www.techsmith.com/tutorial-snagit-how-to-edit-a-screenshot.html
@source sharex title="ShareX Image Editor" url=https://getsharex.com/docs/image-editor.html
@source cleanshot title="CleanShot X: Screenshots" url=https://cleanshot.com/screenshots
@source greenshot title="Greenshot 1.3 release" url=https://getgreenshot.org/2025/07/14/final-release-greenshot-1-3
@source jam title="Jam.dev: Screenshot docs" url=https://jam.dev/docs/screenshot
@source marker title="Marker.io: New annotation tools" url=https://marker.io/blog/new-annotation-tools
@source bird title="Bird Eats Bug: Redact sensitive information" url=https://docs.birdeatsbug.com/latest/reports/redact-sensitive-information.html
@source snipping title="Microsoft: Use Snipping Tool" url=https://support.microsoft.com/en-us/windows/apps/use-snipping-tool-to-capture-screenshots

## Apa kondisi editor sekarang? {#kondisi}

| Area | Sudah ada | Gap utama |
| --- | --- | --- |
| Anotasi | Arrow, Line, Box, Text, pixelasi bernama Blur, Select, warna, size, undo, reset, remove | Redact solid, Step marker, redo, duplicate, nudge, label Select yang benar |
| Gambar | Upload/paste multi-gambar, grid komparasi, drag/resize foto | Crop, zoom/pan, label/hapus/urutkan foto, ekspor selain PNG |
| Alur QA | Copy/download PNG, langkah, console, network, report Markdown | Hasil edit tidak kembali ke Screenshot Evidence/report, konteks tidak ikut di gambar |
| Fondasi | Canvas resolusi native, batas 40 MP | Koordinat pointer bisa meleset karena border, drag tidak di-clamp, Reset/Remove permanen |

## Lima item berikutnya {#lima-item}

| # | Fitur | Prioritas · effort · alasan |
| --- | --- | --- |
| 1 | **Fondasi editing** | {good:Must} · S — Ganti “Free Hand” menjadi **Select**. Tambah redo, Delete/Esc, focus ring, clamp pointer, dan konfirmasi Reset/Remove. |
| 2 | **Redact solid** | {good:Must} · S — Kotak 100% opaque untuk token, password, dan data pembeli. Ganti nama “Blur” menjadi **Pixelate**. [](source:klavity) [](source:cleanshot) |
| 3 | **Step marker** | {good:Must} · S — Badge nomor otomatis. Hapus nomor 2, nomor 3 turun menjadi 2. Cocok dengan langkah report. [](source:snagit) [](source:sharex) [](source:notarus) |
| 4 | **Crop non-destruktif** | {good:Must} · M — Buang area sensitif dan clutter. Undo mengembalikan frame penuh, dan PNG mengikuti area crop. [](source:sharex) [](source:jam) |
| 5 | **Zoom/pan Fit/100%** | {caution:Should} · M — Anotasi presisi di screenshot 1080p/4K. Di 100%, pointer wajib jatuh di piksel yang benar. [](source:greenshot) [](source:sharex) |

Estimasi kasar benchmark: **7–11 hari kerja** untuk satu developer. Angka ini belum diukur di tim MEA.

## Kenapa Redact solid tidak bisa ditunda? {#redact}

@callout id=redact-risk level=warning title="Risiko privasi saat ini"
| Screenshot Linkreator sering memuat email, nomor HP, nominal, dan token. Pixelasi 10× masih turunan data asli. Jangan pakai pixelasi untuk password atau token. Gunakan kotak solid 100% opaque, lalu periksa hasil ekspor di zoom 100%. |
| Riset yang dikutip Notarus menyebut blur 2–4 px bisa dipulihkan 92–100%, sedangkan kotak solid 0%. Angka ini dari sumber sekunder, jadi tetap verifikasi manual. [](source:notarus) |

## Apa yang sebaiknya menyusul? {#should}

| Prioritas | Fitur |
| --- | --- |
| {caution:Should} | Zoom/pan Fit/100%; simpan hasil edit ke Screenshot Evidence/report; label + hapus/urutkan foto; ekspor JPEG/WebP + max width; footer konteks QA |
| {bad:Skip} | Share link/cloud/backend; auto-redact AI/OCR; video/voice/session replay; pen freehand, stiker, filter, template; capture full-page/node/device di editor |

## Bagaimana urutan pengerjaannya? {#roadmap}

@steps id=roadmap-steps
| fondasi | Fase 0 · Fondasi | Perbaiki label Select, redo, shortcut, pointer, dan proteksi Reset/Remove. |
| inti | Fase 1 · Bukti inti | Tambah Redact solid, Step marker, dan Crop non-destruktif. |
| skala | Fase 2 · Skala & alur | Tambah Zoom/pan, simpan ke evidence/report, dan kelola multi-gambar. |
| hardening | Fase 3 · Hardening | Perbaiki aksesibilitas, touch, performa gambar besar, dan tes interaksi. |

## Checklist sebelum rilis fitur {#checklist}

- [ ] Label “Free Hand” sudah menjadi “Select” dan tooltip shortcut terlihat.
- [ ] Redact solid menutup teks sepenuhnya di PNG, dan Pixelate tidak disebut aman untuk token.
- [ ] Step marker menomori ulang setelah hapus dan undo.
- [ ] Crop menghasilkan PNG sesuai area, dan Esc/undo mengembalikan frame penuh.
- [ ] Shortcut tidak aktif saat mengetik di input teks; fokus keyboard terlihat.
