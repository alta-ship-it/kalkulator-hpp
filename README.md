# pandera

## Tes rumus

Sebelum push, jalankan `node tests/hitung.test.js` (tidak perlu install apa-apa).
Tes ini mengecek rumus HPP (FOB, CMT, subcon), target untung, pembulatan, dan terbilang di kwitansi.
GitHub juga menjalankannya otomatis di setiap push dan pull request.

## Size chart dan katalog dari file

- **Hitung HPP, langkah 3 Size chart**: "Upload PDF, Excel, atau foto size chart". Dibaca langsung di HP dengan
  `/pattern-maker/importer.js` (pdf.js untuk teks PDF, SheetJS untuk Excel/CSV, Tesseract OCR untuk foto dan PDF scan). Gratis, tanpa AI.
- Tombol AI berbayar (Claude API) sudah dihapus atas permintaan Bu Adeyanti (11 Des 2026).

### Kode dari Claude di chat

Tanpa kunci API, foto dikirim ke Claude di chat proyek, lalu Claude membalas kode yang ditempel di
"Tempel kode dari Claude (gratis)". Kode = awalan + base64 dari JSON UTF-8 (JSON biasa juga diterima):

- `PANDERA-SC:` size chart: `{"sizes":[{"size":"M","values":{"chest":50,"length":70,"shoulder":46,"sleeve":21,"opening":17}}],"catatan":""}`.
  Kunci `values` = `fields[].k` model Pattern Maker (kaos dan kaos_os: chest, length, shoulder, sleeve, opening), cm flat; 0 = tidak ada.
- `PANDERA-KAT:` toko: `{"toko":{"n","a","t","c"},"bahans":[{"n","gsm","lebar_inch","tub","ket","harga":[{"w","h","r","u":"kg|meter|yard"}]}],"wmap":[{"warna","kelompok"}],"catatan":""}`.
