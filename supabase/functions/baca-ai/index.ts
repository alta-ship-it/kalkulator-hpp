// Edge function "baca-ai": membaca foto atau PDF dengan Claude.
//   tugas "sizechart": size chart / tech pack brand -> ukuran jadi (flat, cm) per ukuran.
//   tugas "katalog":   daftar harga toko kain -> toko + daftar bahan dengan harga per warna.
// Kunci API Claude disimpan sebagai secret ANTHROPIC_API_KEY di Supabase, tidak pernah dikirim ke HP.
// Hanya anggota tim (tabel members, lewat rpc my_role) yang boleh memakai.
import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";

const MODEL = "claude-opus-5-5";
const MAX_FILES = 6;
const MAX_BYTES = 20 * 1024 * 1024; // total base64 dari semua file

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jawab(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

type Berkas = { type: string; data: string };
type Field = { k: string; label: string };

const IMG = ["image/jpeg", "image/png", "image/webp", "image/gif"];

function konten(files: Berkas[]): Anthropic.Beta.BetaContentBlockParam[] {
  return files.map((f) =>
    f.type === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: f.data } }
      : { type: "image", source: { type: "base64", media_type: f.type as "image/jpeg", data: f.data } }
  );
}

function tugasSizeChart(fields: Field[], catatan: string) {
  const values: Record<string, unknown> = {};
  for (const f of fields) values[f.k] = { type: "number", description: f.label + " (cm, ukuran jadi flat; 0 kalau tidak ada)" };
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["sizes", "catatan"],
    properties: {
      sizes: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["size", "values"],
          properties: {
            size: { type: "string" },
            values: { type: "object", additionalProperties: false, required: fields.map((f) => f.k), properties: values },
          },
        },
      },
      catatan: { type: "string" },
    },
  };
  const daftar = fields.map((f) => `- ${f.k}: ${f.label}`).join("\n");
  const prompt = `Ini size chart atau tech pack kaos dari brand, untuk konveksi garmen di Indonesia.
Ambil ukuran jadi tiap ukuran baju untuk kolom berikut:
${daftar}

Aturan:
- Semua angka dalam cm, ukuran jadi baju dalam keadaan flat (setengah lingkar). Kalau dokumen memakai inch, kalikan 2,54.
- Kalau yang tertulis lingkar penuh (circumference, "lingkar dada", "chest circ"), bagi 2 supaya jadi lebar flat. "Chest 1/2", "lebar dada", "pit to pit" sudah flat.
- Kolom yang tidak ada di dokumen isi 0. Abaikan toleransi (+/-).
- Nama ukuran seperti di dokumen, tapi tulis XXL sebagai 2XL dan XXXL sebagai 3XL. Urutkan dari kecil ke besar.
- Kalau dokumen hanya berisi ukuran tubuh (body measurement), bukan ukuran baju, tetap isi angkanya dan sebutkan di catatan.
- catatan: satu sampai tiga kalimat pendek bahasa Indonesia tentang konversi atau kolom yang kosong. Kosongkan kalau tidak ada.${catatan ? "\n\nCatatan dari pengguna: " + catatan : ""}`;
  return { schema, prompt, effort: "medium" as const };
}

function tugasKatalog(catatan: string) {
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["toko", "bahans", "wmap", "catatan"],
    properties: {
      toko: {
        type: "object",
        additionalProperties: false,
        required: ["n", "a", "t", "c"],
        properties: {
          n: { type: "string", description: "Nama toko" },
          a: { type: "string", description: "Alamat" },
          t: { type: "string", description: "Telepon / WhatsApp" },
          c: { type: "string", description: "Catatan: tanggal pricelist, harga ecer, minimal order, dll" },
        },
      },
      bahans: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["n", "gsm", "lebar_inch", "tub", "ket", "harga"],
          properties: {
            n: { type: "string", description: "Nama bahan, mis. Cotton Combed 30s" },
            gsm: { type: "number", description: "Gramasi; 0 kalau tidak tertulis" },
            lebar_inch: { type: "number", description: "Lebar kain dalam inch; 0 kalau tidak tertulis" },
            tub: { type: "boolean", description: "true kalau kain tubular (rajut bundar)" },
            ket: { type: "string" },
            harga: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["w", "h", "r", "u"],
                properties: {
                  w: { type: "string", description: "Warna atau kelompok warna, mis. Putih, Muda, Sedang, Tua, Hitam" },
                  h: { type: "number", description: "Harga kain dalam rupiah" },
                  r: { type: "number", description: "Harga rib per kg untuk warna ini dalam rupiah; 0 kalau tidak tertulis" },
                  u: { type: "string", enum: ["kg", "meter", "yard"] },
                },
              },
            },
          },
        },
      },
      wmap: {
        type: "array",
        description: "Tabel kategori warna dari toko, kalau ada: nama warna -> kelompok harga",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["warna", "kelompok"],
          properties: { warna: { type: "string" }, kelompok: { type: "string" } },
        },
      },
      catatan: { type: "string" },
    },
  };
  const prompt = `Ini daftar harga (pricelist) atau katalog dari toko kain, untuk konveksi kaos di Indonesia.
Salin semua bahan dan harganya.

Aturan:
- Satu bahan per jenis kain dan benang (mis. "Cotton Combed 30s", "Cotton Carded 24s", "PE 30s", "Fleece CVC"). Kalau ada beberapa harga per warna atau kelompok warna (Putih, Muda, Sedang, Tua, Hitam, Misty, dll), masukkan semuanya di harga, satu baris per kelompok.
- Harga dalam rupiah sebagai angka (Rp 103.000 -> 103000; "103" di tabel ribuan -> 103000). Satuan kg kecuali tertulis per meter atau per yard. Kalau ada harga roll dan ecer, pakai harga roll, dan tulis selisih ecer di catatan toko.
- Gramasi dan lebar hanya kalau tertulis; selain itu 0. "42 inch", "cal 42", atau tubular berarti lebar 42 dan tub true. Kain terbuka (open width) tub false.
- r = harga rib per kg untuk warna itu. Kalau tertulis harga rib langsung, pakai angkanya. Kalau tertulis selisih (mis. "rib +Rp 1.000/kg dari body"), r = harga kain + selisih. Kalau tidak ada info rib, 0. Rib, krah, atau manset bukan bahan tersendiri.
- wmap: hanya kalau toko memberi tabel warna ke kelompok harga (mis. Navy = Tua). Selain itu kosong.
- ket: komposisi atau catatan singkat bahan. catatan: satu sampai tiga kalimat bahasa Indonesia tentang bagian yang kurang jelas di foto. Jangan mengarang angka yang tidak terbaca.${catatan ? "\n\nCatatan dari pengguna: " + catatan : ""}`;
  return { schema, prompt, effort: "low" as const };
}

