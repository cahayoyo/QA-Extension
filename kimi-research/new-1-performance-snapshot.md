# Riset Area: Page Performance Snapshot & Slow API Correlator

## Ringkasan
Fitur **Page Performance Snapshot & Slow API Correlator** memberi tombol sekali klik di side panel untuk mengaudit performa halaman aktif (Linkreator staging/prod, dan bonusnya Jarvis karena `host_permissions` mencakup keduanya): Core Web Vitals yang terukur di browser user (LCP, CLS, INP sesi ini, FCP), Navigation Timing (TTFB, DOMContentLoaded, Load), aproksimasi blokir main thread dari Long Tasks, beban resource per jenis (JS/CSS/gambar/font/API) & resource terbesar, plus korelasi request API lambat dengan langkah klik pemicu yang sudah terekam di toolkit. Hasilnya berupa ringkasan severity + quick wins konkret dan tombol **Copy Report** (Markdown + HTML) siap tempel ke Jarvis. Semuanya berjalan lokal di browser via `browser.scripting.executeScript` (`world: 'MAIN'`) + IndexedDB network log yang sudah ada — **tanpa dependency baru, tanpa permission manifest baru, tanpa server/CDN eksternal**. Rekomendasi: **Build MVP (M)** dengan pelabelan metrik yang jujur (field session, bukan skor lab Lighthouse).

## Masalah & Pengguna
- **Pengguna utama:** QA Linkreator staging & production yang menguji checkout/pembayaran VA DOKU, halaman produk, dan dashboard; QA/CS yang memeriksa laporan user "halaman lemot / tombol Bayar lama merespons"; developer yang menerima tiket Jarvis.
- **Masalah hari ini:** keluhan performa sering berhenti di kalimat "checkout lemot". Untuk membuktikan, QA harus pindah ke Chrome DevTools (Performance / Lighthouse / Network), lalu mencocokkan manual kapan ia mengklik tombol dengan request API mana yang lambat/gagal. Lighthouse juga menjalankan simulasi throttled tersendiri, bukan kondisi sesi login staging QA yang sebenarnya, dan hasilnya tidak otomatis terhubung ke steps recorder MEA Toolkit.
- **Keunggulan toolkit yang sudah ada:** steps (`StepEvent.at` dalam epoch ms), grouping API per langkah (`groupNetwork`), dan network log di IndexedDB sudah ada. Fondasi ini memungkinkan kalimat bukti yang jauh lebih tajam daripada audit generik: *"Setelah klik 'Pesan Sekarang', `POST /v1/cart` berjalan 1,8 dtk lalu balas 500, sementara hero image 1,2 MB menahan LCP di 4,8 dtk"* — sejalan dengan prinsip PRODUCT.md (*One cockpit*, *Evidence first*, *Live session, not mock*).

## Cara Kerja & UX
1. **Titik masuk (entry):** tombol baru **Performance** di baris aksi bawah side panel tepat di bawah baris `IT Tools` / `Screenshot Editor` (atau disandingkan dengan `HTML Viewer` pada baris `.actions.center` di `index.html` ~baris 1814–1874). Ikon baru `i-gauge` (speedometer) ditambahkan ke sprite SVG yang sudah ada.
2. **Overlay halaman penuh di side panel (bukan modal kecil & bukan tab baru):** mengikuti pola persis IT Tools/Bookmarks (`<section id="performance-page" class="performance-page" hidden>` di luar `<main>` / sebelum `#console-page`, posisi `fixed`, `z-index: 40`, di bawah header sticky). Tombol Back `#performance-back` muncul di header (`.hdr-back` seperti `#it-tools-back`), didaftarkan ke `PAGE_OVERLAYS()`, `syncPageInert()`, `closeTopLayer()`, `syncPageTop()`, dan `body.performance-open { overflow: hidden }` agar Escape, fokus keyboard, dan scroll latar bekerja konsisten.
3. **Dua mode pengukuran (jujur soal timing):**
   - **Snapshot Sekarang** (default, <0,5 dtk): injeksi fungsi collector mandiri ke halaman via `browser.scripting.executeScript({ target: { tabId }, world: 'MAIN', func: collectPagePerf })`. Membaca buffer `PerformanceObserver` (`buffered: true`) + `getEntriesByType('navigation'|'resource')` apa adanya. Menampilkan badge kondisi: misalnya `"Data sejak load awal • tab sempat disembunyikan / sudah ada interaksi"`.
   - **Reload & Ukur** (tombol sekunder untuk angka load bersih): `browser.tabs.reload(tabId)` → polling `browser.tabs.get(tabId)` sampai `status === 'complete'` (tidak butuh permission `webNavigation` maupun `tabs`) → tunggu settle ~3 detik tanpa klik user → jalankan collector. Menampilkan `"Fresh reload • diukur pada kondisi jaringan/CPU lokal tanpa throttle"`. Panggil juga `performance.setResourceTimingBufferSize(2000)` dari halaman setelah load agar pengukuran berikutnya tidak cepat terpotong batas default 250 entri.
