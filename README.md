# pandera

## Tes rumus

Sebelum push, jalankan `node tests/hitung.test.js` (tidak perlu install apa-apa).
Tes ini mengecek rumus HPP (FOB, CMT, subcon), target untung, pembulatan, dan terbilang di kwitansi.
GitHub juga menjalankannya otomatis di setiap push dan pull request.

## Fitur AI: isi dari foto atau PDF

Dua tombol memakai Claude (model `claude-opus-5-5`) lewat Supabase Edge Function `baca-ai`
(`supabase/functions/baca-ai/index.ts`):

- **Hitung HPP, langkah 3 Size chart**: "Isi dari foto atau PDF (AI)". Foto size chart atau tech pack brand
  diubah ke ukuran jadi flat dalam cm, lalu disimpan untuk brand itu.
- **Hitung HPP, langkah 5 Bahan** dan **Rincian lengkap > Daftar toko kain**: "+ Toko dari foto daftar harga (AI)".
  Hasilnya ditampilkan dulu, lalu disimpan sebagai toko baru (id `ai-...`) setelah ditekan Simpan ke katalog.
  Hanya Owner dan Admin.

Kunci API Claude tidak pernah ada di repo atau di HP. Pemakai harus masuk ke Database online (akun tim di tabel `members`).

### Memasang (sekali saja, oleh Owner)

1. Buat akun di https://platform.claude.com, isi saldo di Billing, lalu buat API key di Settings > API keys.
   Jangan kirim kunci ini ke chat atau WhatsApp.
2. Supabase dashboard > Edge Functions > Secrets: tambah `ANTHROPIC_API_KEY` dengan kunci tadi.
3. Edge Functions > Deploy a new function > Via Editor. Nama: `baca-ai`. Tempel isi
   `supabase/functions/baca-ai/index.ts`, lalu Deploy.
4. Di pengaturan fungsi `baca-ai`, matikan "Verify JWT" (Enforce JWT verification). Fungsi sudah mengecek sendiri
   bahwa pemakainya anggota tim.

Lewat CLI: `supabase secrets set ANTHROPIC_API_KEY=...` lalu `supabase functions deploy baca-ai --no-verify-jwt`.

### Cara gratis: kode dari Claude di chat

Tanpa kunci API, foto dikirim ke Claude di chat proyek, lalu Claude membalas kode yang ditempel di
"Tempel kode dari Claude (gratis)". Kode = awalan + base64 dari JSON UTF-8 (JSON biasa juga diterima):

- `PANDERA-SC:` size chart: `{"sizes":[{"size":"M","values":{"chest":50,"length":70,"shoulder":46,"sleeve":21,"opening":17}}],"catatan":""}`.
  Kunci `values` = `fields[].k` model Pattern Maker (kaos dan kaos_os: chest, length, shoulder, sleeve, opening), cm flat; 0 = tidak ada.
- `PANDERA-KAT:` toko: `{"toko":{"n","a","t","c"},"bahans":[{"n","gsm","lebar_inch","tub","ket","harga":[{"w","h","r","u":"kg|meter|yard"}]}],"wmap":[{"warna","kelompok"}],"catatan":""}`.