async function cekAnggota(req: Request, ws: string) {
  const url = Deno.env.get("SUPABASE_URL");
  const auth = req.headers.get("authorization") || "";
  const apikey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!url || !auth.startsWith("Bearer ")) return null;
  const r = await fetch(url + "/rest/v1/rpc/my_role", {
    method: "POST",
    headers: { apikey, Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({ p_ws: ws }),
  });
  if (!r.ok) return null;
  const role = await r.json().catch(() => null);
  return typeof role === "string" && role ? role : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return jawab(405, { error: "Pakai POST." });
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return jawab(500, { error: "Kunci API Claude belum dipasang. Owner perlu menambah secret ANTHROPIC_API_KEY di Supabase (Edge Functions, Secrets)." });

  let body: { tugas?: string; ws?: string; files?: Berkas[]; fields?: Field[]; catatan?: string };
  try { body = await req.json(); } catch { return jawab(400, { error: "Permintaan tidak terbaca." }); }
  const ws = String(body.ws || "");
  const role = await cekAnggota(req, ws);
  if (!role) return jawab(401, { error: "Masuk dulu dengan akun tim (Database online) untuk memakai AI." });

  const files = Array.isArray(body.files) ? body.files.filter((f) => f && typeof f.data === "string" && (f.type === "application/pdf" || IMG.includes(f.type))) : [];
  if (!files.length) return jawab(400, { error: "Pilih foto (JPG/PNG) atau PDF dulu." });
  if (files.length > MAX_FILES) return jawab(400, { error: "Maksimal " + MAX_FILES + " file sekali baca." });
  if (files.reduce((a, f) => a + f.data.length, 0) > MAX_BYTES) return jawab(413, { error: "File terlalu besar. Kirim lebih sedikit halaman atau foto yang lebih kecil." });

  const catatan = String(body.catatan || "").slice(0, 500);
  let t;
  if (body.tugas === "sizechart") {
    const fields = (Array.isArray(body.fields) ? body.fields : []).filter((f) => f && /^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(String(f.k))).slice(0, 20);
    if (!fields.length) return jawab(400, { error: "Kolom size chart belum ada." });
    t = tugasSizeChart(fields.map((f) => ({ k: String(f.k), label: String(f.label || f.k).slice(0, 60) })), catatan);
  } else if (body.tugas === "katalog") {
    if (role !== "owner" && role !== "admin") return jawab(403, { error: "Katalog hanya bisa diubah Owner atau Admin." });
    t = tugasKatalog(catatan);
  } else return jawab(400, { error: "Tugas tidak dikenal." });

  const client = new Anthropic({ apiKey: key });
  try {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: t.effort, format: { type: "json_schema", schema: t.schema } },
      messages: [{ role: "user", content: [...konten(files), { type: "text", text: t.prompt }] }],
    });
    if (res.stop_reason === "refusal") return jawab(422, { error: "Claude tidak bisa membaca dokumen ini. Coba foto lain." });
    if (res.stop_reason === "max_tokens") return jawab(422, { error: "Daftarnya terlalu panjang untuk sekali baca. Kirim per halaman." });
    const teks = res.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("");
    let hasil;
    try { hasil = JSON.parse(teks); } catch { return jawab(502, { error: "Jawaban AI tidak terbaca. Coba lagi." }); }
    return jawab(200, { hasil, model: res.model, usage: { in: res.usage.input_tokens, out: res.usage.output_tokens } });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return jawab(500, { error: "Kunci API Claude ditolak. Cek secret ANTHROPIC_API_KEY di Supabase." });
    if (e instanceof Anthropic.PermissionDeniedError) return jawab(500, { error: "Akun API Claude belum aktif atau saldonya habis. Cek di platform.claude.com." });
    if (e instanceof Anthropic.RateLimitError) return jawab(429, { error: "AI sedang sibuk. Coba lagi sebentar lagi." });
    if (e instanceof Anthropic.BadRequestError && /credit|balance/i.test(e.message)) return jawab(402, { error: "Saldo akun API Claude habis. Isi saldo di platform.claude.com (Billing)." });
    if (e instanceof Anthropic.APIError) return jawab(502, { error: "AI gagal membaca: " + e.message });
    return jawab(502, { error: "Tidak bisa menghubungi AI. Coba lagi." });
  }
});