4. **Alur data saat tombol diklik:**
   - Cari tab target yang sedang dilihat (utamakan tab aktif yang cocok `linkreator.id` / `staging.linkreator.id` / `jarvis.smarketing.id`, fallback `captureTabId` dengan pola `background.ts` — jangan diam-diam mengukur tab Linkreator lain kalau user sedang di tab lain tanpa label jelas; tampilkan URL tab yang diukur di header overlay).
   - Ambil raw snapshot JSON ringkas dari MAIN world (hanya agregat + top 15 API + top 10 resource terbesar + info LCP/CLS — **bukan ribuan entry mentah**, agar pesan serialisasi kecil dan cepat).
   - Ambil data pelengkap yang sudah ada lewat message background yang sama seperti `askAiAboutBug`: `qa:capture` (`steps`, `page.user`) dan `qa:network-list` (`listNetwork(tabId)` dari IndexedDB).
   - Normalisasi waktu ke epoch ms: collector menyertakan `performance.timeOrigin`; waktu mulai resource = `Math.round(timeOrigin + entry.startTime)` sehingga bisa dicocokkan langsung dengan `StepEvent.at` dan `NetworkLogEntry.at`.
   - Korelasi API (`initiatorType === 'fetch' || 'xmlhttprequest'`, plus path `/api/` atau host `api-sebari.*`): cocokkan dengan `NetworkLogEntry` dalam toleransi ±3 detik + URL/method yang sama untuk memperkaya `status`/`error` (utamakan `responseStatus` dari Resource Timing bila >0; fallback status log). Tentukan **langkah pemicu**: langkah terakhir sebelum `startTime` request (menggunakan `steps` dari `qa:capture`, atau `groupNetwork` untuk kelompok langkah). Tandai API lambat `>1.000 ms` (threshold dapat diubah chip `>1 dtk` / `>2 dtk` / `Gagal saja`).
   - Bentuk status gambar LCP: cocokkan `lcp.url` dengan resource entry gambar untuk menampilkan ukuran hero (`transferSize`/`encodedBodySize` bila tersedia, atau `n/a`).
5. **Isi hasil di panel:** kartu metrik berkode warna sesuai ambang web.dev, strip Navigation Timing, daftar API lambat + langkah pemicu, rincian bobot resource per jenis + daftar file terbesar, kartu Quick Wins berurutan dampak (aturan heuristik deterministik di `utils/performance.ts`), serta catatan batasan yang transparan.
6. **Copy Report (ke Jarvis):** tombol primer `Copy Report` memakai ulang `copyRichText` (`sidepanel/main.ts`) + `clipboardText`/`clipboardHtml` (`utils/clipboard.ts`) sehingga paste ke editor tiket Jarvis membawa format teks/HTML rapi. Semua URL, query, pesan error, dan potongan pesan wajib melewati `redactSecrets()` (`utils/bug-context.ts`) sebelum masuk Markdown. Tidak menyertakan isi cookie/Authorization/body mentah — hanya path URL (query ter-redact), status, durasi, dan label langkah.

## Contoh Nyata
**Skenario:** QA menguji halaman checkout produk digital di staging menjelang promo. User mengeluh setelah memilih produk lalu menekan **Pesan Sekarang**, status pembayaran VA DOKU tidak muncul dan halaman terasa tersendat. QA membuka side panel → klik **Performance** → **Reload & Ukur** (atau Snapshot setelah mereproduksi klik). Data mentah yang terkumpul (contoh realistis):
- `PerformanceNavigationTiming` (fresh reload): `responseStart` = 620 ms, `domContentLoadedEventEnd` = 2.900 ms, `loadEventEnd` = 6.400 ms.
- `largest-contentful-paint` terakhir: `startTime` 4.800 ms (`renderTime` 4.800), `url` = `https://staging.linkreator.id/assets/hero-checkout.png`, elemen `img.hero-banner`. Resource entry-nya: `transferSize` = 1.257.600 B (**1,20 MB**), `duration` = 3.100 ms.
- `layout-shift` (tanpa `hadRecentInput`): total sesi jendela terbesar = **0,14**; shift terbesar 0,11 di `t=2.350 ms`, sumber `div.promo-banner` (tinggi berubah dari 0 ke 64 px setelah gambar promo selesai dimuat).
- `event` (`interactionId > 0`): 3 interaksi terukur sejak load; durasi terburuk **340 ms** saat klik tombol `"Pesan Sekarang"` (`interactionId` sama dengan task berat 310 ms).
- `longtask`: 6 entri (180, 240, 310, 150, 190, 310 ms). Estimasi blocking = Σ(durasi − 50) = **1.080 ms (1,08 dtk)**.
- Resource timing: 64 entri (buffer belum penuh); 55 punya ukuran terekspos (total transfer terukur **4,37 MB**), 9 file gambar/font cross-origin (`no-cors` tanpa TAO) bernilai `0` → dilabeli `n/a`, tidak dihitung 0 KB ke total. Rincian terukur: JS **1,90 MB** (12 file; terbesar `/assets/main-8f3c21.js` 842 KB transfer / 2,4 MB decoded, `/assets/vendor-d9a1.js` 610 KB), Gambar **1,60 MB** (termasuk hero 1,20 MB), Font **210 KB**, CSS **184 KB**, API/fetch **420 KB**, lainnya **~66 KB**.
- Network log (`state.logs` aktif) & Resource Timing (`responseStatus` Chrome 109+), dikorelasikan dengan `steps`:
  1. `GET https://api-sebari.staging.linkreator.id/v1/products?category=digital` — 2.410 ms, status 200, response 38 KB (`encodedBodySize` karena lolos CORS; `transferSize` & `responseStart` = 0 karena server tanpa `Timing-Allow-Origin`). Pemicu: `Click <button> "Produk Digital"` (14:02:11).
  2. `POST https://api-sebari.staging.linkreator.id/v1/cart` — 1.820 ms, status **500**, response 1,1 KB. Pesan dari `responseBody` (sudah di-redact & dipotong 120 karakter): `{"message":"Cart item variant is no longer available"}`. Pemicu: `Click <button> "Pesan Sekarang"` (14:02:19). Console error bersamaan: `Failed to load resource: the server responded with a status of 500`.
  3. `GET https://api-sebari.staging.linkreator.id/v1/payment/channels?access_token=eyJhbGciOi...` — 1.640 ms, status 200, response 6,4 KB. Pemicu: `Click <button> "Lanjut ke Pembayaran"` (14:02:26). **Yang di-redact:** token query `access_token` menjadi `[REDACTED]`; token Authorization & cookie memang tidak pernah dibawa ke laporan.

