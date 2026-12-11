// Tes rumus HPP dan angka di dokumen. Jalankan: node tests/hitung.test.js
// Tidak perlu install apa-apa. Fungsi diambil langsung dari index.html, jadi yang dites adalah kode yang dipakai aplikasi.
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');

var src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// Ambil satu fungsi "function nama(...) { ... }" dari index.html dengan mencocokkan kurung kurawal.
function ambil(nama) {
  var m = new RegExp('\\n\\s*function ' + nama + '\\s*\\(').exec(src);
  if (!m) throw new Error('Fungsi ' + nama + ' tidak ditemukan di index.html');
  var i = src.indexOf('{', m.index), d = 0, j = i, q = null;
  for (; j < src.length; j++) {
    var ch = src[j];
    if (q) { if (ch === '\\') { j++; continue; } if (ch === q) q = null; continue; }
    if (ch === "'" || ch === '"') { q = ch; continue; }
    if (ch === '/' && src[j + 1] === '/') { j = src.indexOf('\n', j); continue; }
    if (ch === '{') d++;
    else if (ch === '}' && --d === 0) break;
  }
  return src.slice(m.index, j + 1);
}

var NAMA = ['parseNum', 'roundUp', 'labaFor', 'calc', 'embHarga', 'terbilang', 'rp', 'labaRekap', 'tlD', 'tlIso', 'tlKerja', 'tlMaju1', 'tlTambah', 'tlHari', 'tlBatchJadwal', 'tlRencana', 'tlBagi', 'tlSelisih', 'tlSt', 'tlDecode', 'poNum', 'poTitle', 'poLines', 'poMeta', 'poParseText', 'poParse', 'bolehLihat', 'pdfModesFor', 'cekPenawaran', 'hargaMin', 'sbMergeOrders', 'tierPct', 'bigOf', 'hppWarna', 'qGuess', 'qRowFit', 'qBenang', 'qLapKainOk'];
var ctx = { atob: atob, DAY: 864e5,
  BULAN: { januari: 1, desember: 12, december: 12, des: 12 },
  Q_LAP_KAIN: { kaos: '24s', kaos_os: '24s', henley_lp: 'waffle', henley: 'waffle' },
  UKURAN: /^(XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL|ALL ?SIZE|FREE ?SIZE)$/i };
vm.createContext(ctx);
vm.runInContext(NAMA.map(ambil).join('\n') + '\nthis.F = {' + NAMA.map(function (x) { return x + ':' + x; }).join(',') + '};', ctx);
var F = ctx.F;

var gagal = 0, lulus = 0;
function tes(judul, fn) {
  try { fn(); lulus++; console.log('  ok   ' + judul); }
  catch (e) { gagal++; console.log('  GAGAL ' + judul + '\n        ' + e.message); }
}
function dekat(a, b, judul) { assert.ok(Math.abs(a - b) < 0.01, (judul || '') + ' dapat ' + a + ', seharusnya ' + b); }

// Isian dasar: semua nol, lalu tiap tes mengisi yang perlu.
function isian(o) {
  var s = { hasil: 0, susut: 0, satuan: 'kg', kerjaMode: 'rinci', kainM: 0, pakaiM: 0, kain: 0, furingM: 0, pakaiFuring: 0,
    ribSel: 0, ribRol: 0, rol: 0, fobSub: 0, cmtSub: 0, cutting: 0, making: 0, trimming: 0, custom: [], reject: 0,
    mode: 'rp', target: 0, targetPct: 0, bulat: 0, hargaFix: 0, qty: 0 };
  for (var k in o) s[k] = o[k];
  return s;
}

console.log('Angka masukan');
tes('koma dan titik sebagai desimal', function () {
  assert.strictEqual(F.parseNum('3,5'), 3.5);
  assert.strictEqual(F.parseNum('3.5'), 3.5);
  assert.strictEqual(F.parseNum('113.400'), 113400);
  assert.strictEqual(F.parseNum('1.234,5'), 1234.5);
  assert.strictEqual(F.parseNum(''), 0);
  assert.strictEqual(F.parseNum('-5'), 0);
});
tes('pembulatan ke atas', function () {
  assert.strictEqual(F.roundUp(41201, 500), 41500);
  assert.strictEqual(F.roundUp(41500, 500), 41500);
  assert.strictEqual(F.roundUp(41201, 0), 41201);
});

console.log('Target untung');
tes('rupiah, markup, margin', function () {
  assert.strictEqual(F.labaFor(40000, 5000, 'rp'), 5000);
  dekat(F.labaFor(40000, 25, 'markup'), 10000);
  dekat(F.labaFor(40000, 20, 'margin'), 10000);
  assert.ok(isNaN(F.labaFor(40000, 100, 'margin')), 'margin 100% tidak mungkin');
});

