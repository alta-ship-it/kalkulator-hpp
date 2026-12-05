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

var NAMA = ['parseNum', 'roundUp', 'labaFor', 'calc', 'terbilang', 'rp', 'labaRekap', 'tlD', 'tlIso', 'tlKerja', 'tlHari', 'tlJadwal', 'tlMaju', 'tlSelisih', 'tlStatus', 'tlDecode'];
var ctx = { atob: atob };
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
var TAHAP = [{ n: 'Kain', h: 2 }, { n: 'Jahit', auto: 1 }, { n: 'Kirim', h: 1 }];
tes('hitung mundur dari tanggal kirim, Minggu libur', function () {
  var j = F.tlJadwal(TAHAP, '2026-12-31', { sabtu: true, qty: 600, kap: 300 });
  assert.strictEqual(j.map(function (x) { return x.mulai + '/' + x.selesai; }).join(' '), '2026-12-26/2026-12-28 2026-12-29/2026-12-30 2026-12-31/2026-12-31');
  var j2 = F.tlJadwal(TAHAP, '2026-12-31', { sabtu: false, qty: 600, kap: 300 });
  assert.strictEqual(j2[0].mulai, '2026-12-25', 'Sabtu libur: mundur ke Jumat');
  var j3 = F.tlJadwal(TAHAP, '2027-01-03', { sabtu: true, qty: 600, kap: 300 });
  assert.strictEqual(j3[2].selesai, '2027-01-02', 'kirim hari Minggu dimajukan ke Sabtu');
});
tes('jahit otomatis dari kapasitas, dibulatkan ke atas', function () {
  assert.strictEqual(F.tlHari({ auto: 1 }, 5580, 300), 19);
  assert.strictEqual(F.tlHari({ auto: 1 }, 0, 300), 1);
  assert.strictEqual(F.tlHari({ h: 3 }, 5580, 300), 3);
});
tes('hitung maju dan selisih hari kerja', function () {
  assert.strictEqual(F.tlMaju(TAHAP, '2026-12-26', { sabtu: true, qty: 600, kap: 300 }), '2026-12-31');
  assert.strictEqual(F.tlSelisih('2026-12-25', '2026-12-28', true), 2);
  assert.strictEqual(F.tlSelisih('2026-12-25', '2026-12-28', false), 1);
  assert.strictEqual(F.tlSelisih('2026-12-28', '2026-12-25', true), 0);
});
tes('status tahap: selesai, telat, berjalan', function () {
  var t = [{ n: 'A', h: 2, done: true }, { n: 'B', h: 2 }, { n: 'C', h: 2 }];
  var j = F.tlJadwal(t, '2026-12-31', { sabtu: true });
  var s = F.tlStatus(t, j, '2026-12-29', true);
  assert.strictEqual(s.st.join(','), 'selesai,jalan,');
  assert.strictEqual(s.sum.next, 1);
  var s2 = F.tlStatus([{ h: 2 }, { h: 2 }, { h: 2 }], j, '2026-12-29', true);
  assert.strictEqual(s2.st.join(','), 'telat,jalan,');
  assert.strictEqual(s2.sum.telat, 3, 'tahap A harusnya mulai 24 Des');
});
tes('kode PO dari Claude terbaca', function () {
  var data = { brand: 'NPLUS', po: 'PO.26L-007', sizes: ['M', 'L'], grid: [{ w: 'Oversize Black', q: { M: 528, L: 1125 } }] };
  var kode = 'PANDERA-PO:' + Buffer.from(JSON.stringify(data), 'utf8').toString('base64');
  assert.strictEqual(JSON.stringify(F.tlDecode(kode)), JSON.stringify(data));
  assert.strictEqual(JSON.stringify(F.tlDecode(kode.slice(0, 30) + '\n ' + kode.slice(30))), JSON.stringify(data), 'spasi dan baris baru diabaikan');
  assert.strictEqual(F.tlDecode('{"brand":"X"}').brand, 'X');
  assert.strictEqual(F.tlDecode('ngawur'), null);
});

console.log('\n' + lulus + ' lulus, ' + gagal + ' gagal');
process.exit(gagal ? 1 : 0);
