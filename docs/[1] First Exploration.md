# First Exploration - Linkreator.id

Tanggal: 13 November 2026
Target: https://linkreator.id
Tujuan: memetakan produk sebelum merancang extension QA untuk Brave/Chrome.
Metode: HTTP header, fetch halaman publik, `_buildManifest.js`, JS chunk `_app`, probe route.

---

## 1. Ringkasan

Linkreator adalah platform website builder + toko online untuk seller Indonesia. Seller bisa membuat landing page, creator link (link bio), dan menjual berbagai tipe produk. Pembeli membuka toko lewat subdomain.

Kesan utama untuk QA:

- Aplikasi besar: 100+ route, terdiri dari marketing, dashboard seller, admin, dan toko publik.
- Hampir semua halaman dashboard butuh login (redirect 307 ke `/auth`).
- `data-testid` sangat minim, jadi automation/selector tidak bisa bergantung padanya.
- Auth token disimpan di `localStorage`, bukan cookie httpOnly.
- Ada staging dan source map yang bisa diakses publik.

---

## 2. Stack dan infrastruktur

| Item | Temuan |
|---|---|
| Framework | Next.js Pages Router (`_next/static`, `__NEXT_DATA__`, buildId) |
| Build ID produksi | `54-VAVDjQL8ls-NH4rkp-` |
| Styling | Tailwind CSS (utility class) |
| Hosting | Cloudflare (header `server: cloudflare`, `CF-RAY ...-SIN`) |
| Asset | DigitalOcean Spaces `linkreator-production.sgp1.digitaloceanspaces.com` |
| API | `https://api-sebari.linkreator.id`, plus base URL terpisah di chunk: `BASE_URL_API_LINKREATOR` dan `BASE_URL_API_SEBARI` |
| Payment | Durianpay (`js.durianpay.id`) |
| Error monitoring | Honeybadger (`js.honeybadger.io`) |
| Admin | Dilindungi Cloudflare Access (`komunitasmea.cloudflareaccess.com`) |
| Blog | `blog.linkreator.id` (terpisah) |

### Environment

| Host | Status | Catatan |
|---|---|---|
| `linkreator.id` | 200 | Produksi |
| `staging.linkreator.id` | 200 | Build ID berbeda: `fuCfOaTLdc09oHDr4MgEO` |
| `dev.linkreator.id` | 404 | Tidak ditemukan |
| `api.linkreator.id` | 404 | API bukan di host ini |
| `app.linkreator.id` | 404 | Tidak ditemukan |

`/robots.txt` dan `/sitemap.xml` mengembalikan halaman 404, bukan file konfigurasi.

Halaman 404 memakai asset dari `bucket-storybook.smarketing.id`. Ini mengindikasikan halaman error berasal dari deployment/aplikasi lain. Perlu dikonfirmasi ke tim, bukan bug yang bisa dipastikan dari luar.

---

## 3. Autentikasi

- Halaman: `/auth` dengan dua tab, Masuk dan Daftar.
- Field login: `email`, `password`.
- Field daftar: `name`, `email`, `phone`, `password`.
- Ada tombol "Masuk dengan Akun MEA" (kemungkinan SSO internal).
- Ada alur OTP/2FA di API: `/auth/request-otp`, `/auth/verify-otp`, `/login/2fa/send-otp`, `/login/2fa/verify`, `/2fa/enable`, `/2fa/disable`.
- Reset password: `/reset-password`.
- Sesi disimpan di `localStorage` dengan key `token` dan `userData`.
- Route dashboard yang diakses tanpa sesi akan redirect ke `/auth`.

Implikasi QA: ganti akun bisa dilakukan tanpa login ulang hanya dengan menukar nilai `localStorage`, selama token masih valid.

---

## 4. Peta route

Diambil dari `_buildManifest.js` produksi (bukan tebakan).

### 4.1 Marketing dan publik

- `/`
- `/features/product/digital`
- `/features/product/physical`
- `/features/product/event`
- `/features/product/course`
- `/features/product/appointment`
- `/features/product/donation`
- `/features/website/link-bio`
- `/features/affiliate-program`
- `/features/link-payment/instant-payment`
- `/terms-and-condition`
- `/privacy`
- `/certificate-verification`
- `/contact`
- `/maintenance`
- `/reset-password`
- `/auth`

### 4.2 Toko publik (pembeli)

Pola URL memakai subdomain seller:

- `/[subdomain]`
- `/[subdomain]/product/[type]/[id]`
- `/[subdomain]/transaction/checkout-product`
- `/[subdomain]/transaction/thankyou`

### 4.3 Dashboard seller

Onboarding dan akun:

- `/dashboard`
- `/onboarding`, `/onboarding/personal`, `/onboarding/seller`, `/onboarding/affiliate`, `/onboarding/hub`, `/onboarding/completed`
- `/profile`, `/account`, `/sub-account`, `/device`, `/device/add`, `/notifications`

Website dan konten:

- `/landing-page`, `/landing-page/data`, `/landing-page/preview`
- `/creator-link`, `/creator-link/data`, `/creator-link/preview`
- `/domain`
- `/pixel-tracking`
- `/form-contact`, `/form-contact/[id]`, `/form-contact/preview`, `/form/[url]`
- `/label-contact`
- `/cs-ai-pro`
- `/online-course`, `/online-course/participant`
- `/event/participant`, `/event/ticket`
- `/appointment/participant`
- `/group-chat`, `/group-chat/[id]`

Produk dan transaksi:

- `/product-catalog`, `/product-catalog/[id]`
- `/product-review`, `/review`
- `/orders`
- `/shipments`, `/shipment-tracking`
- `/checkout`, `/checkout-token`
- `/instant-payment`, `/instant-payment/thankyou`
- `/direct-transaction`
- `/coupon`, `/promotions`
- `/affiliate-product-catalog`