console.log('HPP FOB, kain per kg');
tes('kaos: kain, rib, kerja, reject, harga', function () {
  // Kain 1 roll 25 kg Rp 115.000/kg = 2.875.000, hasil 100 pcs, susut 5%.
  var s = isian({ kain: 2875000, hasil: 100, susut: 5, ribSel: 125000, ribRol: 1, rol: 1,
    cutting: 1500, making: 6000, trimming: 1500, custom: [{ v: 2000 }], reject: 2,
    mode: 'markup', targetPct: 20, bulat: 500, qty: 300 });
  var c = F.calc(s, 'FOB');
  dekat(c.kain, 2875000 / 100 * 1.05, 'kain');          // 30.187,5
  dekat(c.rib, 3000000 * 1 / 100 * 1.05, 'rib');        // 31.500
  dekat(c.kerja, 9000, 'kerja');
  dekat(c.reject, (c.kain + c.rib + 9000) * 0.02, 'reject');
  dekat(c.hpp, c.kain + c.rib + 9000 + 2000 + c.reject, 'hpp');
  assert.strictEqual(c.harga, Math.ceil((c.hpp * 1.2) / 500) * 500);
  dekat(c.laba, c.harga - c.hpp, 'laba');
  dekat(c.modal, c.hpp * 300, 'modal');
  dekat(c.omzet, c.harga * 300, 'omzet');
});

console.log('HPP FOB, kain per meter');
tes('jaket: kain utama dan furing per meter', function () {
  var s = isian({ satuan: 'meter', kainM: 45000, pakaiM: 1.6, furingM: 20000, pakaiFuring: 1.2, susut: 3,
    cutting: 3000, making: 25000, trimming: 4000, mode: 'rp', target: 15000 });
  var c = F.calc(s, 'FOB');
  dekat(c.kainUtama, 45000 * 1.6 * 1.03);
  dekat(c.furing, 20000 * 1.2 * 1.03);
  assert.strictEqual(c.rib, 0);
  dekat(c.hpp, c.kain + 32000);
  dekat(c.harga, c.hpp + 15000);
});

console.log('CMT');
tes('kain dari brand: kain tidak masuk HPP', function () {
  var s = isian({ kain: 2875000, hasil: 100, cutting: 1500, making: 6000, trimming: 1500, reject: 0, target: 3000 });
  var c = F.calc(s, 'CMT');
  assert.strictEqual(c.kain, 0);
  assert.strictEqual(c.rib, 0);
  dekat(c.hpp, 9000);
  dekat(c.harga, 12000);
});
tes('margin minimum: FOB dan CMT punya batas sendiri', function () {
  var s = isian({ cutting: 1500, making: 6000, trimming: 1500, reject: 0, target: 0, bulat: 500, minMargin: 20, minMarginCmt: 15 });
  dekat(F.calc(s, 'CMT').hargaMin, 11000);
  dekat(F.calc(s, 'CMT').harga, 11000);
  s.hargaFix = 10000;
  dekat(F.calc(s, 'CMT').harga, 10000);
});
tes('subcon borongan: satu harga per pcs', function () {
  var c = F.calc(isian({ kerjaMode: 'borongan', cmtSub: 8500, cutting: 999, target: 2000 }), 'CMT');
  dekat(c.kerja, 8500);
  dekat(c.harga, 10500);
});

console.log('Subcon FOB');
tes('vendor beli bahan dan jahit: kain tidak dihitung dua kali', function () {
  var c = F.calc(isian({ kerjaMode: 'fob', fobSub: 52000, kain: 2875000, hasil: 100, reject: 1, target: 6000 }), 'FOB');
  assert.ok(c.fobSub);
  assert.strictEqual(c.kain, 0);
  dekat(c.kerja, 52000);
  dekat(c.hpp, 52000 * 1.01);
});
tes('harga sepakat manual menggantikan harga otomatis', function () {
  var c = F.calc(isian({ making: 10000, target: 5000, hargaFix: 14000, qty: 10 }), 'CMT');
  assert.strictEqual(c.harga, 14000);
  dekat(c.laba, 4000);
  dekat(c.margin, 4000 / 14000);
  dekat(c.labaTotal, 40000);
});

console.log('Dokumen');
tes('rupiah dan terbilang di kwitansi', function () {
  assert.strictEqual(F.rp(1234567).replace(/ /g, ' '), 'Rp 1.234.567');
  assert.strictEqual(F.rp(-500).replace(/ /g, ' '), 'Rp -500');
  assert.strictEqual(F.terbilang(0), '');
  assert.strictEqual(F.terbilang(11), 'sebelas');
  assert.strictEqual(F.terbilang(115), 'seratus lima belas');
  assert.strictEqual(F.terbilang(1500), 'seribu lima ratus');
  assert.strictEqual(F.terbilang(2750000), 'dua juta tujuh ratus lima puluh ribu');
  assert.strictEqual(F.terbilang(1000000000), 'satu miliar');
});