**Yang tampil di panel (ringkas):**
- Kartu 2×2: `LCP 4,8 dtk` (badge `Poor` merah) · `CLS 0,14` (badge `Perlu Perbaikan` kuning) · `INP 340 md` (badge `Perlu Perbaikan` kuning, sublabel `3 interaksi terukur`) · `FCP 2,1 dtk` (kuning). Strip bawah: `TTFB 620 md • DCL 2,9 dtk • Load 6,4 dtk` dan `Main thread: ~1,08 dtk terblokir (6 long task >50 md — estimasi)`.
- `API Lambat / Gagal (3)`: 3 kartu baris berisi durasi merah (`2,41 dtk`, `1,82 dtk`), pill status (`200` hijau, `500` merah), path pendek, baris kedua `↳ Klik "Produk Digital" • 14:02:11` (dst.), dan baris ketiga khusus baris 500: pesan error backend berbahasa Inggris tersebut.
- `Quick Wins (4)` dengan badge severity:
  - `TINGGI` — Gambar hero LCP 1,2 MB PNG: ubah ke WebP/AVIF + resize sesuai tampilan & `fetchpriority="high"` (potensi memangkas LCP ~2 dtk).
  - `TINGGI` — `POST /v1/cart` 500 setelah 1,8 dtk: cek validasi stok/varian di backend staging; tampilkan pesan stok habis tanpa menunggu request 500 lama.
  - `SEDANG` — CLS 0,14 dari `div.promo-banner`: tetapkan `min-height`/rasio placeholder agar banner tidak mendorong tombol Bayar.
  - `SEDANG` — Bundle JS awal 1,9 MB & 6 long task: split chunk checkout (`main` 842 KB + `vendor` 610 KB), lazy-load komponen non-kritis, paralelkan fetch produk & channel pembayaran.

**Output Markdown yang di-copy ke Jarvis (isi clipboard setelah `redactSecrets`):**

````markdown
**Audit Performa — Checkout lambat & POST /v1/cart 500 saat Pesan Sekarang**

**Halaman & Kondisi Ukur**
- URL: https://staging.linkreator.id/checkout/lnk-produk-ai?ref=dashboard
- Environment: Staging · Device: Desktop · Viewport: 1440 × 900 · Browser: Google Chrome 157
- Mode: Fresh reload + reproduksi klik (tanpa throttle CPU/jaringan; sesi browser nyata) · 23 Des 2026 14:03 WIB

**Core Web Vitals & Timing (field, sesi ini)**
- LCP: 🔴 4,80 dtk (Poor) — img.hero-banner (/assets/hero-checkout.png, 1,20 MB)
- CLS: 🟡 0,14 (Perlu Perbaikan) — sumber utama div.promo-banner
- INP: 🟡 340 md (Perlu Perbaikan — terburuk dari 3 interaksi terukur sesi ini; klik "Pesan Sekarang")
- FCP: 🟡 2,10 dtk (Perlu Perbaikan) · TTFB: 620 md · DOMContentLoaded: 2,90 dtk · Load: 6,40 dtk
- Main thread blocking: ~1,08 dtk dari 6 long task >50 md (estimasi Long Task API, bukan TBT Lighthouse)

**API Lambat (>1 dtk) & Langkah Pemicu**
1. GET https://api-sebari.staging.linkreator.id/v1/products?category=digital -> 200 (2,41 dtk, resp 38 KB)
   - Dipicu setelah: Click <button> "Produk Digital" (14:02:11)
2. POST https://api-sebari.staging.linkreator.id/v1/cart -> 500 (1,82 dtk, resp 1,1 KB)
   - Dipicu setelah: Click <button> "Pesan Sekarang" (14:02:19)
   - Respon: {"message":"Cart item variant is no longer available"}
   - Console: Failed to load resource: the server responded with a status of 500
3. GET https://api-sebari.staging.linkreator.id/v1/payment/channels?access_token=[REDACTED] -> 200 (1,64 dtk, resp 6,4 KB)
   - Dipicu setelah: Click <button> "Lanjut ke Pembayaran" (14:02:26)

**Beban Resource**
- Total terukur: 4,37 MB dari 55 resource (9 resource cross-origin ukurannya tidak diekspos CORS/TAO)
- JS: 1,90 MB (terbesar main-8f3c21.js 842 KB, vendor-d9a1.js 610 KB) · Gambar: 1,60 MB terukur (hero 1,20 MB)
- Font: 210 KB · CSS: 184 KB · API/XHR: 420 KB terukur