Keuangan dan paket:

- `/wallet`
- `/transactions-statistics`, `/statistics`
- `/transaction-setting`
- `/my-package`, `/choose-package`
- `/launchpad`
- `/release-update`, `/release-update/[id]`

Tutorial:

- `/tutorial`, `/tutorial/creator-link`, `/tutorial/custom-domain`, `/tutorial/domain`, `/tutorial/landing-page`, `/tutorial/pixel-tag-manager`, `/tutorial/statistic`

### 4.4 Admin

- `/admin/login`
- `/admin/dashboard`
- `/admin/users`
- `/admin/packages`
- `/admin/coupon`, `/admin/coupon-token`, `/admin/token`
- `/admin/banner`, `/admin/notification`, `/admin/release-update`
- `/admin/manages`
- `/admin/duplication`
- `/admin/monthly-report`
- `/admin/order-cancellation`
- `/admin/request-verified-seller`
- `/admin/transaction-fee-withdrawal`, `/admin/transaction-instant-payment`, `/admin/transaction-package`, `/admin/transaction-seller`, `/admin/transaction-token`
- `/admin/transactions-statistics`, `/admin/web-statistics`
- `/admin/withdrawal-maintenance-schedule`

Catatan: `/admin/login` mengembalikan 302 ke Cloudflare Access, jadi admin tidak bisa diuji tanpa izin akses.

---

## 5. Cakupan produk

Berdasarkan landing page, fitur, dan route:

- Landing page builder dengan drag and drop.
- Creator link / link bio.
- Tipe produk: digital, fisik, event, kelas online, appointment, donasi, grup WhatsApp.
- Link pembayaran instan dan API publik untuk checkout.
- Afiliasi dan referral.
- Kupon dan promosi.
- Form kontak dan manajemen kontak.
- CRM dan CS AI.
- Pixel tracking dan analytics.
- Notifikasi email dan WhatsApp.
- Wallet dan penarikan dana instan.
- Manajemen tim dan role.
- Custom domain.
- Pengiriman dan tracking.
- Paket berbayar: Starter, Pro, Corporate.
- Metode bayar: QRIS, VA, kartu kredit, e-wallet, gerai, paylater.

---

## 6. Alur kritis untuk pengujian

1. Daftar akun, verifikasi OTP, onboarding, pilih paket.
2. Buat landing page atau creator link, publish, buka `/[subdomain]`.
3. Buat tiap tipe produk, checkout sebagai pembeli, bayar, cek halaman thankyou dan akses produk.
4. Wallet: saldo masuk, mutasi, withdrawal, status transaksi.
5. Afiliasi: katalog, link afiliasi, komisi.
6. Admin: verifikasi seller, transaksi, withdrawal.
7. Pengaturan: custom domain, pixel, notifikasi, tim dan role.

Semua alur seller butuh akun. Alur pembeli butuh toko yang sudah publish.

---

## 7. Temuan yang relevan untuk extension QA

1. `data-testid` minim. Halaman utama hanya punya `component-button` (4 instance). Halaman auth punya 2. Extension tidak bisa bergantung pada test id.
2. Token di `localStorage`. Memungkinkan fitur switch akun test tanpa login ulang. Perlu hati-hati agar token tidak bocor atau tersinkron ke perangkat lain.
3. API beda host dari halaman. Extension bisa menampilkan request API yang gagal tanpa membuka DevTools.
4. Staging punya build ID berbeda. Extension sebaiknya menampilkan badge environment dan build ID supaya laporan bug tidak salah lingkungan.
5. Source map produksi dapat diakses publik. Contoh: `/_next/static/chunks/pages/index-652ab657462c9c40.js.map` mengembalikan 200. Ini memudahkan debugging, tetapi juga informasi internal yang terbuka.
6. Staging dapat diakses publik. Perlu dikonfirmasi apakah memang disengaja.
7. Halaman 404 memuat asset dari domain storybook. Perlu verifikasi ke tim.

---

## 8. Opsi scope extension

Urut dari yang paling kecil dan paling cepat berguna.

### Opsi 1 - QA Capture Panel

Satu tombol untuk menyimpan:

- URL, environment, build ID.
- Akun/role yang sedang login.
- Console error.
- Request API yang gagal.
- Screenshot dengan anotasi.
- Generate laporan bug dalam format Markdown.

Tanpa backend. Bisa dipakai harian dalam hitungan hari.

### Opsi 2 - Test Data dan Session Switcher

- Isi otomatis form dengan data dummy Indonesia.
- Simpan beberapa akun test.
- Switch role seller, buyer, affiliate dengan satu klik.
- Reset flag onboarding.

### Opsi 3 - Test Case Checklist dan Runner

- Checklist per fitur.
- Rekam langkah.
- Assert sederhana.

Baru layak dikerjakan setelah opsi 1 dan 2 terbukti dipakai.

---

## 9. Pertanyaan yang belum terjawab

1. Format dan tujuan laporan bug: spreadsheet, Jira, atau chat?
2. Berapa akun/role test yang dipakai sehari-hari, dan apakah ada akun sandbox pembayaran?
3. Apakah admin diuji oleh QA yang sama?
4. Apakah staging memang boleh diakses publik?
5. Apakah source map produksi sengaja dibuka?

---

## 10. Langkah berikutnya

1. Konfirmasi pain point harian yang paling sering menghabiskan waktu.
2. Pilih scope extension.
3. Tentukan struktur project MV3 (manifest, content script, panel, storage).
4. Buat versi minimum lalu uji di Chrome dan Brave dengan load unpacked.