console.log('Laporan laba');
tes('rekap bulanan: invoice, PO, dan gaji menurut tanggal', function () {
  var list = [
    { id: 'a', d: { brand: 'Brand A', nama: 'Kaos', piutang: [{ no: 'INV-1', amount: 10000000, tgl: '2026-11-20', paid: '2026-11-30' }, { no: 'INV-2', amount: 5000000, tgl: '2026-12-02', paid: '' }],
      utang: [{ no: 'PO-1', amount: 3000000, tgl: '2026-11-10' }, { no: 'PO-2', amount: 2000000, tgl: '2026-12-01' }] } },
    { id: 'b', d: { brand: 'Brand B', nama: 'Jaket', piutang: [], utang: [{ no: 'PO-3', amount: 1000000, tgl: '2026-10-05' }] } }
  ];
  var weeks = [{ start: '2026-11-02', t: 700000 }, { start: '2026-11-30', t: 800000 }, { start: '2026-12-07', t: 900000 }, { start: '', t: 999 }];
  var ren = function (o) { return { omzet: o.id === 'a' ? 15000000 : 0, modal: 0, laba: 0 }; };
  var r = F.labaRekap(list, weeks, '2026-11', ren, function (k) { return k.t; });
  assert.strictEqual(r.masuk, 10000000);
  assert.strictEqual(r.diterima, 10000000);
  assert.strictEqual(r.keluar, 3000000);
  assert.strictEqual(r.gaji, 1500000);
  assert.strictEqual(r.minggu, 2);
  assert.strictEqual(r.laba, 5500000);
  assert.strictEqual(r.orders.length, 1, 'hanya order yang ada transaksi di bulan itu');
  assert.strictEqual(r.orders[0].inv, 15000000, 'per order memakai semua invoice');
  assert.strictEqual(r.orders[0].po, 5000000);
  var d = F.labaRekap(list, weeks, '2026-12', ren, function (k) { return k.t; });
  assert.strictEqual(d.masuk, 5000000);
  assert.strictEqual(d.diterima, 0);
  assert.strictEqual(d.laba, 5000000 - 2000000 - 900000);
  var kosong = F.labaRekap(list, weeks, '2025-01', ren, function (k) { return k.t; });
  assert.strictEqual(kosong.laba, 0);
  assert.strictEqual(kosong.orders.length, 0);
});

console.log('\nTimeline produksi');
// Tahapan dan angka dari timeline NPLUS PO.26L-007 yang dibuat Ibu.
var TAHAP = [
  { id: 'a', n: 'Persiapan sablon', t: 'hari', h: 2 },
  { id: 'b', n: 'Sablon dan pickup harian', t: 'kap', k: 300, harian: 1 },
  { id: 'c', n: 'Jahit dan finishing', t: 'ikut', h: 5 },
  { id: 'd', n: 'Labeling, sorting, packing', t: 'hari', h: 3 }
];
function ringkas(j) { return j.tahap.map(function (r) { return r.mulai.slice(5) + '/' + r.selesai.slice(5); }).join(' '); }
tes('jadwal maju sama dengan timeline NPLUS (2 batch)', function () {
  var r = F.tlRencana(TAHAP, [{ q: 3000 }, { q: 2580, h: { c: 7 } }], '2026-12-05', { sabtu: true, kap: 320 });
  assert.strictEqual(ringkas(r[0]), '12-05/12-07 12-08/12-18 12-09/12-24 12-25/12-28');
  assert.strictEqual(r[0].selesai, '2026-12-28');
  assert.strictEqual(r[1].mulai, '2026-12-28', 'batch 2 mulai di hari terakhir batch 1');
  assert.strictEqual(ringkas(r[1]), '12-28/12-29 12-30/01-08 12-31/01-16 01-18/01-20');
  assert.strictEqual(r[1].selesai, '2027-01-20');
  var h = r[1].tahap[1].harian;
  assert.strictEqual(h.length, 9);
  assert.strictEqual(h[8].q, 180, 'hari terakhir sisa 180 pcs');
});
tes('Sabtu libur dan Minggu dilewati', function () {
  var r = F.tlBatchJadwal([{ id: 'a', t: 'hari', h: 2 }], { q: 10 }, '2026-12-05', { sabtu: false });
  assert.strictEqual(r.tahap[0].mulai + '/' + r.tahap[0].selesai, '2026-12-07/2026-12-08');
});
tes('kapasitas dari jumlah penjahit kalau tahap tidak punya kapasitas sendiri', function () {
  assert.strictEqual(F.tlHari({ t: 'kap', k: 0 }, 5580, 320), 18);
  assert.strictEqual(F.tlHari({ t: 'kap', k: 300 }, 2580, 320), 9);
  assert.strictEqual(F.tlHari({ t: 'hari', h: 3 }, 5580, 320), 3);
});
tes('target harian dibagi Oversize dulu baru Regular', function () {
  var per = F.tlBagi([{ n: 'Oversize', q: 4890 }, { n: 'Regular', q: 690 }], [3000, 2580]);
  assert.strictEqual(per[0].Oversize + '/' + per[0].Regular, '3000/0');
  assert.strictEqual(per[1].Oversize + '/' + per[1].Regular, '1890/690');
  var hari = F.tlBagi([{ n: 'Oversize', q: 1890 }, { n: 'Regular', q: 690 }], [300, 300, 300, 300, 300, 300, 300, 300, 180]);
  assert.strictEqual(hari[6].Oversize + '/' + hari[6].Regular, '90/210', 'sama dengan 6 Januari di file Ibu');
});
tes('status tahap dan selisih hari kerja', function () {
  var r = { mulai: '2026-12-08', selesai: '2026-12-18' };
  assert.strictEqual(F.tlSt('2026-12-18', r, '2026-12-20'), 'selesai');
  assert.strictEqual(F.tlSt(undefined, r, '2026-12-20'), 'telat');
  assert.strictEqual(F.tlSt(undefined, r, '2026-12-10'), 'jalan');
  assert.strictEqual(F.tlSt(undefined, r, '2026-12-01'), '');
  assert.strictEqual(F.tlSelisih('2026-12-25', '2026-12-28', true), 2);
  assert.strictEqual(F.tlSelisih('2026-12-25', '2026-12-28', false), 1);
});
tes('kode PO dari Claude terbaca', function () {
  var data = { brand: 'NPLUS', po: 'PO.26L-007', sizes: ['M', 'L'], grid: [{ w: 'Oversize Black', q: { M: 528, L: 1125 } }] };
  var kode = 'PANDERA-PO:' + Buffer.from(JSON.stringify(data), 'utf8').toString('base64');
  assert.strictEqual(JSON.stringify(F.tlDecode(kode)), JSON.stringify(data));
  assert.strictEqual(JSON.stringify(F.tlDecode(kode.slice(0, 30) + '\n ' + kode.slice(30))), JSON.stringify(data), 'spasi dan baris baru diabaikan');
  assert.strictEqual(F.tlDecode('{"brand":"X"}').brand, 'X');
  assert.strictEqual(F.tlDecode('ngawur'), null);
});