**Temuan & Quick Wins**
1. [TINGGI] Optimasi hero LCP 1,20 MB PNG -> WebP/AVIF, ukuran tepat, fetchpriority="high".
2. [TINGGI] Perbaiki POST /v1/cart 500 (1,82 dtk): "Cart item variant is no longer available" — validasi varian/stok sebelum checkout & beri umpan balik cepat.
3. [SEDANG] Tahan tinggi placeholder div.promo-banner untuk menurunkan CLS 0,14 ke <=0,1.
4. [SEDANG] Code-split bundle checkout (JS 1,90 MB) & kurangi long task main thread (~1,08 dtk).

**Catatan**
- Diukur di sesi browser QA asli, bukan skor lab Lighthouse. Nilai sensitif (token, cookie, header auth) sudah disensor.
````

## Gambaran UI untuk Mockup
**Wireframe (lebar side panel ~380–420 px, dark theme):**

```text
┌──────────────────────────────────────────────────────────────┐
│ [←]  MEA |  Performance                        [Stg badge]   │  ← header sticky + #performance-back
├──────────────────────────────────────────────────────────────┤
│ staging.linkreator.id/checkout/lnk-produk-ai                 │
│ 🟣 Staging  •  Fresh reload 14:03 WIB • tanpa throttle        │
│ ┌───────────────────────────┐ ┌────────────────────────────┐ │
│ │ ⚡ Snapshot Sekarang      │ │ ↻ Reload & Ukur (primary)  │ │
│ └───────────────────────────┘ └────────────────────────────┘ │
│ Status: 2 Masalah Tinggi • 2 Perlu Perbaikan                  │
│ ┌─────────────────────────┐ ┌─────────────────────────────┐ │
│ │ LCP            [POOR]🔴 │ │ CLS         [PERLU PERB.]🟡 │ │
│ │ 4,80 dtk                │ │ 0,14                        │ │
│ │ img.hero-banner         │ │ div.promo-banner            │ │
│ └─────────────────────────┘ └─────────────────────────────┘ │
│ ┌─────────────────────────┐ ┌─────────────────────────────┐ │
│ │ INP    [PERLU PERB.]🟡  │ │ FCP         [PERLU PERB.]🟡 │ │
│ │ 340 md                  │ │ 2,10 dtk                    │ │
│ │ 3 interaksi terukur     │ │ First Contentful Paint      │ │
│ └─────────────────────────┘ └─────────────────────────────┘ │
│ TTFB 620md · DCL 2,9dtk · Load 6,4dtk                         │
│ ⏱ Main thread terblokir: ~1,08 dtk (6 long task >50md, est.) │
│ ─────────────────────────────────────────────────────────── │
│ API Lambat & Pemicu (3)        chip: [>1 dtk▾] [Gagal saja]   │
│ ┌──────────────────────────────────────────────────────────┐ │
│ │ 🔴 1,82 dtk  POST /v1/cart              [500]            │ │
│ │ ↳ Klik "Pesan Sekarang" • 14:02:19                       │ │
│ │ 💬 "Cart item variant is no longer available"            │ │
│ ├──────────────────────────────────────────────────────────┤ │
│ │ 🟠 2,41 dtk  GET /v1/products?category=…   [200]         │ │
│ │ ↳ Klik "Produk Digital" • 14:02:11                       │ │
│ ├──────────────────────────────────────────────────────────┤ │
│ │ 🟠 1,64 dtk  GET /v1/payment/channels      [200]         │ │
│ │ ↳ Klik "Lanjut ke Pembayaran" • token disensor           │ │
│ └──────────────────────────────────────────────────────────┘ │
│ ⓘ Log IndexedDB aktif • 3 request cocok dengan network log   │
│ ─────────────────────────────────────────────────────────── │
│ Beban Resource — 4,37 MB terukur (55 file)                   │
│ [██████████ JS 1,9M][████ Img 1,6M][██ Font][█ CSS][API 420K]│
│ ▸ Terbesar: hero-checkout.png 1,20 MB · main-8f3c21.js 842 KB│
│ 9 resource cross-origin: ukuran tidak diekspos (CORS/TAO)    │
│ ─────────────────────────────────────────────────────────── │
│ Quick Wins (4)                                               │
│ [TINGGI] Hero 1,2 MB PNG → WebP/AVIF + fetchpriority="high"  │
│ [TINGGI] POST /v1/cart 500 (1,8 dtk) — cek stok/varian       │
│ [SEDANG] Placeholder tinggi div.promo-banner (CLS 0,14)      │
│ [SEDANG] Split bundle JS 1,9 MB (main 842 KB)                │
│ ▸ Cara baca & batasan pengukuran (details, default tertutup) │
│ ┌────────────────────────────┐ ┌──────────────────────────┐ │
│ │ Copy Report (primary, full)│ │ Buka Console             │ │
│ └────────────────────────────┘ └──────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

**Deskripsi visual untuk mockup:**
- Gaya mengikuti `style.css` side panel yang ada: latar `--bg: #080b13` dengan gradien radial ungu lembut, kartu `--card: #141a29` / `--card-deep: #111726`, garis batas `--line: #252d43`, sudut membulat ~10–12 px, font `Inter` 12 px dengan angka metrik besar 20–22 px tebal (`font-weight: 700–800`) dan detail teknis dalam `--mono` (ui-monospace/Cascadia Code).
- Aksen merek tetap ungu `--accent: #a78bfa` (tombol primer `Reload & Ukur` dan `Copy Report` mengikuti kelas `.primary` yang sudah ada). Warna severity memakai hijau `--ok: #4ade80` (Good), kuning/amber `#fbbf24` (Needs Improvement / durasi 1–2 dtk / badge SEDANG), merah `--danger: #f87171` (Poor / HTTP 5xx / durasi >2 dtk / badge TINGGI), dengan latar tint transparan ~12–14% dan teks cerah agar kontras terjaga.
- Ambang warna kartu mengikuti web.dev: LCP hijau ≤2,5 dtk / kuning ≤4,0 dtk / merah >4,0 dtk; CLS hijau ≤0,10 / kuning ≤0,25 / merah >0,25; INP hijau ≤200 md / kuning ≤500 md / merah >500 md; FCP hijau ≤1,8 dtk / kuning ≤3,0 dtk / merah >3,0 dtk. INP yang belum punya sampel ditampilkan abu `--muted: #98a2b8` dengan nilai `—` dan sublabel `Klik halaman lalu tekan Snapshot untuk mengukur INP` (bukan hijau palsu).
- Kartu API menggunakan daftar baris (bukan tabel 6 kolom) supaya muat di lebar 360–400 px tanpa scroll horizontal; URL panjang dipotong ellipsis dengan `title` tooltip berisi URL lengkap yang sudah di-redact. Baris pemicu memakai warna `--muted` dan ikon panah kecil `↳`, plus indikator sumber kecil (`Log + Timing` vs `Timing saja` bila `state.logs` sedang mati — disertai hint `"Nyalakan Start di Console untuk melihat payload & request non-fetch"`).
- Kondisi loading: tombol `Reload & Ukur` berubah menjadi spinner + teks bertahap `Memuat ulang tab…` → `Menunggu halaman stabil (3 dtk)…`; kondisi error (misal tab `chrome://extensions` atau halaman tidak mendukung injeksi) tampil dalam banner `.hint.error` ramah seperti pesan `qa:screenshot`: `"Buka halaman Linkreator staging/prod atau Jarvis dulu."`

