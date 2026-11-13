# QA Linkreator Extension

Extension pendamping QA manual untuk website Linkreator. Merekam langkah dan error di halaman, lalu menyusun laporan bug.

## Menjalankan

```bash
npm install
npm run dev
```

Buka `chrome://extensions` atau `brave://extensions`, aktifkan Developer mode, lalu load unpacked folder:

```
.output/chrome-mv3
```

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Development dengan reload otomatis |
| `npm run build` | Build produksi ke `.output/chrome-mv3` |
| `npm run zip` | Buat file zip untuk distribusi |
| `npm run compile` | Cek tipe TypeScript |

## Cakupan

- Halaman: `linkreator.id` dan `staging.linkreator.id`
- Panel samping: data halaman, langkah, console, request API, laporan Markdown
- Screenshot viewport aktif
- Tanpa backend, semua data lokal

## Izin

`storage`, `activeTab`, `sidePanel`, `webRequest`, dan host permission hanya untuk domain Linkreator.