console.log('\nEmbellishment (sablon dan bordir)');
var TEK = [{ id: 'plastisol', n: 'Sablon plastisol', warna: true, A6: 3000, A5: 4000, A4: 6000, A3: 9000, A2: 14000, cm2: 40 },
  { id: 'dtf', n: 'Sablon DTF', warna: false, A4: 8000, cm2: 50 }, { id: 'bordir', n: 'Bordir komputer', warna: false, A6: 7000, cm2: 60 }];
tes('harga per ukuran A4', function () {
  assert.strictEqual(F.embHarga({ tek: 'plastisol', uk: 'A4', warna: 1 }, TEK, 15), 6000);
});
tes('tiap tambah warna naik persen dari harga 1 warna', function () {
  assert.strictEqual(F.embHarga({ tek: 'plastisol', uk: 'A4', warna: 3 }, TEK, 15), 7800);
  assert.strictEqual(F.embHarga({ tek: 'plastisol', uk: 'A4', warna: 0 }, TEK, 15), 6000, 'warna kosong dianggap 1');
});
tes('DTF dan bordir tidak dihitung per warna', function () {
  assert.strictEqual(F.embHarga({ tek: 'dtf', uk: 'A4', warna: 4 }, TEK, 15), 8000);
});
tes('desain kecil per cm2', function () {
  assert.strictEqual(F.embHarga({ tek: 'bordir', uk: 'cm', w: 5, h: 4 }, TEK, 15), 1200);
});
tes('teknik tidak ada atau ukuran belum diisi = 0', function () {
  assert.strictEqual(F.embHarga({ tek: 'x', uk: 'A4' }, TEK, 15), 0);
  assert.strictEqual(F.embHarga({ tek: 'dtf', uk: 'A2' }, TEK, 15), 0);
});
tes('embellishment masuk HPP dan cadangan reject', function () {
  var s = isian({ kerjaMode: 'borongan', cmtSub: 10000, reject: 10, embTek: TEK, embWarnaPct: 15,
    emb: [{ tek: 'plastisol', uk: 'A4', warna: 2 }, { tek: 'bordir', uk: 'A6' }] });
  var c = F.calc(s, 'CMT');
  dekat(c.emb, 6900 + 7000);
  dekat(c.reject, (10000 + 13900) * 0.1);
  dekat(c.hpp, 10000 + 13900 + 2390);
});
tes('order lama tanpa embellishment tetap sama', function () {
  var c = F.calc(isian({ kerjaMode: 'borongan', cmtSub: 10000 }), 'CMT');
  dekat(c.emb, 0); dekat(c.hpp, 10000);
});