## Reuse Kode yang Ada (file paths)
- `entrypoints/sidepanel/index.html` & `entrypoints/sidepanel/main.ts`:
  - Pola tombol & halaman overlay IT Tools: `#open-it-tools` (index.html:1815), `#it-tools-back` (index.html:241), `#it-tools-page` (index.html:1983); `PAGE_OVERLAYS()` (main.ts:528), `syncPageInert()` (539), `closeTopLayer()` (559), `showItTools()` (4119). Tambahkan `performancePage` ke semua titik itu.
  - Pola overlay header & fokus: `showConsole()`/`showBookmarks()` (main.ts:3975, 4080-an) untuk menjaga `scrollY` dan fokus kembali ke tombol pembuka saat ditutup.
  - Pengambilan data sesi yang sudah terbukti di `askAiAboutBug()` (main.ts:1960–1997): kirim `qa:capture` (`CaptureResponse` → `CaptureData.steps` & `page`) dan `qa:network-list` (`NetworkListResponse` → `listNetwork`). Ini pola persis yang harus dipakai ulang untuk mengambil steps & network log dari sidepanel tanpa menulis message type baru.
  - `copyRichText()` (main.ts:4384) dan `utils/clipboard.ts` (`clipboardText`, `clipboardHtml`) untuk Copy Report ke editor kaya teks Jarvis.
  - `browser.scripting.executeScript` sudah dipakai di `previewOpen`/`injectPreview` (main.ts:3919–3935) — izin `scripting` dan `activeTab` + `<all_urls>` di `wxt.config.ts` sudah mencukupi.
- `utils/network-log.ts` & `entrypoints/background.ts`:
  - `NetworkLogEntry` (`utils/types.ts:127`: `method`, `url`, `status`, `durationMs`, `type`, `error`, `requestBody`, `responseBody`, `at`) disimpan di IndexedDB `qa-network` (bukan `storage.session` yang dibatasi 10 MB) — aman untuk sesi panjang.
  - **Batas penting yang ditemukan di kode:** `background.ts` hanya menyimpan network ke IndexedDB saat `state.logs === true` (blok `case 'qa:http'` baris 1588 dan `webRequest.onCompleted` baris 2046), dan `webRequest` dibatasi `API_FILTER` (baris 124–131: hanya `/api/*` Linkreator & `api-sebari.*` — **tidak mencakup `jarvis.smarketing.id`**). Karena itu korelasi harus memakai Resource Timing sebagai sumber utama API (selalu ada, termasuk saat log mati & di Jarvis) dan IndexedDB sebagai pengaya (status, body, error).
  - Perbedaan definisi durasi: di `page-hook.content.ts:140–151`, `durationMs` fetch dihitung setelah `await response.clone().text()` (sudah termasuk unduh & baca body); di `webRequest` (`background.ts:2052`) `durationMs` adalah selisih `Date.now()` saat `onCompleted`. Gunakan `PerformanceResourceTiming.duration` sebagai acuan waktu browser utama agar konsisten dengan tabel Resource Timing.