console.log('\nBaca PDF PO');
// Tata letak meniru PO "Production Order Detail" (angka dan brand contoh, bukan data buyer asli).
function t(s, x, y, w) { return { s: s, x: x, y: y, w: w || String(s).length * 5 }; }
var PDF = [
  t('#', 500, 68, 6), t('PO', 506, 68, 13), t('.26', 519, 68, 15), t('X-001', 534, 68, 25),
  t('Tanggal', 460, 85, 30), t(':', 494, 85, 2), t('03', 498, 85, 10), t('Januari', 510, 85, 35), t('2027', 548, 85, 20),
  t('FIT', 34, 138, 13), t('BAHAN', 140, 138, 30), t('M', 287, 138, 7), t('L', 356, 138, 4.5), t('XL', 416, 138, 10.6), t('TOTAL', 534, 138, 27),
  t('BLACK', 140, 157, 27), t('120', 279, 157, 16), t('1.200', 339, 157, 21.5), t('80', 416, 157, 10.6), t('1.400', 538, 157, 23.5),
  t('OVERSIZE', 34, 166, 40),
  t('WHITE', 140, 176, 27), t('10', 284, 176, 10), t('20', 350, 176, 10.5), t('5', 421, 176, 5.6), t('35', 551, 176, 10.5),
  t('SUBTOTAL', 400, 195, 40), t('OVERSIZE', 443, 195, 38), t('1.435', 538, 195, 23.5),
  t('NAVY', 140, 214, 22), t('7', 289, 214, 5), t('8', 355, 214, 5.5), t('9', 421, 214, 5.6), t('24', 551, 214, 10.5),
  t('REGULAR', 34, 214, 38),
  t('SUBTOTAL', 400, 233, 40), t('REGULAR', 443, 233, 36), t('24', 551, 233, 10.5),
  t('GRAND', 42, 270, 36), t('TOTAL', 82, 270, 33), t('1.459', 473, 272, 47), t('pcs', 525, 272, 29),
  t('Subtotal', 400, 600, 30), t('CONTOH', 435, 600, 30), t('·', 470, 600, 3), t('3', 476, 600, 5), t('article', 484, 600, 25)
];
tes('PO dari PDF: no. PO, tanggal, brand, fit + warna, jumlah per ukuran', function () {
  var r = F.poParse(PDF);
  assert.strictEqual(r.po, 'PO.26X-001');
  assert.strictEqual(r.tglPo, '2027-01-03');
  assert.strictEqual(r.brand, 'CONTOH');
  assert.strictEqual(r.sizes.join(','), 'M,L,XL');
  assert.strictEqual(r.grid.map(function (g) { return g.w; }).join(','), 'Oversize Black,Oversize White,Regular Navy');
  assert.strictEqual(JSON.stringify(r.grid[0].q), '{"M":120,"L":1200,"XL":80}', 'kolom TOTAL tidak ikut');
  assert.strictEqual(JSON.stringify(r.grid[2].q), '{"M":7,"L":8,"XL":9}');
  assert.strictEqual(r.grand, 1459);
});
tes('PO dari teks tempelan (tabel Excel / WhatsApp)', function () {
  var r = F.poParseText('PURCHASE ORDER\nNo. PO: PO.27A-010\nTanggal: 12/01/2027\nBrand: CONTOH\nProduk: Coach Jacket\n\nWarna\tM\tL\tXL\tTotal\nOVERSIZE\nBlack\t120\t1.200\t80\t1.400\nWhite\t10\t20\t5\t35\nSubtotal 1.435\nREGULAR\nNavy  7  8  9  24\nGrand total 1.459 pcs');
  assert.strictEqual(r.po, 'PO.27A-010');
  assert.strictEqual(r.tglPo, '2027-01-12');
  assert.strictEqual(r.brand, 'CONTOH');
  assert.strictEqual(r.prod, 'Coach Jacket');
  assert.strictEqual(r.sizes.join(','), 'M,L,XL');
  assert.strictEqual(r.grid.map(function (g) { return g.w; }).join(','), 'Oversize Black,Oversize White,Regular Navy');
  assert.strictEqual(JSON.stringify(r.grid[0].q), '{"M":120,"L":1200,"XL":80}', 'kolom Total tidak ikut');
  assert.strictEqual(r.grand, 1459);
});
tes('PO dari chat: "Black M 50 L 100"', function () {
  var r = F.poParseText('Order coach jacket ya kak\nBlack: M 50, L 100, XL 40\nNavy - S 10 M 20 2XL 5');
  assert.strictEqual(r.grid.length, 2);
  assert.strictEqual(r.grid[0].w, 'Black');
  assert.strictEqual(JSON.stringify(r.grid[0].q), '{"M":50,"L":100,"XL":40}');
  assert.strictEqual(JSON.stringify(r.grid[1].q), '{"S":10,"M":20,"2XL":5}');
  assert.strictEqual(r.sizes.join(','), 'S,M,L,XL,2XL');
  assert.strictEqual(F.poParseText('halo kak, apa kabar').grid.length, 0);
});
tes('PO lebar: warna dari kolom Warna Bahan, bukan Warna Kancing; kolom Qty dan Rounddown tidak ikut', function () {
  var P = [
    t('SKU', 50, 78, 20), t('Jenis kain', 250, 78, 26), t('Sleeve', 330, 78, 17), t('Warna', 403, 75, 16), t('Bahan', 404, 81, 16),
    t('Quantity', 511, 78, 22), t('Warna Kancing', 544, 78, 40), t('S', 603, 78, 4), t('M', 636, 78, 5), t('L', 671, 78, 3),
    t('Qty After', 762, 75, 23), t('Rounddown', 759, 81, 32),
    // baris 1: kancing coklat, kain dua baris
    t('Waffle', 250, 128, 30), t('X-01', 52, 134, 20), t('Long Sleeve', 324, 134, 30), t('White', 405, 134, 14), t('75', 519, 134, 6),
    t('Coklat Muda', 549, 134, 31), t('10', 601, 134, 6), t('20', 635, 134, 6), t('45', 669, 134, 6), t('75', 771, 134, 6), t('(Poly 260)', 252, 140, 27),
    // baris 2: warna bahan kosong, kancing kosong, Rounddown beda dari Quantity
    t('Cotton', 257, 211, 16), t('X-02', 52, 214, 20), t('Short Sleeve', 324, 217, 31), t('60', 519, 217, 6),
    t('6', 603, 217, 3), t('13', 635, 217, 6), t('25', 669, 217, 6), t('63', 771, 217, 6),
    // halaman berikut tanpa judul kolom
    t('Cvc', 260, 900, 12), t('X-03', 52, 900, 20), t('Short Sleeve', 324, 900, 31), t('Navy', 405, 900, 14), t('30', 519, 900, 6), t('Coklat Tua', 551, 900, 27),
    t('5', 603, 900, 3), t('10', 635, 900, 6), t('15', 669, 900, 6), t('30', 771, 900, 6)
  ];
  var r = F.poParse(P);
  assert.strictEqual(r.sizes.join(','), 'S,M,L');
  assert.strictEqual(r.grid.length, 3, 'baris tanpa warna kancing tetap ikut');
  assert.strictEqual(r.grid[0].w, 'White Long Sleeve Waffle');
  assert.ok(!/coklat/i.test(r.grid.map(function (g) { return g.w; }).join(',')), 'warna kancing tidak jadi warna');
  assert.strictEqual(r.grid[1].w, 'Short Sleeve Cotton');
  assert.strictEqual(r.grid[2].w, 'Navy Short Sleeve Cvc');
  assert.strictEqual(JSON.stringify(r.grid[1].q), '{"S":6,"M":13,"L":25}', 'Rounddown tidak masuk ukuran');
});
tes('PDF tanpa tabel ukuran tidak mengisi apa-apa', function () {
  assert.strictEqual(F.poParse([t('Surat', 10, 10), t('biasa', 50, 10)]).grid.length, 0);
  assert.strictEqual(F.poNum('3.375'), 3375);
  assert.ok(isNaN(F.poNum('BLACK')));
});