- `utils/network-groups.ts`: `groupNetwork(steps, network)` memetakan API ke langkah user terakhir — konsep & logika cursor-nya dapat dipakai ulang/diadopsi untuk mencocokkan epoch ms request dengan `StepEvent.at`.
- `utils/bug-context.ts`: **`redactSecrets(value)` langsung pakai ulang** (sudah menguji mask `Authorization: Bearer`, `Cookie`, `access_token`/`refresh_token`/`api_key`/`password` JSON & query param — lihat `tests/bug-context.test.ts`). `buildBugContext` sendiri tidak dipakai ulang karena dipotong untuk prompt AI (maks 10 error/body 600 karakter), bukan laporan performa.
- `utils/report.ts`: konvensi format `buildMarkdown` (`**Judul**`, baris `- `, daftar bernomor) diikuti agar hasil paste ke Jarvis konsisten dengan tiket bug toolkit. Tidak perlu mengubah `ReportForm`/`buildMarkdown` — buat builder Markdown khusus performa di util baru.
- `wxt.config.ts`: permissions `scripting`, `activeTab`, `storage`, `unlimitedStorage` dan `host_permissions` (`<all_urls>`, `https://linkreator.id/*`, `https://staging.linkreator.id/*`, `https://jarvis.smarketing.id/*`) sudah lengkap — **tidak ada perubahan manifest**.
- Yang **tidak** dipakai untuk pengambilan data: `utils/html-viewer.ts` dan `entrypoints/html-viewer/main.ts` hanya viewer/formatter HTML yang ditempel user (tidak menangkap DOM halaman aktif) — jangan disangka sumber DOM snapshot. Editor gambar (`entrypoints/editor/main.ts` alat `redact`/`blur`) juga tidak dibutuhkan di MVP performa.

## Implementasi & Effort
1. **Kolektor halaman (MAIN world, zero-dep):**
   - Fungsi `collectPagePerf()` di file terpisah (misal `entrypoints/sidepanel/performance-collector.ts`) yang dipanggil via `browser.scripting.executeScript({ target: { tabId }, world: 'MAIN', func: collectPagePerf })`.
   - **Gotcha penting:** `executeScript({ func })` mengirim `Function.prototype.toString()` ke halaman — fungsi **tidak boleh menutup (closure) variabel/import di luar badannya**. Seluruh helper kecil (observer wrapper, selector pendek, konversi byte) ditulis di dalam fungsi, menerima satu objek opsi plain JSON, dan mengembalikan objek plain JSON (tanpa `Element`, `Map`, atau referensi DOM).
   - Di dalam `world: 'MAIN'`: cek `PerformanceObserver.supportedEntryTypes` sebelum mendaftarkan tipe (`paint`, `largest-contentful-paint`, `layout-shift`, `event` dengan `durationThreshold: 16`, `longtask`, `navigation`, `resource`), selalu pakai `{ type, buffered: true }`, bungkus tiap observer dalam `try/catch` dan panggil `observer.disconnect()` segera setelah `takeRecords()`/snapshot selesai (tidak meninggalkan listener berjalan di halaman). Baca `performance.getEntriesByType('navigation')[0]` dan `getEntriesByType('resource')`. Untuk LCP ambil kandidat terakhir dengan nilai `renderTime || loadTime || startTime`; CLS pakai rumus session window (`hadRecentInput === false`, gap <1.000 ms, durasi window ≤5.000 ms, ambil window maksimum — bukan menjumlah semua shift mentah); INP ambil durasi terbesar per `interactionId > 0` lalu nilai terburuk sesi + jumlah interaksi. Untuk ukuran resource ekspor `transferSize`, `encodedBodySize`, `decodedBodySize`, `responseStatus`, `contentType`, `initiatorType`, `duration`, `startTime`, `responseEnd`, serta flag `sizeKnown` (`transferSize > 0 || encodedBodySize > 0`); potong query string sensitif nanti di sisi pure util (biarkan collector kirim URL asli hanya lewat memori ekstensi, sanitasi di pure util sebelum render/copy). Keluarkan agregat + maksimal 30 API teratas (urut durasi) & 15 resource terbesar agar payload ringkas.
   - Kenapa `world: 'MAIN'` dan bukan hanya isolated content script (`content.ts`): timeline `performance` memang berbagi dokumen di Chromium, tetapi `PerformanceObserver` untuk metrik rendering/interaksi (`largest-contentful-paint`, `layout-shift`, `event`) di isolated world content script terkenal tidak konsisten/kosong, sedangkan di MAIN world terjamin mengikuti siklus render dokumen. Repo sudah membuktikan `world: 'MAIN'` berjalan di Linkreator via `page-hook.content.ts` (`world: 'MAIN'`, `runAt: 'document_start'`). `browser.scripting.executeScript` dengan `world: 'MAIN'` juga tidak terhalang CSP `script-src` halaman (berbeda dengan menyuntik tag `<script>` inline seperti fallback `page-hook.content.ts` yang bisa gagal CSP). Collector tidak mengakses `browser.*` sama sekali — aman.