tes('Peran: Marketing hanya lihat kartu umum, Admin tanpa kartu Owner', function () {
  assert.strictEqual(F.bolehLihat('mkt', 'card'), true);
  assert.strictEqual(F.bolehLihat('mkt', 'card r-staff'), false);
  assert.strictEqual(F.bolehLihat('mkt', 'card r-own'), false);
  assert.strictEqual(F.bolehLihat('admin', 'card r-staff'), true);
  assert.strictEqual(F.bolehLihat('admin', 'card r-own'), false);
  assert.strictEqual(F.bolehLihat('owner', 'card r-own'), true);
  assert.strictEqual(F.bolehLihat('mkt', 'card r-ownership'), true, 'harus kelas utuh');
});
tes('Peran: isi PDF yang boleh dibuat', function () {
  var L = [['brand'], ['sj'], ['invoice'], ['po'], ['internal']];
  function ids(r) { return F.pdfModesFor(r, L).map(function (m) { return m[0]; }).join(','); }
  assert.strictEqual(ids('mkt'), 'brand');
  assert.strictEqual(ids('admin'), 'brand,sj,invoice,po');
  assert.strictEqual(ids('owner'), 'brand,sj,invoice,po,internal');
});
tes('Surat penawaran ditahan kalau sablon Rp0 atau marker belum selesai', function () {
  var TEK = [{ id: 'p', warna: false, A4: 5000, A3: 0 }];
  assert.strictEqual(F.cekPenawaran([], TEK, 15, false, 0), '');
  assert.strictEqual(F.cekPenawaran([{ tek: 'p', uk: 'A4' }], TEK, 15, false, 0), '');
  assert.ok(/titik 2/.test(F.cekPenawaran([{ tek: 'p', uk: 'A4' }, { tek: 'p', uk: 'A3' }], TEK, 15, false, 0)));
  assert.strictEqual(F.cekPenawaran([{ tek: 'p', uk: 'A3' }], TEK, 15, false, 40000), '', 'harga kesepakatan dianggap sudah termasuk');
  assert.ok(/marker/.test(F.cekPenawaran([], TEK, 15, true, 0)));
  assert.ok(/terendah/.test(F.cekPenawaran([], TEK, 15, false, 30000, 35000)), 'harga kesepakatan di bawah batas ditahan');
  assert.strictEqual(F.cekPenawaran([], TEK, 15, false, 36000, 35000), '');
  assert.strictEqual(F.cekPenawaran([], TEK, 15, false, 30000, 0), '', 'Owner tanpa batas');
  assert.strictEqual(F.hargaMin(36000, 10, 500), 40000);
  assert.strictEqual(F.hargaMin(0, 10, 500), 0);
});