2. **Pure logic & Markdown (`utils/performance.ts`):**
   - Tipe `RawPerfSnapshot`, `PerfMetricStatus` (`'good'|'ni'|'poor'|'na'`), `SlowApiItem`, `ResourceBreakdown`, `QuickWin`, `PerfReport`.
   - Fungsi murni: `evaluateMetrics(raw)` (ambang web.dev + format), `summarizeResources(entries, pageUrl)` (kelompokkan JS/CSS/image/font/api/other, total terukur & hitung `unknownSizeCount` — tidak pernah menjumlahkan ukuran `0` cross-origin sebagai ukuran nyata tanpa label), `correlateApis(resources, networkLog, steps, opts)` (filter fetch/xhr/api, cocokkan log ±3 dtk via metode+URL, cari step terakhir `at <= requestAt` atau dalam window ±3 dtk, sanitasi URL & pesan dengan `redactSecrets`), `buildQuickWins(...)` (aturan deterministik: LCP gambar besar → TINGGI; API status >=500 → TINGGI; CLS >0,1 dengan sumber jelas → SEDANG/TINGGI sesuai skor; bundle JS >1 MB → SEDANG; TTFB >800 ms → SEDANG; request API berurutan serial lambat → SEDANG), `buildPerformanceMarkdown(report)` dan helper `formatMs`/`formatBytes` (koma desimal gaya Indonesia untuk md/detik bila perlu, konsisten antara UI & laporan).
3. **UI & state sidepanel:** tambah blok `<section id="performance-page">` + tombol entry + `i-gauge` di `index.html`, style di `style.css` (mengikuti `.it-tools-page`, `.it-card`, `.status-*`), logika state & render di `sidepanel/main.ts` (atau modul `entrypoints/sidepanel/performance.ts` yang di-import `main.ts` untuk menghindari `main.ts` yang sudah ~5.100 baris makin membengkak — modul terpisah disarankan dengan meneruskan callback `copyRichText`, `showConsole`, dan fungsi `sendMessage`). Simpan hasil snapshot terakhir hanya di memori panel (bukan `storage.local` agar tidak menambah jejak data halaman di disk).
4. **Tests:** file baru `tests/performance.test.ts` memakai `node:assert/strict` seperti `tests/bug-context.test.ts` (Node v24 di environment mengeksekusi `.ts` langsung; tambahkan `&& node tests/performance.test.ts` ke script `test` di `package.json`). Uji: threshold warna batas persis (2.500 ms vs 2.501 ms, CLS 0,1 vs 0,25), session window CLS (pisah window >1 dtk), pengabaian `hadRecentInput`, cross-origin `sizeKnown=false` tidak menggelembungkan total MB, korelasi API ke step yang benar & beda log ±3 dtk, dan **uji kebocoran** `redactSecrets` pada URL/token/body 500 sebelum masuk Markdown. Opsional uji smoke `collectPagePerf` lewat fixture HTML lokal tidak wajib di `npm test` (karena butuh browser; cukup uji pure functions di Node).
5. **Estimasi Effort:** **M** (~3–4 hari kerja / 24–30 jam total: pure utils + unit tests 1 hari; collector MAIN world + mode Snapshot/Reload & Ukur 0,75 hari; overlay UI + wireframe polish + edge states 1–1,25 hari; QA manual di Linkreator staging checkout & Jarvis 0,5 hari). Versi S minimal (~1–1,5 hari) bisa dibuat bila memangkas `Reload & Ukur` dan quick wins otomatis, tapi tanpa mode reload angka timing pada SPA sering membingungkan QA — tidak direkomendasikan sebagai rilis pertama.

## Risiko & Batasan
- **Bukan skor Lighthouse lab:** angka diukur pada sesi nyata (jaringan kantor/staging, CPU laptop QA, cache browser apa adanya) tanpa throttling CPU/jaringan. Tidak ada skor 0–100 ala Lighthouse — tampilkan status per metrik (Good/Perlu Perbaikan/Poor) agar tidak dianggap skor lab. Untuk membandingkan sebelum/sesudah, QA harus memakai mode `Reload & Ukur` di kondisi yang sama.
- **SPA route changes (`pushState`):** Linkreator melakukan navigasi SPA (lihat hook `pushState`/`replaceState` di `page-hook.content.ts:298–307`). Navigation Timing dan LCP yang di-buffer berasal dari **full document load terakhir**, bukan perpindahan route SPA. Mitigasi: deteksi `steps` `kind === 'route'` atau perubahan URL setelah `timeOrigin` → tampilkan banner kuning `"Data berasal dari load awal dokumen, bukan pindah halaman SPA. Gunakan Reload & Ukur untuk mengukur halaman ini."`
- **INP & LCP setelah interaksi:** LCP berhenti diperbarui saat user pertama kali scroll/klik; INP hanya ada jika ada interaksi (`interactionId > 0`). Snapshot instan tanpa klik akan menampilkan INP `—` (jelaskan alasannya, jangan mengganti INP dengan TBT). Interaksi user selama pengukuran manual membuat LCP berhenti lebih awal — beri label `"LCP kandidat terakhir sebelum interaksi"`.
- **Cross-origin Resource Timing (terverifikasi MDN & header server):**
  - Tanpa header `Timing-Allow-Origin` (TAO), `requestStart`, `responseStart`, DNS/connect dan `transferSize` bernilai `0` (curl ke `https://api-sebari.staging.linkreator.id/` tidak mengembalikan header TAO). Akibatnya breakdown TTFB per-fase (DNS/TLS/connect) tidak tersedia untuk API cross-origin — tampilkan hanya `duration` total di sisi browser dan jangan mengarang TTFB server.
  - Untuk `<img>`/font cross-origin `no-cors` tanpa CORS, `encodedBodySize` dan `responseStatus` juga `0` (MDN terbaru: ukuran body & `responseStatus` bergantung pada lolos CORS; `transferSize` bergantung pada TAO + CORS). Jadi ukuran gambar CDN pihak ketiga bisa `n/a`. Solusi jujur: tampilkan total `"terukur dari X dari Y file"` dan sebut jumlah `n/a`. (Opsi lanjutan non-MVP: baca `Content-Length` lewat `fetch` HEAD dari background yang punya `<all_urls>`, tapi itu menambah beban jaringan & ukurannya bisa beda bila terkompresi — sengaja tidak dimasukkan MVP.)
  - Sebaliknya untuk `fetch` CORS ke `api-sebari.*`, `encodedBodySize` dan `responseStatus` (Chrome ≥109) tetap tersedia — cukup untuk tabel API.
- **Buffer resource 250:** default browser hanya menyimpan 250 resource terakhir. Pada SPA berat buffer bisa penuh. Deteksi `resourceCount >= 250` dan tampilkan catatan `"Buffer resource timing penuh (250); sebagian file awal mungkin tidak terlihat"` + jalankan `performance.setResourceTimingBufferSize(2000)` agar aman pada pengukuran berikutnya.
- **Status jaringan non-fetch & log mati:** Resource Timing hanya mencatat request yang lewat mekanisme resource loader browser (beacon/form POST khusus atau request di luar window buffer bisa tidak muncul). Status HTTP dari `responseStatus` mengembalikan `0` bila CORS gagal / opaque / network error — bila network log IndexedDB punya entri status asli (0 + `error` seperti `net::ERR_FAILED`), prioritaskan info error log untuk menandai gagal jaringan.
- **Privasi & data lokal (Product Principle #4):** tidak ada data yang dikirim keluar browser; Copy Report hanya menulis clipboard atas aksi eksplisit user. Risiko kebocoran terbesar justru saat QA menempelkan laporan ke Jarvis: URL query (`access_token`, `signature`), URL path yang memuat nomor HP/VA, atau pesan error yang memuat email/nomor rekening. Mitigasi wajib: `redactSecrets()` pada semua string yang tampil di preview & Markdown (sama seperti preview pra-copy yang sudah dipakai laporan bug), batasi panjang pesan error (misal 160 karakter), dan jangan ikutkan header Cookie/Authorization maupun body mentah penuh.
- **MV3 & batas halaman:** `executeScript` gagal pada `chrome://`, Chrome Web Store, halaman PDF internal, atau tab yang sedang crash/discarded — tangkap dan tampilkan pesan jelas. Pada `jarvis.smarketing.id` fitur snapshot Resource Timing tetap jalan karena `host_permissions` mencakupnya, tetapi korelasi `network-log` IndexedDB kosong (page-hook dan `API_FILTER` memang tidak memasang hook di Jarvis) — UI harus menulis sumber `"Resource Timing"` saja tanpa error.

## Skor & Rekomendasi
- **Impact (dampak):** **7/10** — mempercepat QA menyediakan bukti objektif untuk bug lemot/checkout lambat/gagal bayar DOKU-VA dan memangkas bolak-balik DevTools; menggabungkan Web Vitals + ukuran hero + langkah klik pemicu API dalam satu tiket Jarvis adalah nilai unik yang tidak dimiliki ekstensi rekorder generik. Tidak 9–10 karena audit performa lebih jarang dilakukan dibanding reproduksi bug fungsional harian, dan angka field tanpa throttle perlu diedukasi ke tim.
- **Effort (biaya):** **4/10** (ukuran **M**) — nol dependency baru, nol permission baru, pola overlay & message fetching sudah ada contoh persis di repo, pure logic mudah diuji dengan `npm test` berbasis Node assert; bagian tersulit hanya kehati-hatian metrik Web Vitals & pelabelan cross-origin yang semuanya bisa dikunci lewat pure function + unit test.
- **Priority:** **P2 — Build (MVP ukuran M, batch berikutnya setelah perbaikan inti QA).** Prioritas value-vs-cost bagus (rasio impact/effort ≈ 1,75) karena fondasi terbesar (`steps`, IndexedDB network log, `groupNetwork`, `redactSecrets`, overlay side panel, `copyRichText`, `scripting` MAIN world) sudah tersedia di repo.
- **Scope MVP yang disarankan (agar tetap ramping):** tombol Performance + overlay halaman, `Snapshot Sekarang` & `Reload & Ukur`, kartu LCP/CLS/INP/FCP + TTFB/DCL/Load + estimasi Long Task berlabel jujur, daftar API lambat/gagal dengan langkah pemicu (Resource Timing utama + IndexedDB pengaya), ringkasan resource & top file terbesar, quick wins berbasis aturan tetap (bukan AI, agar instan & gratis), Copy Report Markdown ter-redact, serta `tests/performance.test.ts`. **Ditunda di luar MVP:** waterfall Gantt interaktif penuh, trace CPU profil Chrome DevTools, pengukuran jaringan/CPU throttled ala lab, auto-attach gambar heatmap ke tiket Jarvis, dan pemanggilan AI untuk menulis analisis.