console.log('Sinkron database');
tes('gabung order dari database: yang terbaru menang, hapus, order baru', function () {
  var list = [{ id: 'a', upd: 10, d: { nama: 'lama' } }, { id: 'b', upd: 50, d: { nama: 'hp' } }, { id: 'c', upd: 5, d: {} }], pushed = {};
  var r = F.sbMergeOrders(list, [
    { id: 'a', upd: 20, d: { nama: 'baru' }, by: 'x@y.z', srv: 100 },
    { id: 'b', upd: 40, d: { nama: 'server' }, by: 'x@y.z', srv: 101 },
    { id: 'c', del: true, srv: 102 },
    { id: 'd', upd: 30, d: { nama: 'lain' }, by: 'm@y.z', srv: 103 }
  ], pushed);
  assert.strictEqual(list.filter(function (o) { return o.id === 'a'; })[0].d.nama, 'baru');
  assert.strictEqual(list.filter(function (o) { return o.id === 'b'; })[0].d.nama, 'hp', 'perubahan di HP yang lebih baru tidak ditimpa');
  assert.ok(!list.some(function (o) { return o.id === 'c'; }));
  assert.ok(list.some(function (o) { return o.id === 'd'; }));
  assert.strictEqual(r.maxSrv, 103);
  assert.strictEqual(pushed.b, 40);
  assert.ok(r.ids.indexOf('a') >= 0 && r.ids.indexOf('b') < 0);
});

console.log('Harga per jumlah dan ukuran besar');
tes('tingkat harga per jumlah', function () {
  var T = [{ min: 1, pct: 15 }, { min: 50, pct: 8 }, { min: 100, pct: 0 }, { min: 300, pct: -3 }];
  assert.strictEqual(F.tierPct(24, T), 15);
  assert.strictEqual(F.tierPct(50, T), 8);
  assert.strictEqual(F.tierPct(299, T), 0);
  assert.strictEqual(F.tierPct(1000, T), -3);
  assert.strictEqual(F.tierPct(10, []), 0);
});
tes('ukuran besar dan total harga', function () {
  var B = [{ sz: 'XXL', pct: 10 }, { sz: '3XL, 4XL', pct: 20 }];
  assert.strictEqual(F.bigOf('xxl', B), 10);
  assert.strictEqual(F.bigOf('4XL', B), 20);
  assert.strictEqual(F.bigOf('L', B), 0);
  var s = isian({ cutting: 1500, making: 6000, trimming: 1500, reject: 0, target: 1000, bulat: 500, minMargin: 0, minMarginCmt: 0,
    qty: 100, grid: [{ w: 'Hitam', q: { L: 80, XXL: 20 } }], bigSz: B, tiers: [{ min: 1, pct: 10 }, { min: 100, pct: 0 }] });
  var c = F.calc(s, 'CMT');
  dekat(c.harga, 10000);
  assert.strictEqual(c.big.length, 1);
  dekat(c.big[0].harga, 11000);
  dekat(c.omzet, 80 * 10000 + 20 * 11000);
  s.qty = 60; s.grid = [];
  dekat(F.calc(s, 'CMT').harga, 11000, 'order 60 pcs kena +10%');
});

console.log('HPP otomatis per warna');
tes('HPP tiap warna dari komposisi ukuran, harga kain warna, rib, upah, operasional', function () {
  // L 0,25 kg, XL 0,30 kg. Upah 3.800, operasional 1.500, rib 1 kg per roll 25 kg, harga kain + 10.000.
  var s = isian({ rol: 25, ribRol: 1, ribSel: 10000, making: 3800, custom: [{ v: 1500 }], emb: [] });
  var r = F.hppWarna(s, { L: 0.25, XL: 0.30 }, [
    { w: 'Putih', q: { L: 10, XL: 10 }, h: 100000 },
    { w: 'Hitam', q: { L: 20, XL: 0 }, h: 120000 },
    { w: 'Navy', q: {}, h: 110000 }], 0.27);
  dekat(r[0].kgPcs, 0.275); dekat(r[0].kain, 27500); dekat(r[0].rib, 110000 * 0.275 / 25);
  dekat(r[0].hpp, 27500 + 1210 + 3800 + 1500); dekat(r[0].total, r[0].hpp * 20);
  dekat(r[1].kgPcs, 0.25); dekat(r[1].kain, 30000); dekat(r[1].hpp, 30000 + 130000 * 0.25 / 25 + 5300);
  dekat(r[2].kgPcs, 0.27, 'warna tanpa jumlah pakai rata-rata'); assert.strictEqual(r[2].qty, 0);
});
tes('harga rib dari pricelist toko per warna, selain itu harga kain + selisih', function () {
  var s = isian({ rol: 25, ribRol: 1, ribSel: 10000, making: 3800, custom: [{ v: 1500 }], emb: [] });
  var r = F.hppWarna(s, { L: 0.25 }, [
    { w: 'Putih', q: { L: 10 }, h: 100000, rib: 101000 },
    { w: 'Hitam', q: { L: 10 }, h: 120000 }], 0.25);
  dekat(r[0].rib, 101000 * 0.25 / 25, 'rib pricelist'); dekat(r[0].ribKg, 101000); assert.strictEqual(r[0].ribToko, true);
  dekat(r[1].rib, 130000 * 0.25 / 25, 'rib = kain + 10.000'); dekat(r[1].ribKg, 130000); assert.strictEqual(r[1].ribToko, false);
  assert.strictEqual(s.ribSel, 10000, 'setelan order tidak berubah');
});
tes('tebak kelompok harga dari nama warna', function () {
  var G = [{ w: 'Putih' }, { w: 'Muda' }, { w: 'Sedang' }, { w: 'Tua' }, { w: 'Tua spesial' }];
  assert.strictEqual(F.qGuess('Putih', G).w, 'Putih');
  assert.strictEqual(F.qGuess('Hitam', G).w, 'Tua');
  assert.strictEqual(F.qGuess('Navy', G).w, 'Tua');
  assert.strictEqual(F.qGuess('Baby pink', G).w, 'Muda');
  assert.strictEqual(F.qGuess('Merah', G).w, 'Sedang');
  assert.strictEqual(F.qGuess('Hitam', [{ w: 'Putih' }, { w: 'Tua' }, { w: 'Hitam' }]).w, 'Hitam');
  // Warna dari PO buyer (Duha, NPLUS)
  assert.strictEqual(F.qGuess('Misty Grey', G).w, 'Muda');
  assert.strictEqual(F.qGuess('DARKGREY', G).w, 'Tua');
  assert.strictEqual(F.qGuess('Dark Grey/ Charcoal', G).w, 'Tua');
  assert.strictEqual(F.qGuess('Abu Tua', G).w, 'Tua');
  assert.strictEqual(F.qGuess('Sage', G).w, 'Muda');
  assert.strictEqual(F.qGuess('Olive', G).w, 'Tua');
  assert.strictEqual(F.qGuess('WHITE', G).w, 'Putih');
  assert.strictEqual(F.qGuess('White', [{ w: 'All color' }]).w, 'All color');
});

tes('baris PO dipilih sesuai style', function () {
  var hl = { id: 'henley_lp', g: 'Kaos' }, hp = { id: 'henley', g: 'Kaos' }, os = { id: 'kaos_os', g: 'Kaos', os: 1 };
  assert.ok(F.qRowFit('Waffle 01 Long Sleeve Regular Berry Waffle', hl));
  assert.ok(!F.qRowFit('Waffle 01 Short Sleeve Regular Berry Waffle', hl));
  assert.ok(F.qRowFit('Waffle 01 Short Sleeve Regular Berry Waffle', hp));
  assert.ok(!F.qRowFit('Putih Natural Short Sleeve Oversized Cotton Combed 24S', hp));
  assert.ok(F.qRowFit('Putih Natural Short Sleeve Oversized Cotton Combed 24S', os));
  assert.ok(!F.qRowFit('Putih Natural 3/4 Sleeve Oversized Cotton Combed 24S', os));
  assert.ok(F.qRowFit('Black', os));
});

tes('hasil lapangan hanya untuk kain yang cocok', function () {
  assert.ok(F.qLapKainOk('henley_lp', { n: 'Berry Waffel 72"' }));
  assert.ok(!F.qLapKainOk('henley_lp', { n: 'Combed 24s' }));
  assert.ok(F.qLapKainOk('kaos', { n: 'Combed 24s' }));
  assert.ok(!F.qLapKainOk('kaos', { n: 'Combed 30s' }));
  assert.ok(F.qLapKainOk('polo', { n: 'Lacoste' }));
});

console.log('\n' + lulus + ' lulus, ' + gagal + ' gagal');
process.exit(gagal ? 1 : 0);
