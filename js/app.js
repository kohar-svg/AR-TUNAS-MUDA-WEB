const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
let token = '', saya = null, customer = [], pengguna = [];

function pesan(t) {
  const p = $('#pesan'); p.textContent = t; p.hidden = false;
  clearTimeout(p.t); p.t = setTimeout(() => p.hidden = true, 3500);
}
// Penanda "Memproses..." hanya untuk masuk, simpan, hapus, dan unduh. Memuat daftar berjalan diam-diam.
const DITANDAI = /^(login|logout|sandi\.ganti|invoice\.tglDiterima)$|\.(permanen|simpan|hapus|batal|impor|pdf|excel|unduh|coretax|lunas|kirim|ambil|minta|putus|rekap|pratinjau|baca)$/;
let sibuk = 0;
function tandaSibuk(n) { sibuk += n; $('#memuat').hidden = !sibuk; }
// diam = berjalan di belakang: tanpa layar "Memproses" dan tanpa pesan gagal
function api(aksi, data, diam) {
  return new Promise((ya, tidak) => {
    // Ambil nomor cukup ditandai di tombolnya, layar tidak ditutup
    const tanda = !diam && aksi !== 'nomor.ambil' && DITANDAI.test(aksi);
    if (tanda) tandaSibuk(1);
    const selesai = () => { if (tanda) tandaSibuk(-1); };
    const gagal = m => {
      selesai();
      if (m === 'SESI_HABIS') { if (token) { token = ''; alert('Sesi habis, silakan masuk lagi.'); $('#app').hidden = true; $('#masuk').hidden = false; } }
      else if (!diam) pesan(m);
      tidak(new Error(m));
    };
    google.script.run.withSuccessHandler(r => r.ok ? (selesai(), ya(r.data)) : gagal(r.pesan))
      .withFailureHandler(e => gagal(e.message)).api(aksi, token, data);
  });
}
// Server Google "dibangunkan" sejak halaman login dibuka agar tombol Masuk tidak menunggu dari awal
google.script.run.withSuccessHandler(() => {}).withFailureHandler(() => {}).api('bangun', '', {});
// Satu penangan submit: tombol dikunci agar data tidak terkirim ganda
function onKirim(id, fn) {
  $(id).onsubmit = async e => {
    e.preventDefault();
    const f = e.target, b = f.querySelector('.utama');
    const data = Object.fromEntries(new FormData(f)), label = b.innerHTML;
    b.disabled = true; b.innerHTML = '<span class="putar"></span>Memproses...';
    try { await fn(data, f); } catch (_) {} finally { b.disabled = false; if (b.querySelector('.putar')) b.innerHTML = label; }
  };
}
function buka(h) {
  document.querySelectorAll('main section').forEach(s => s.hidden = s.id !== h);
  document.querySelectorAll('nav [data-h]').forEach(b => b.classList.toggle('aktif', b.dataset.h === h));
  $('#menu').classList.remove('buka');
}
/* ---------- Dashboard ---------- */
const NAMA_BLN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const BULAN_PENDEK = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const isoLokal = d => d.toLocaleDateString('sv-SE');
const geserHari = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoLokal(d); };
const geserBulan = (bln, n) => { const d = new Date(bln + '-01T00:00:00'); d.setMonth(d.getMonth() + n); return isoLokal(d).slice(0, 7); };
const namaBulan = b => BULAN_PENDEK[b.slice(5) - 1] + ' ' + b.slice(2, 4);
const total = (daftar, f) => daftar.reduce((s, x) => s + Number(f(x) || 0), 0);
const singkat = n => n >= 1e9 ? +(n / 1e9).toFixed(1) + ' M' : n >= 1e6 ? +(n / 1e6).toFixed(1) + ' jt' : n >= 1e3 ? Math.round(n / 1e3) + ' rb' : String(n);
let rentangTren = 'bulan';
const PP = {}; // pilihan periode tiap menu

function sparkline(nilai) {
  const maks = Math.max(1, ...nilai), min = Math.min(0, ...nilai);
  const p = nilai.map((v, i) => (i * 100 / Math.max(1, nilai.length - 1)).toFixed(1) + ',' + (26 - (v - min) / (maks - min) * 23).toFixed(1)).join(' ');
  return `<svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,28 ${p} 100,28" fill="#fff" opacity=".18"/><polyline points="${p}" fill="none" stroke="#fff" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}
function banding(kini, lalu, label) {
  if (!lalu) return 'Belum ada data ' + label;
  const p = (kini - lalu) / lalu * 100;
  return (p >= 0 ? '▲ ' : '▼ ') + Math.abs(p).toFixed(1).replace('.', ',') + '% vs ' + label;
}
// Sumbu dengan angka bulat
function skala(maks) {
  const kasar = Math.max(1, maks) / 4, p = 10 ** Math.floor(Math.log10(kasar));
  const langkah = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= kasar);
  return [langkah * 4, [0, 1, 2, 3, 4].map(i => i * langkah)];
}
function grafikGaris(label, seri) {
  const [maks, garis] = skala(Math.max(...seri.flatMap(x => x.nilai), 1));
  const x = i => 46 + i * 354 / Math.max(1, label.length - 1), y = v => 150 - v / maks * 138;
  const lompat = Math.ceil(label.length / 8);
  return `<div class="ket">${seri.map(x => `<span><i style="background:${x.warna}"></i>${x.nama}</span>`).join('')}</div><svg class="grafik" viewBox="0 0 420 172" role="img" aria-label="Grafik tren">` +
    garis.map(v => `<line x1="46" x2="408" y1="${y(v)}" y2="${y(v)}" stroke="#e8edf5"/><text x="40" y="${y(v) + 3}" text-anchor="end">${singkat(v)}</text>`).join('') +
    label.map((l, i) => i % lompat ? '' : `<text x="${x(i)}" y="167" text-anchor="middle">${l}</text>`).join('') +
    seri.map(s => `<polyline points="${s.nilai.map((v, i) => x(i) + ',' + y(v)).join(' ')}" fill="none" stroke="${s.warna}" stroke-width="2"/>` +
      s.nilai.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="${label.length > 15 ? 2.5 : 3.5}" fill="${s.warna}"><title>${label[i]}: ${s.nama} Rp ${rp(v)}</title></circle>`).join('')).join('') + '</svg>';
}
function grafikBatang(label, seri) {
  const [maks, garis] = skala(Math.max(...seri.flatMap(x => x.nilai), 1));
  const lebar = 362 / Math.max(1, label.length), b = Math.min(26, (lebar - 10) / seri.length), y = v => 150 - v / maks * 138;
  const lompat = Math.ceil(label.length / 8);
  return (seri.length > 1 ? `<div class="ket">${seri.map(x => `<span><i style="background:${x.warna}"></i>${x.nama}</span>`).join('')}</div>` : '') +
    `<svg class="grafik" viewBox="0 0 420 172" role="img" aria-label="Grafik batang">` +
    garis.map(v => `<line x1="46" x2="408" y1="${y(v)}" y2="${y(v)}" stroke="#e8edf5"/><text x="40" y="${y(v) + 3}" text-anchor="end">${singkat(v)}</text>`).join('') +
    label.map((l, i) => (i % lompat ? '' : `<text x="${46 + lebar * (i + .5)}" y="167" text-anchor="middle">${l}</text>`) + seri.map((s, j) => {
      const v = s.nilai[i], h = 150 - y(v), kiri = 46 + lebar * i + (lebar - b * seri.length) / 2 + b * j, r = Math.min(4, h);
      return h > 0 ? `<path d="M${kiri},150 v${r - h} q0,${-r} ${r},${-r} h${b - 2 - 2 * r} q${r},0 ${r},${r} v${h - r} z" fill="${s.warna}"><title>${l}: ${s.nama} Rp ${rp(v)}</title></path>` : '';
    }).join('')).join('') + '</svg>';
}
function donat(data, tengah, bawah, tampil = rp) {
  const jml = total(data, d => d[1]);
  let awal = 25;
  const busur = data.map(([nama, v, warna]) => {
    if (!v) return '';
    const p = v / jml * 100, c = `<circle r="15.915" cx="21" cy="21" fill="none" stroke="${warna}" stroke-width="7" stroke-dasharray="${Math.max(0, p - .6)} ${100 - Math.max(0, p - .6)}" stroke-dashoffset="${awal}"><title>${nama}: ${tampil(v)}</title></circle>`;
    awal -= p;
    return c;
  }).join('');
  return `<div class="donat"><svg viewBox="0 0 42 42" role="img" aria-label="Grafik donat">${jml ? busur : '<circle r="15.915" cx="21" cy="21" fill="none" stroke="#e8edf5" stroke-width="7"/>'}<text x="21" y="21" text-anchor="middle" style="font:600 5px Poppins,sans-serif;fill:#0b1f4d">${tengah}</text><text x="21" y="26" text-anchor="middle" style="font:3px Poppins,sans-serif;fill:#6b7690">${bawah}</text></svg><ul>` +
    data.map(([nama, v, warna]) => `<li><i style="background:${warna}"></i>${nama}<b>${jml ? Math.round(v / jml * 100) : 0}%</b></li>`).join('') + '</ul></div>';
}
const kotak = (judul, isi, kelas = '') => `<div class="panel ${kelas}"><h4>${judul}</h4>${isi}</div>`;
const barisRingkas = (warna, nama, nilai) => `<div class="baris"><span><i style="background:${warna}"></i>${nama}</span><b>${nilai}</b></div>`;
function barMendatar(daftar) {
  const maks = Math.max(1, ...daftar.map(x => x[1])), warna = ['#1565f0','#16a34a','#f7941d','#7c3aed','#10b5b0'];
  return daftar.map(([n, v], i) => `<div class="hbar" title="${esc(n)}: Rp ${rp(v)}"><span>${esc(n)}</span><i><div style="width:${v / maks * 100}%;background:${warna[i % 5]}"></div></i><b>${singkat(v)}</b></div>`).join('') || '<p class="kosong">Belum ada data.</p>';
}
function perCustomer(daftar, f) {
  const m = {};
  daftar.forEach(x => m[x.Nama] = (m[x.Nama] || 0) + Number(f(x)));
  return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 5);
}

function kartu() {
  if (!saya) return;
  const sup = saya.Peran === 'Supervisor';
  const hari = isoLokal(new Date()), bln = hari.slice(0, 7), blnLalu = geserBulan(bln, -1);
  // Admin AR hanya melihat hasil buatannya sendiri di dasbor; daftar di menu Invoice tetap lengkap
  const sah = invoice.filter(x => invAktif(x) && (sup || x.DibuatOleh === saya.Username));
  const uang = sup ? terima : [];
  const sisa = x => Number(x.Sisa ?? (x.TotalTagihan - x.PPh23));
  const buka = sup ? sah.filter(x => sisa(x) > 1) : [];
  const nilaiInv = f => total(sah.filter(f), x => x.TotalTagihan);
  const nilaiTerima = f => total(uang.filter(f), t => t.Diterima);
  const hari14 = Array.from({ length: 14 }, (_, i) => geserHari(hari, i - 13));
  const bulan6 = Array.from({ length: 6 }, (_, i) => geserBulan(bln, i - 5));
  const invBln = sah.filter(x => x.Tanggal.slice(0, 7) === bln);
  const aktif = customer.filter(c => c.Aktif === 'YA').length;
  const piutangPada = d => total(sah.filter(x => x.Tanggal <= d), x => x.TotalTagihan - x.PPh23) - total(uang.filter(t => t.TglBayar <= d), t => Number(t.Diterima) + Number(t.Klaim));
  const duit = n => 'Rp ' + rp(n);

  const invHari = nilaiInv(x => x.Tanggal === hari);
  const diHari = nilaiTerima(t => t.TglBayar === hari), diBulan = nilaiTerima(t => t.TglBayar.slice(0, 7) === bln);
  const tampilKartu = ([ikon, judul, nilai, ket, garis, warna]) =>
    `<div class="k" style="background:linear-gradient(135deg,${warna})"><em>${ikon}</em><span>${judul}</span><b title="${nilai}">${nilai}</b><small>${ket}</small>${sparkline(garis)}</div>`;
  const per6 = f => bulan6.map(b => f(sah.filter(x => x.Tanggal.slice(0, 7) === b), b));
  const namaPanjang = b => NAMA_BLN[b.slice(5) - 1] + ' ' + b.slice(0, 4);
  const kartuBulan = (b, judul) => {
    const d = sah.filter(x => x.Tanggal.slice(0, 7) === b), masuk = uang.filter(t => t.TglBayar.slice(0, 7) === b);
    const lunas = d.filter(x => x.Status === 'Lunas');
    return `<h3 class="judulBaris">${judul} · ${namaPanjang(b)}</h3>` + [
      ['📈', 'Invoice', duit(total(d, x => x.TotalTagihan)), d.length + ' invoice', per6(a => total(a, x => x.TotalTagihan)), '#22b455,#0f7f37'],
      ['🚚', 'Nilai jasa', duit(total(d, x => x.NilaiJasa)), 'Belum termasuk PPN', per6(a => total(a, x => x.NilaiJasa)), '#64748b,#334155'],
      ['🧮', 'PPN', duit(total(d, x => x.PPN)), 'Sudah termasuk di tagihan', per6(a => total(a, x => x.PPN)), '#8b5cf6,#6025c9'],
      sup ? ['💰', 'Diterima', duit(total(masuk, t => t.Diterima)), masuk.length + ' penerimaan di bulan ini', bulan6.map(m => nilaiTerima(t => t.TglBayar.slice(0, 7) === m)), '#2aa3f5,#0c6fd1']
        : ['✅', 'Sudah lunas', duit(total(lunas, x => x.TotalTagihan)), lunas.length + ' dari ' + d.length + ' invoice', per6(a => total(a.filter(x => x.Status === 'Lunas'), x => x.TotalTagihan)), '#2aa3f5,#0c6fd1']
    ].map(tampilKartu).join('');
  };
  const sisaBulan = b => duit(total(buka.filter(x => x.Tanggal.slice(0, 7) === b), sisa));
  const lebihLama = total(buka.filter(x => x.Tanggal.slice(0, 7) < blnLalu), sisa);
  const belumLunas = sah.filter(x => x.Status !== 'Lunas');
  const lain = [
    ['🛍️', 'Invoice hari ini', duit(invHari), banding(invHari, nilaiInv(x => x.Tanggal === geserHari(hari, -1)), 'kemarin'), hari14.map(d => nilaiInv(x => x.Tanggal === d)), '#2f7bff,#1450d8'],
    sup && ['💵', 'Diterima hari ini', duit(diHari), banding(diHari, nilaiTerima(t => t.TglBayar === geserHari(hari, -1)), 'kemarin'), hari14.map(d => nilaiTerima(t => t.TglBayar === d)), '#ffab2e,#ee7a08'],
    ['👥', sup ? 'Total customer' : 'Customer saya bulan ini', rp(sup ? aktif : new Set(invBln.map(x => x.CustomerID)).size), new Set(invBln.map(x => x.CustomerID)).size + ' ditagih bulan ini', per6(a => new Set(a.map(x => x.CustomerID)).size), '#f4568a,#d91e5e'],
    sup ? ['⏳', 'Sisa piutang (gabungan)', duit(total(buka, sisa)), buka.length + ' invoice belum lunas<br>Bulan lalu ' + sisaBulan(blnLalu) + ' · bulan ini ' + sisaBulan(bln) + (lebihLama > 0 ? ' · lebih lama Rp ' + rp(lebihLama) : ''), hari14.map(piutangPada), '#1fc8c2,#0b918d']
      : ['⏳', 'Invoice belum lunas', duit(total(belumLunas, x => x.TotalTagihan)), belumLunas.length + ' invoice buatan saya', per6(a => total(a.filter(x => x.Status !== 'Lunas'), x => x.TotalTagihan)), '#1fc8c2,#0b918d']
  ].filter(Boolean);
  $('#kartu').style.setProperty('--n', 4);
  $('#kartu').innerHTML = kartuBulan(blnLalu, 'Bulan lalu') + kartuBulan(bln, 'Bulan berjalan') +
    `<h3 class="judulBaris">Hari ini dan keseluruhan${sup ? '' : ' (buatan saya)'}</h3>` + lain.map(tampilKartu).join('');

  // Tren: harian untuk bulan ini, atau bulanan untuk 6 bulan
  const hariDalam = (b, n) => Array.from({ length: n }, (_, i) => b + '-' + String(i + 1).padStart(2, '0'));
  const titik = rentangTren === 'bulan' ? hariDalam(bln, Number(hari.slice(8)))
    : rentangTren === 'lalu' ? hariDalam(blnLalu, new Date(blnLalu.slice(0, 4), blnLalu.slice(5), 0).getDate()) : bulan6;
  const n = titik[0].length;
  const seri = [{ nama: 'Invoice', warna: '#1565f0', nilai: titik.map(d => nilaiInv(x => x.Tanggal.slice(0, n) === d)) }];
  if (sup) seri.push({ nama: 'Diterima', warna: '#16a34a', nilai: titik.map(d => nilaiTerima(t => t.TglBayar.slice(0, n) === d)) });
  const tren = `<div class="panel lebar5"><h4>Tren Invoice${sup ? ' vs Penerimaan' : ''}<select id="pilihTren"><option value="bulan">Bulan ini</option><option value="lalu">Bulan lalu</option><option value="6">6 bulan</option></select></h4>` +
    grafikGaris(titik.map(d => n === 10 ? d.slice(8) : namaBulan(d)), seri) + '</div>';

  const jumlahStatus = s => sah.filter(x => x.Status === s).length;
  const status = [['Lunas', jumlahStatus('Lunas'), '#16a34a'], ['Sebagian', jumlahStatus('Sebagian'), '#f7941d'], ['Belum bayar', jumlahStatus('Belum Bayar'), '#e8336d']];
  const bulanan = bulan6.map(namaBulan);
  const terbaru = sah.map(x => ({ t: x.Tanggal, urut: parseInt(x.NoInvoice, 10) || 0, j: '🧾', no: x.NoInvoice, nama: x.Nama, nilai: x.TotalTagihan }))
    .concat(uang.map(t => { const x = sah.find(i => i.InvoiceID === t.InvoiceID) || {}; return { t: t.TglBayar, urut: 1e9, j: '💵', no: x.NoInvoice || '-', nama: x.Nama || '-', nilai: t.Diterima }; }))
    .sort((a, b) => b.t.localeCompare(a.t) || b.urut - a.urut).slice(0, 6);
  const transaksi = kotak('Transaksi Terbaru', '<table>' + (terbaru.map(x => `<tr><td>${x.j}<td><b>${esc(x.no)}</b><br>${esc(x.nama)}<td class="ka">${duit(x.nilai)}<br><small>${x.t.split('-').reverse().join('/')}</small></tr>`).join('') || '<tr><td class="kosong">Belum ada transaksi.</tr>') + '</table>');
  const perCust = kotak('Invoice per Customer <small>bulan ini, 5 terbesar</small>', barMendatar(perCustomer(invBln, x => x.TotalTagihan)));

  // Jatuh tempo: yang lewat dan yang tinggal 3 hari
  const tempo = buka.filter(x => x.JatuhTempo <= geserHari(hari, 3)).sort((a, b) => a.JatuhTempo.localeCompare(b.JatuhTempo));
  const telat = x => Math.round((Date.parse(hari) - Date.parse(x.JatuhTempo)) / 864e5);
  let isi;
  if (sup) {
    const umur = [['Belum jatuh tempo', -1e9, 0, '#1565f0'], ['1–7 hari', 1, 7, '#10b5b0'], ['8–14 hari', 8, 14, '#f7941d'], ['15–30 hari', 15, 30, '#7c3aed'], ['Lebih 30 hari', 31, 1e9, '#e8336d']]
      .map(([nama, a, z, w]) => [nama, total(buka.filter(x => telat(x) >= a && telat(x) <= z), sisa), w]);
    const senin = geserHari(hari, -((new Date(hari + 'T00:00:00').getDay() + 6) % 7));
    const bupot = sah.filter(x => Number(x.PPh23) > 0 && !x.NoBupot).length;
    isi = tren +
      `<div class="panel"><h4>Umur Piutang</h4>${donat(umur, singkat(total(umur, u => u[1])), 'total piutang', v => 'Rp ' + rp(v))}</div>` +
      kotak('Ringkasan Penerimaan', barisRingkas('#16a34a', 'Hari ini', duit(diHari)) + barisRingkas('#1565f0', 'Minggu ini', duit(nilaiTerima(t => t.TglBayar >= senin))) +
        barisRingkas('#7c3aed', 'Bulan ini', duit(diBulan)) + barisRingkas('#e8336d', 'Klaim bulan ini', duit(total(uang.filter(t => t.TglBayar.slice(0, 7) === bln), t => t.Klaim))) +
        barisRingkas('#f7941d', 'PPh 23 invoice bulan ini', duit(total(invBln, x => x.PPh23))), 'lebar3') +
      kotak('5 Piutang Terbesar', '<table><tr><th>#<th>Customer<th class="ka">Sisa</tr>' + (perCustomer(buka, sisa).map(([nm, v], i) => `<tr><td>${i + 1}<td>${esc(nm)}<td class="ka">${rp(v)}</tr>`).join('') || '<tr><td colspan="3" class="kosong">Tidak ada piutang.</tr>') + '</table>') +
      kotak('Status Invoice', barisRingkas('#1565f0', 'Total invoice', sah.length) + status.map(x => barisRingkas(x[2], x[0], x[1])).join('') + barisRingkas('#7c3aed', 'Bukti potong belum diterima', bupot)) +
      kotak(`Peringatan Jatuh Tempo <small>${tempo.length} invoice</small>`, '<table>' + (tempo.slice(0, 5).map(x => `<tr><td><b>${esc(x.NoInvoice)}</b><br>${esc(x.Nama)}<td class="ka">${rp(sisa(x))}<td class="ka"><span class="tanda ${telat(x) > 0 ? '' : 'kuning'}">${telat(x) > 0 ? 'Lewat ' + telat(x) + ' hari' : telat(x) === 0 ? 'Hari ini' : 'H-' + -telat(x)}</span></tr>`).join('') || '<tr><td class="kosong">Tidak ada yang mendesak.</tr>') + '</table><button type="button" class="tautan" data-ke="wa">Cek &amp; Kirim WA →</button>') +
      kotak('Penerimaan per Bulan', grafikBatang(bulanan, [{ nama: 'Diterima', warna: '#16a34a', nilai: bulan6.map(b => nilaiTerima(t => t.TglBayar.slice(0, 7) === b)) }])) + transaksi + perCust;
  } else {
    isi = tren + `<div class="panel lebar3"><h4>Status Invoice</h4>${donat(status, rp(sah.length), 'invoice', v => v + ' invoice')}</div>` + perCust +
      kotak('Invoice per Bulan', grafikBatang(bulanan, [{ nama: 'Invoice', warna: '#1565f0', nilai: bulan6.map(b => nilaiInv(x => x.Tanggal.slice(0, 7) === b)) }]), 'lebar6') + transaksi.replace('class="panel "', 'class="panel lebar6"');
  }
  $('#papan').innerHTML = isi;
  $('#pilihTren').value = rentangTren;
  $('#pilihTren').onchange = e => { rentangTren = e.target.value; kartu(); };

  const hariTempo = buka.filter(x => x.JatuhTempo === hari);
  $('#kotakTempo').innerHTML = `📅 Jatuh Tempo Hari Ini<b>${duit(total(hariTempo, sisa))}</b>${hariTempo.length} invoice · lewat tempo ${tempo.filter(x => telat(x) > 0).length}`;
  const lewat = tempo.filter(x => telat(x) >= 0).length, lencana = $('#lonceng i');
  lencana.textContent = lewat; lencana.hidden = !lewat;
}
$('#logoNav').src = $('#logoNav').nextElementSibling.src = $('.merek img').src;
$('#memuat img').src = $('.merek img').src;
$('#hariIni').textContent = '📅 ' + new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const keHalaman = h => document.querySelector(`nav [data-h=${h}]`).click();
$('#papan').onclick = e => { if (e.target.dataset.ke) keHalaman(e.target.dataset.ke); };
$('#lonceng').onclick = () => keHalaman('wa');
$('#keAkun').onclick = () => keHalaman('akun');
$('#layarPenuh').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => pesan('Layar penuh tidak diizinkan di sini'));
$('#cariAtas').onkeydown = e => {
  const q = e.target.value.trim();
  if (e.key !== 'Enter' || !q) return;
  saring = /^\d/.test(q) ? { NoInvoice: q } : { Nama: q };
  buka('inv'); tampilInvoice();
  $('#tInv').scrollIntoView({ block: 'center' });
};

/* Customer: [kolom, label, pilihan] */
const F = [['Nama','Nama'],['NPWP','NPWP'],['Alamat','Alamat'],['PIC','PIC'],['Email','Email'],['NoWA','No. WA'],
  ['TOP','TOP (hari)',['1','7','14','30']],['KodePajak','Kode pajak',['08','04','05']],['PotongPPh23','Potong PPh 23',['YA','TIDAK']],
  ['KodeInvoice','Kode invoice',['H','Y','E','V','P','G']],['TemplateID','Template',Array.from({length:52},(_,i)=>'T'+(i+1))],
  ['OptOut','Tolak WA massal',['TIDAK','YA']],['Aktif','Aktif',['YA','TIDAK']],['NamaBank','Nama Bank'],['NoRek','No. Rek'],['Keterangan','Keterangan invoice (kosong = bawaan template)']];

const isiCombo = { PIC: 1, NamaBank: 1, NoRek: 1 };
// Isi daftar pilihan combo: nilai unik, urut, tanpa yang kosong
const opsi = daftar => [...new Set(daftar.map(v => String(v ?? '').trim()).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, 'id', { numeric: true })).map(v => `<option value="${esc(v)}">`).join('');
function formCustomer(c = {}) {
  const f = $('#fCust');
  f.innerHTML = `<input type="hidden" name="CustomerID" value="${esc(c.CustomerID)}">` + F.map(([k, l, o]) => `<label>${l}` + (o
    ? `<select name="${k}">${o.map(v => `<option ${c[k] === v ? 'selected' : ''}>${v}</option>`).join('')}</select>`
    : `<input name="${k}" value="${esc(c[k])}" ${k === 'Nama' ? 'required' : ''} ${isiCombo[k] ? `list="dl${k}" autocomplete="off"` : ''} ${k === 'Keterangan' ? `placeholder="${esc(c.KetBawaan)}" style="width:100%"` : ''}>`
      + (isiCombo[k] ? `<datalist id="dl${k}">${opsi(customer.map(x => x[k]))}</datalist>` : '')) + '</label>').join('')
    + '<button class="utama">Simpan customer</button><button type="button" id="batal">Batal</button>';
  f.hidden = false;
  $('#batal').onclick = () => f.hidden = true;
  f.scrollIntoView();
}
function tabelCustomer() {
  const q = $('#cari').value.toLowerCase();
  const kolom = ['CustomerID','Nama','PIC','NoWA','TOP','KodePajak','PotongPPh23','TemplateID','NamaBank','NoRek'];
  // Nama atau PIC cukup sebagian; template harus persis agar T1 tidak ikut menampilkan T10
  const d = customer.filter(c => !q.trim() || /^t\d+$/.test(q.trim()) ? !q.trim() || c.TemplateID.toLowerCase() === q.trim()
    : [c.Nama, c.PIC, c.NamaBank, c.NoRek].some(v => String(v || '').toLowerCase().includes(q.trim())));
  const daftar = opsi(customer.flatMap(c => [c.Nama, c.PIC, c.NamaBank, c.NoRek, c.TemplateID]));
  if ($('#dlCari').innerHTML.length !== daftar.length) $('#dlCari').innerHTML = daftar;
  $('#tCust').innerHTML = '<tr><th>ID<th>Nama<th>PIC<th>No. WA<th>TOP<th>Pajak<th>PPh 23<th>Template<th>Nama Bank<th>No. Rek<th></tr>' + (d.length
    ? d.map(c => `<tr>${kolom.map(k => `<td>${esc(c[k])}`).join('')}<td><button data-id="${esc(c.CustomerID)}">Ubah</button></tr>`).join('')
    : `<tr><td colspan="11">${q ? 'Tidak ada customer yang cocok.' : 'Belum ada customer. Klik Tambah customer.'}</tr>`);
}
async function muatCustomer() { customer = await api('customer.list'); tabelCustomer(); kartu(); }
async function muatUser() {
  pengguna = await api('user.list');
  $('#tUser').innerHTML = '<tr><th>Username<th>Nama<th>Peran<th>Aktif</tr>' + pengguna.map(u => `<tr>${['Username','Nama','Peran','Aktif'].map(k => `<td>${esc(u[k])}`).join('')}</tr>`).join('');
}

onKirim('#fLogin', async (d, f) => {
  const r = await api('login', d);
  token = r.token; saya = r.user; f.reset();
  $('#siapa').innerHTML = esc(saya.Nama) + '<small>' + esc(saya.Peran) + '</small>';
  $('#avatar').textContent = String(saya.Nama || '?').charAt(0).toUpperCase();
  document.querySelectorAll('.sup').forEach(b => b.hidden = saya.Peran !== 'Supervisor');
  $('#masuk').hidden = true; $('#app').hidden = false;
  buka('dash'); kartu(); caraCustomer('input'); tabInv('langsung'); muatAwal().catch(() => {});
  if (saya.Peran === 'Supervisor') muatRevisi();
});
onKirim('#fCust', async (d, f) => { await api('customer.simpan', d); f.hidden = true; pesan('Customer disimpan'); await muatCustomer(); });
// Data tempelan Excel: dipisah tab, sel berisi enter diapit tanda kutip
function pecah(t) {
  const hasil = []; let baris = [], sel = '', kutip = false;
  t = t.replace(/\r/g, '') + '\n';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (kutip) { if (c !== '"') sel += c; else if (t[i + 1] === '"') { sel += c; i++; } else kutip = false; }
    else if (c === '"' && !sel) kutip = true;
    else if (c === '\t') { baris.push(sel); sel = ''; }
    else if (c === '\n') { baris.push(sel); sel = ''; if (baris.some(x => x.trim())) hasil.push(baris); baris = []; }
    else sel += c;
  }
  return hasil;
}
onKirim('#fImpor', async (d, f) => {
  const baris = pecah(d.teks).filter(b => b[0].trim().toLowerCase() !== 'nama');
  const r = await api('customer.impor', { baris });
  $('#hasil').textContent = r.masuk + ' customer baru, ' + r.ubah + ' diperbarui.\n' + r.gagal.join('\n');
  f.reset(); await muatCustomer();
});
/* Invoice */
let invoice = [];
const rp = n => Number(n).toLocaleString('id-ID');
// Invoice batal permanen tetap tampil di daftar, tetapi tidak dihitung di mana pun
const invAktif = x => !String(x.Status).startsWith('Batal');
// "Rp 3.910.000,00" atau "3,910,000" menjadi 3910000
const angka = t => Number(String(t || '').replace(/[^\d.,]/g, '').replace(/[.,]\d{1,2}$/, '').replace(/[.,]/g, ''));
// Nomor polisi jadi patokan, agar kolom kosong tambahan dari Excel tidak menggeser data
function luruskan(b) {
  const i = b.findIndex(x => /^\s*[A-Z]{1,2}\s*\d{1,4}\s*[A-Z]{0,3}\s*$/i.test(x));
  return i < 0 ? b : [b[i - 2], b[i - 1], ...b.slice(i, i + 5)];
}
const kunciPol = x => String(x || '').replace(/\s/g, '').toUpperCase();
// Baris tanpa nomor polisi: diluruskan dengan patokan Nomor SJ, agar kolom "No" dari Excel tidak menggeser data
const NOSJ = /^\s*[A-Z0-9.-]+(\/[A-Z0-9.-]+){2,}\s*$/i;
function luruskanT1(b) {
  if (b.some(x => NOPOL.test(x))) return luruskan(b);
  const i = b.findIndex(x => NOSJ.test(x) && !TGL.test(x));
  return i < 0 ? b : [b[i - 1], ...b.slice(i, i + 6)];
}
// Biaya tambahan di Excel: tanpa unit dan Nomor SJ, hanya keterangan (atau nomor polisi) dan harga
function tambahanT1(b) {
  const isi = b.map(x => x.trim()).filter(Boolean);
  if (isi.some(x => NOSJ.test(x) || /total|jumlah|ppn|pph|dpp/i.test(x))) return null;
  const i = isi.findIndex(x => NOPOL.test(x) || /tambah|additional|lembur|over ?time|inap|tol\b|kuli|bongkar|parkir|claim|biaya/i.test(x));
  const harga = i < 0 ? 0 : isi.slice(i + 1).map(x => /^(Rp)?\s*\d[\d.,]*$/i.test(x) ? angka(x) : 0).filter(v => v >= 1000).pop();
  return harga ? ['', '', isi[i], '', harga, '', ''] : null;
}
const rincianT1 = t => {
  const berharga = new Set(), hasil = [];
  pecah(t).forEach(asli => {
    const tambahan = templat() === 'T1' && berharga.size && tambahanT1(asli);
    if (tambahan) return hasil.push(tambahan.map(String));
    const b = luruskanT1(asli);
    if (!(angka(b[3]) > 0) || /total/i.test(b.join(' '))) return;
    if (angka(b[4]) > 0) berharga.add(kunciPol(b[2]));
    // Baris lanjutan satu truk: nomor polisi kosong atau sama, harga kosong
    else if (String(b[4] || '').trim() || !(kunciPol(b[2]) ? berharga.has(kunciPol(b[2])) : berharga.size > 0)) return;
    hasil.push([b[0], b[1], b[2], angka(b[3]), angka(b[4]), b[5], b[6]].map(x => String(x ?? '').trim()));
  });
  return hasil;
};
const templat = () => (customer.find(c => c.CustomerID === $('#fInv').CustomerID.value) || {}).TemplateID || 'T1';
const NOPOL = /^\s*[A-Z]{1,2}\s*\d{1,4}\s*[A-Z]{0,3}\s*$/i, SL = /^\s*\d{4}\/\d{4}\/\d+\s*$/;
const TGL = /^\s*(\d{1,2}[-./ ](jan|feb|mar|apr|mei|may|jun|jul|agu|agt|aug|sep|okt|oct|nov|des|dec)[a-z]*([-./ ]\d{2,4})?|\d{1,2}[-./]\d{1,2}[-./]\d{2,4}|\d{4}[-/]\d{1,2}[-/]\d{1,2}( [\d:]+)?)\s*$/i;
// Tabel disalin utuh: tiap baris dikenali dari nomor polisi atau shipping list, baris judul dan total diabaikan
function rincianLain(teks, t) {
  const satuan = !/^T(3|4|38|39|4[4-7])$/.test(t);
  const hasil = []; let truk = '', tgl = '', harga = 0, ket = '';
  pecah(teks).forEach(baris => {
    const b = baris.map(x => x.trim());
    const iPol = b.findIndex(x => NOPOL.test(x)), iSL = b.findIndex(x => SL.test(x));
    if (satuan ? iSL < 0 : iPol < 0) return;
    if (iPol >= 0) truk = b[iPol];
    const tanggal = b.find(x => TGL.test(x));
    if (tanggal || !satuan) tgl = tanggal || '';
    const mulai = satuan ? iSL : iPol;
    const isAngka = x => !TGL.test(x) && /^(Rp)?\s*\d[\d.,]*$/i.test(x);
    let iUnit = -1, dok = satuan ? b[iSL] : '';
    for (let i = mulai + 1; i < b.length && iUnit < 0; i++) {
      if (isAngka(b[i])) iUnit = i;
      else if (!satuan && !dok && b[i] && !TGL.test(b[i])) dok = b[i];
    }
    if (iUnit < 0) return;
    const iHarga = b.findIndex((x, i) => i > iUnit && isAngka(x) && angka(x) >= 1000);
    if (iHarga >= 0) harga = angka(b[iHarga]); else if (!satuan) return;
    const akhir = b.slice(iUnit + 1).filter(x => /[A-Za-z]{2}/.test(x) && !TGL.test(x) && !/^Rp/i.test(x)).pop() || '';
    // Tanpa harga tetapi ada keterangan yang terdaftar (mis. REGULAR): harga diambil dari daftar harga
    const hk = satuan && iHarga < 0 ? hargaKat(akhir) : 0;
    if (hk) harga = hk;
    ket = satuan ? (iHarga >= 0 || hk ? akhir : ket) : akhir;
    if (/^T(2|3[0-4]|37)$/.test(t)) dok = (b.slice(0, iSL).reverse().find(x => /^\d{5,}$/.test(x)) || '') + '|' + dok;
    const unit = angka(b[iUnit]);
    hasil.push([tgl, dok, truk, unit, satuan ? unit * harga : harga, ket, satuan ? harga : ''].map(String));
  });
  const bersih = hasil.filter(x => +x[3] > 0 && +x[4] > 0);
  // Potongan penjualan (mis. 10%) mengurangi nilai tagihan
  const pot = /POTONGAN PENJUALAN\s*(\d+(?:[.,]\d+)?)\s*%/i.exec(teks);
  if (pot && bersih.length) {
    const nilai = Math.round(bersih.reduce((a, x) => a + +x[4], 0) * Number(pot[1].replace(',', '.')) / 100);
    bersih.push(['', '', '', '0', String(-nilai), 'POTONGAN PENJUALAN ' + pot[1] + '%', '']);
  }
  return bersih;
}
// T10, T11, T13 - T18: tiap baris dikenali dari nomor BSTK atau LANGSIR
function rincianDealer(teks, t) {
  const lift = t === 'T10' || t === 'T11';
  const hasil = []; let truk = '', tgl = '';
  pecah(teks).forEach(baris => {
    const b = baris.map(x => x.trim());
    const iB = b.findIndex(x => /^(3\d{9}|LANGSIR|\d+\/BSTK.*)$/i.test(x.replace(/[.,]/g, '')));
    if (iB < 0) return;
    const pol = b.find(x => NOPOL.test(x)), tanggal = b.find(x => TGL.test(x));
    if (pol) truk = pol;
    if (tanggal) tgl = tanggal;
    const sisa = b.slice(iB + 1).filter(x => x && !TGL.test(x));
    const nilai = x => /^(Rp)?\s*\d[\d.,]*$/i.test(x) ? angka(x) : NaN;
    const n = sisa.map(nilai);
    // Selain T10/T11, nama dealer dan kota ada di kanan kolom jumlah
    const mulaiNama = lift ? 0 : n.findIndex((v, k) => v > 0 && n[k + 1] >= 1000 && v * n[k + 1] === n[k + 2]) + 3;
    const teksSaja = sisa.slice(mulaiNama).filter(x => isNaN(nilai(x)) && /[A-Za-z]{3}/.test(x) && !/^(RANGE|PCX\d*|STD|CBR|PT\.?\s?TUNAS\s?MUDA|CDD)/i.test(x));
    let unit, harga, jumlah, subsidi = 0;
    if (lift) {
      const i = n.indexOf(18000);
      if (i < 2) return;
      harga = n.slice(0, i - 1).find(v => v >= 1000);
      jumlah = n[i - 1]; subsidi = n[i + 1]; unit = n[i + 2];
    } else {
      // Unit x harga = jumlah
      const i = n.findIndex((v, k) => v > 0 && n[k + 1] >= 1000 && v * n[k + 1] === n[k + 2]);
      if (i < 0) return;
      unit = n[i]; harga = n[i + 1]; jumlah = n[i + 2];
    }
    if (!(unit > 0 && jumlah > 0)) return;
    const dealer = (teksSaja[0] || '') + '|' + (teksSaja[1] || '');
    hasil.push([tgl, b[iB].replace(/[.,]/g, ''), truk, unit, jumlah + subsidi, dealer, lift ? [harga, jumlah, subsidi, b.find(x => /^RANGE\s*\d+$/i.test(x)) || '', b.find(x => /^CDD/i.test(x)) || ''].join('|') : harga].map(String));
  });
  return hasil;
}
// T19 - T24: baris dikenali dari nomor SL/SJ, lalu qty x tarif = amount
function rincianKategori(teks) {
  const hasil = [];
  pecah(teks).forEach(baris => {
    const b = baris.map(x => x.trim());
    const iD = b.findIndex(x => SL.test(x) || /^\d{10,13}$/.test(x.replace(/[.,]/g, '')));
    if (iD < 0) return;
    const sisa = b.slice(iD + 1).filter(x => x && !TGL.test(x));
    const n = sisa.map(x => /^(Rp)?\s*\d[\d.,]*$/i.test(x) ? angka(x) : NaN);
    const i = n.findIndex((v, k) => v > 0 && n[k + 1] >= 1000 && v * n[k + 1] === n[k + 2]);
    if (i < 0) return;
    const t = sisa.slice(0, i);
    const ket = [t[0] || '', t.length > 2 ? t[1] : '', t[t.length - 1] || ''].join('|');
    const doc = SL.test(b[iD]) ? b[iD] : b[iD].replace(/[.,]/g, '');
    hasil.push([b.find(x => TGL.test(x)) || '', doc, b.find(x => NOPOL.test(x)) || '', n[i], n[i + 2], ket, n[i + 1]].map(String));
  });
  return hasil;
}
// T25 - T29: sewa, rekap dealer DAW, freight forwarding, sewa + overtime
function rincianKhusus(teks, t) {
  const hasil = []; let tgl = '', pol = '', info = '';
  const nilai = x => /^(Rp)?\s*\d[\d.,]*$/i.test(x) ? angka(x) : NaN;
  const huruf = x => /[A-Za-z]{2}/.test(x) && !TGL.test(x) && !/^Rp/i.test(x);
  pecah(teks).forEach(baris => {
    const b = baris.map(x => x.trim()).filter(x => x && !/^x$/i.test(x));
    const nopol = b.find(x => NOPOL.test(x)), tanggal = b.find(x => TGL.test(x));
    const angkaBaris = b.filter(x => !TGL.test(x)).map(nilai).filter(v => !isNaN(v));
    if (t === 'T25') {
      const tambahan = b.find(x => /additional/i.test(x));
      const periode = b.find(x => /\d{1,2}\/\d{1,2}\/\d{2,4}\s*-/.test(x));
      if (periode) tgl = periode;
      if (tambahan && angkaBaris.length) hasil.push(['', '', '', 0, angkaBaris.pop(), tambahan, '']);
      else if (nopol) {
        const uang = angkaBaris.filter(v => v >= 100000);
        const jml = angkaBaris.slice(angkaBaris.indexOf(uang[0]) + 1).find(v => v < 1000) || 1;
        if (uang.length) hasil.push([tgl, '', nopol, jml, uang[uang.length - 1], '', uang[0]]);
      }
    } else if (t === 'T26') {
      const i = b.findIndex(x => /^\d{11}$/.test(x.replace(/[.,]/g, '')));
      if (i < 0) return;
      if (tanggal) tgl = tanggal;
      const n = b.slice(i + 1).map(nilai);
      const j = n.findIndex(v => v >= 1000);
      if (j < 1) return;
      const nama = b.slice(0, i).filter(huruf);
      // Kolom R, M, P, EM1 dibaca dari baris asli karena yang kosong ikut menentukan posisinya
      const asli = baris.map(x => x.trim()), d = asli.indexOf(b[i]);
      const k = asli.findIndex((x, p) => p > d && nilai(x) >= 1000);
      const tipe = k - d === 6 ? asli.slice(d + 1, d + 5) : [];
      const pas = tipe.reduce((a, x) => a + Number(x || 0), 0) === n[j - 1];
      hasil.push([tgl, b[i].replace(/[.,]/g, ''), nopol || '', n[j - 1], n[j], nama.slice(-2).join('|'), pas ? tipe.join('|') : '']);
    } else if (t === 'T27') {
      const i = b.findIndex(x => /^(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{8,}(\s*[AM]\/T)?$/.test(x));
      // Baris induk dibaca dari teksnya, karena hasil konversi PDF bisa menggabung beberapa isi dalam satu sel
      const satu = b.join(' ').replace(/\s+/g, ' ');
      const kon = /\b[A-Z]{4}\d{7}\b/.exec(satu), kapan = /\b(\d{4}-\d{2}-\d{2}|\d{1,2}-[A-Za-z]{3}-\d{2,4}|\d{1,2}\/\d{1,2}\/\d{4})\b/.exec(satu);
      if (kon || kapan) {
        const lama = info.split('|');
        let [sl, kapal, peti, kirim] = [lama[0] || '', lama[1] || '', lama[2] || '', lama[3] || ''];
        if (kon) {
          const m = /\b(\d{5,8})\b\s*(.*?)\s*$/.exec(satu.slice(0, kon.index));
          sl = m ? m[1] : ''; kapal = m ? m[2] : ''; peti = kon[0]; kirim = '';
        }
        if (kapan) kirim = kapan[0];
        info = [sl, kapal, peti, kirim].join('|'); return;
      }
      if (i < 0) return;
      const n = b.slice(i + 1).map(nilai).filter(v => !isNaN(v));
      if (n.length < 2) return;
      const [qty, total] = n.slice(-2), harga = n.length > 2 ? n[n.length - 3] : total / qty;
      if (qty > 0 && harga >= 1000 && harga * qty === total) {
        const tipe = b[i] + (/^[AM]\/T$/.test(b[i + 1]) ? ' ' + b[i + 1] : '');
        hasil.push(['', tipe, '', qty, total, info.replace(/\|/g, '~'), harga]);
      }
    } else {
      const uang = angkaBaris.filter(v => v >= 100000);
      if (nopol && uang.length && uang[0] >= 5000000) { pol = nopol; hasil.push([b.find(x => /\d+\s*-\s*\d+\//.test(x)) || tanggal || '', '', pol, 1, uang[0], 'SEWA', '||']); return; }
      if (!tanggal || !pol) return;
      const jam = b.filter(x => /^\d{1,2}[:.]\d{2}([:.]\d{2})?(\s*[AP]M)?$/i.test(x)).slice(0, 3);
      const tujuan = b.find(x => huruf(x) && !/overtime|sewa/i.test(x)) || '';
      hasil.push([tanggal, '', '', 0, uang[0] || 0, tujuan, [jam[0] || '', jam[1] || '', jam[2] || ''].join('|')]);
    }
  });
  return hasil.map(x => x.map(String));
}
// T40, T48: tarif x qty = amount
function rincianRate(teks) {
  const hasil = []; let pol = '', sj = '', tgl = '', area = '';
  pecah(teks).forEach(baris => {
    const b = baris.map(x => x.trim()).filter(Boolean);
    const isi = b.filter(x => !TGL.test(x));
    const n = isi.map(x => /^(Rp)?\s*\d[\d.,]*$/i.test(x) ? angka(x) : NaN);
    const i = n.findIndex((v, k) => v >= 1000 && n[k + 1] > 0 && v * n[k + 1] === n[k + 2]);
    if (i < 0) return;
    const nopol = b.find(x => NOPOL.test(x));
    if (nopol) {
      pol = nopol; tgl = b.find(x => TGL.test(x)) || '';
      sj = b.find(x => /^[A-Z]{2,4}\d{4,}$/.test(x)) || '';
    }
    const ket = isi.slice(i + 3).find(x => /[A-Za-z]{2}/.test(x) && !/^(ke|kw|dari)$/i.test(x)) || '';
    // Sub Area Name ada di baris pertama tiap perjalanan
    if (nopol) area = b.find(x => /^W\/H/i.test(x)) || '';
    hasil.push([tgl, sj, pol, n[i + 1], n[i + 2], ket + '|' + area, n[i]].map(String));
  });
  return hasil;
}
// T49 - T51: baris lanjutan hanya berisi barang dan qty, harga ada di baris pertama
function rincianKirim(teks) {
  const hasil = []; let pol = '', tgl = '';
  const angkaSaja = x => /^(Rp)?\s*\d[\d.,]*$/i.test(x);
  pecah(teks).forEach(baris => {
    const b = baris.map(x => x.trim()).filter(x => x && !/^x$/i.test(x));
    if (/total|keterangan|sebanyak/i.test(b.join(' '))) return;
    const q = b.findIndex((x, i) => i >= 2 && /^\d{1,3}$/.test(x) && b[i + 1] && !angkaSaja(b[i + 1]) && !angkaSaja(b[i - 1]) && !angkaSaja(b[i - 2]));
    if (q < 0) return;
    const nopol = b.find(x => NOPOL.test(x)), tanggal = b.find(x => TGL.test(x));
    if (nopol) pol = nopol;
    if (tanggal) tgl = tanggal;
    const harga = b[q + 2] && angkaSaja(b[q + 2]) && angka(b[q + 2]) >= 1000 ? angka(b[q + 2]) : 0;
    const ket = [b[q - 3] || '', b[q - 1], b[q + 1]].join('|');
    hasil.push([tgl, b[q - 2], pol, b[q], harga, ket, ''].map(String));
  });
  return hasil;
}
// Yamaha: bentuk tabel dikenali sendiri, borongan (seperti T38) atau tarif x qty (seperti T40)
function rincianYamaha(teks) {
  const tarif = rincianRate(teks);
  return tarif.length ? tarif : rincianLain(teks, 'T38');
}
// T52: tiap baris berisi area, jumlah unit, dan jumlah rupiah; baris judul dan total dilewati
function rincianT52(teks) {
  return pecah(teks).map(baris => {
    const b = baris.map(x => x.trim()).filter(Boolean);
    const i = b.findIndex(x => /[A-Za-z]{2}/.test(x) && !/^Rp/i.test(x));
    if (i < 0 || /total|terbilang|sebanyak|^area$|^sj /i.test(b[i])) return null;
    const angkaNya = b.slice(i + 1).filter(x => /^(Rp)?\.?\s*\d[\d.,]*(,-)?$/i.test(x)).map(x => angka(x.replace(/[.,](00|-)$/, '')));
    return angkaNya.length < 2 ? null : ['', '', '', String(angkaNya[0]), String(angkaNya[angkaNya.length - 1]), b[i], ''];
  }).filter(Boolean);
}
const rincian = teks => templat() === 'T52' ? rincianT52(teks) : /^T(38|39|40|48)$/.test(templat()) ? rincianYamaha(teks) : /^T(49|5[01])$/.test(templat()) ? rincianKirim(teks) : /^T(2[5-9]|3[56])$/.test(templat()) ? rincianKhusus(teks, templat()) : /^T(19|2[0-4])$/.test(templat()) ? rincianKategori(teks) : /^T1[013-8]$/.test(templat()) ? rincianDealer(teks, templat()) : templat() === 'T1' ? rincianT1(teks) : rincianLain(teks, templat());
$('#fInv').CustomerID.onchange = () => {
  const t = templat();
  if (cara() === 'ketik') gambarGrid([]); else { jenisGrid = ''; $('#grid').innerHTML = ''; $('#potong').value = ''; $('#fInv').teks.required = true; }
  $('#petunjuk').textContent = t === 'T52' ? 'T52: blok tabel di Excel (NO, AREA, UNIT, JUMLAH), salin, lalu tempel di sini.' : /^T4[45]$/.test(t) ? t + ': blok tabel di Excel (NO., NO.POLISI, JUMLAH TRUK, JUMLAH), salin, lalu tempel di sini.' : t === 'T1' ? 'T1: tempel 7 kolom: Tanggal SJ, Nomor SJ, Nomor Polisi, Unit, Harga, Kota, Kap.'
    : t + ': blok seluruh tabel rincian di Excel (dari kolom No. sampai Ket.), salin, lalu tempel di sini.';
  isiBank();
  isiPilihHarga();
  hitung();
};
function isiBank() {
  const c = customer.find(x => x.CustomerID === $('#fInv').CustomerID.value);
  $('#infoBank').value = c && c.NamaBank ? c.NamaBank + ' - ' + c.NoRek : '';
}
// "01/09/2026 - 30/09/2026" menjadi "01-30 September 2026"
function tulisPeriode(t) {
  const bulan = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*-\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(t);
  if (!m) return '';
  const th = y => y.length === 2 ? '20' + y : y, dd = d => d.padStart(2, '0');
  const akhir = `${dd(m[4])} ${bulan[m[5] - 1]} ${th(m[6])}`;
  if (+m[2] === +m[5] && th(m[3]) === th(m[6])) return `${dd(m[1])}-${akhir}`;
  return `${dd(m[1])} ${bulan[m[2] - 1]}${th(m[3]) === th(m[6]) ? '' : ' ' + th(m[3])} - ${akhir}`;
}
// Contoh keterangan yang akan tercetak; aturan resminya ada di server (keterangan_)
function lihatKet() {
  const f = $('#fInv'), c = customer.find(x => x.CustomerID === f.CustomerID.value);
  if (c && c.TemplateID === 'T52') {
    $('#infoKet').textContent = (f.Keterangan.value ? 'Keterangan di invoice: ' + f.Keterangan.value + ' SEBANYAK ' + total(barisAktif(), x => x[3]) + ' UNIT' : 'Pilih keterangan dulu.') + ' · Di bawah kolom AREA: ' + sj52();
    return;
  }
  let teks = f.Keterangan.value.trim() || (c && (c.Keterangan || c.KetBawaan)) || '';
  const sewaTruk = { T44: 'BIAYA SEWA WJ DARI FACTORY WJ - DC KARAWANG', T45: 'BIAYA SEWA KURAIRE DARI YIMM KE PONDOK UNGU' };
  if (!teks && c && sewaTruk[c.TemplateID]) teks = sewaTruk[c.TemplateID] + ' SEBANYAK ' + barisAktif().reduce((t, x) => t + +x[3], 0) + ' TRUK';
  if (!c || !teks) { $('#infoKet').textContent = c ? 'Keterangan di invoice: otomatis dari rincian' : ''; return; }
  const baris = barisAktif(), unit = baris.reduce((t, x) => t + +x[3], 0);
  const bulan = ['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];
  const m = baris.map(x => /(\d{1,2})\s*-\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(x[0])).find(Boolean);
  const periode = m ? `${m[1].padStart(2, '0')} - ${m[2].padStart(2, '0')} ${bulan[m[3] - 1]} ${m[4].length === 2 ? '20' + m[4] : m[4]}` : '';
  teks = teks.toUpperCase().replace(/\b0 UNIT\b/g, unit + ' UNIT').replace(/SEWA \d+ UNIT TRUCK/, s => unit ? `SEWA ${unit} UNIT TRUCK` : s)
    .replace(/PERIODE \d{1,2} ?- ?\d{1,2} [A-Z]+( \d{4})?/, periode ? 'PERIODE ' + periode : '');
  $('#infoKet').textContent = 'Keterangan di invoice: ' + teks;
}
function hitung() {
  isiPeriode52();
  if (!$('#fInv').CustomerID.value) { $('#cekHarga').textContent = ''; $('#hitung').textContent = 'Pilih customer dulu, baru angkanya dihitung.'; return; }
  lihatKet();
  const r = barisAktif();
  cekHarga(r);
  $('#hitung').textContent = (barisCentang().length ? 'Dicentang: ' : '') + r.length + ' baris terbaca | ' + r.reduce((t, x) => t + +x[3], 0) + ' unit | Nilai jasa Rp ' + rp(r.reduce((t, x) => t + +x[4], 0));
}
function isiPilihCustomer() {
  if (ubahId) return;
  const sel = $('#fInv').CustomerID, lama = sel.value;
  sel.innerHTML = '<option value="">Pilih customer</option>' + customer.filter(c => c.Aktif === 'YA' && /^T([1-9]|1[013-9]|2\d|3\d|40|4[4-9]|5[012])$/.test(c.TemplateID))
    .sort((a, b) => a.Nama.localeCompare(b.Nama)).map(c => `<option value="${esc(c.CustomerID)}">${esc(c.Nama)}</option>`).join('');
  sel.value = lama;
}
async function muatInvoice() {
  isiPilihCustomer();
  invoice = await api('invoice.list');
  tampilInvoice();
  if ($('#fInv').CustomerID.value) lihatKet();
}
// Customer, daftar harga, dan invoice diminta sekaligus, tidak antre satu-satu
async function muatAwal() {
  const [c, h, d] = await Promise.all([api('customer.list'), api('harga.list'), api(saya.Peran === 'Supervisor' ? 'bayar.data' : 'invoice.list')]);
  customer = c; harga = h;
  tabelCustomer(); isiPilihCustomer(); tampilHarga(); isiPilihHarga();
  await muatBayar(d);
  kartu();
}
const BULAN_NAMA = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
let bulanPilih = ''; // kosong = bulan berjalan
let saring = {};
const urutNomor = (a, b) => b.Tanggal.slice(0, 7).localeCompare(a.Tanggal.slice(0, 7)) || parseInt(b.NoInvoice, 10) - parseInt(a.NoInvoice, 10);
// Baris pencarian di bawah judul kolom
function barisSaring() {
  const isian = (k, tulis) => `<input type="search" data-saring="${k}" list="dlInv${k}" value="${esc(saring[k])}" placeholder="${tulis}" aria-label="Cari ${k}" autocomplete="off">`;
  const kalender = k => `<input type="date" data-saring="${k}" value="${esc(saring[k])}" aria-label="Cari ${k}">`;
  const status = ['Belum Bayar', 'Sebagian', 'Sudah Bayar', 'Batal Permanen'].map(s => `<option ${saring.Status === s ? 'selected' : ''}>${s}</option>`).join('');
  return `<tr class="saring"><th><th>${isian('NoInvoice', '🔍 nomor')}<th>${kalender('Tanggal')}<th>${isian('Nama', '🔍 nama')}` +
    `<th>${isian('TotalTagihan', '🔍')}<th>${isian('PPN', '🔍')}<th>${isian('PPh23', '🔍')}<th>${kalender('JatuhTempo')}` +
    `<th><select data-saring="Status" aria-label="Cari status"><option value="">Semua</option>${status}</select>` +
    `<th><button type="button" data-bersih>✕ Hapus pencarian</button><th>${isian('PIC', '🔍 PIC')}</tr>`;
}
// Tanggal bisa dicari sebagai 28/12/2026, 2026-12-28, atau "desember"
const tglCari = t => t ? `${t} ${t.split('-').reverse().join('/')} ${BULAN_NAMA[t.slice(5, 7) - 1]} ${t.slice(0, 4)}`.toLowerCase() : '';
function cocokSaring(x) {
  return Object.entries(saring).every(([k, v]) => {
    const q = v.trim().toLowerCase();
    if (!q) return true;
    if (k === 'Status') return (x.Status === 'Lunas' ? 'sudah bayar' : x.Status.toLowerCase()) === q;
    if (k === 'Tanggal' || k === 'JatuhTempo') return tglCari(x[k]).includes(q);
    if (['TotalTagihan', 'PPN', 'PPh23'].includes(k)) return String(x[k] || 0).includes(q.replace(/\D/g, ''));
    return String((k === 'PIC' ? x.PIC || x.DibuatOleh : x[k]) || '').toLowerCase().includes(q);
  });
}
function tampilDariAwal() { $('#tInv').dataset.awal = '1'; tampilInvoice(); }
function tampilInvoice() {
  kartu();
  const sup = saya.Peran === 'Supervisor';
  const sah = invoice.filter(x => x.Status !== 'Batal');
  const kini = new Date().toLocaleDateString('sv-SE').slice(0, 7);
  const pilih = bulanPilih || kini;
  $('#bulanInv').innerHTML = [...new Set([kini, pilih, ...sah.map(x => x.Tanggal.slice(0, 7))])].filter(b => b !== 'semua').sort().reverse()
    .map(b => `<option value="${b}">${BULAN_NAMA[b.slice(5) - 1]} ${b.slice(0, 4)}${b === kini ? ' (bulan berjalan)' : ''}</option>`).join('') + '<option value="semua">Semua bulan</option>';
  $('#bulanInv').value = pilih;
  // Saat mencari, semua bulan ikut diperiksa
  const mencari = Object.values(saring).some(v => v);
  const P = PP.inv;
  if (P && P.mode !== 'tanggal') { P.atur(pilih === 'semua' ? 'semua' : 'bulan'); if (pilih !== 'semua') P.set(pilih); }
  const daftar = sah.filter(x => mencari ? cocokSaring(x) : P && P.mode === 'tanggal' ? P.cocok(x.Tanggal) : pilih === 'semua' || x.Tanggal.slice(0, 7) === pilih)
    .sort(urutNomor);
  $('#infoSaring').textContent = mencari ? daftar.length + ' invoice ditemukan (dicari di semua bulan)' : '';
  const nilaiKolom = { NoInvoice: x => x.NoInvoice, Nama: x => x.Nama, TotalTagihan: x => rp(x.TotalTagihan), PPN: x => rp(x.PPN || 0), PPh23: x => rp(x.PPh23), PIC: x => x.PIC || x.DibuatOleh };
  Object.entries(nilaiKolom).forEach(([k, ambil]) => {
    let el = $('#dlInv' + k);
    if (!el) { el = document.createElement('datalist'); el.id = 'dlInv' + k; document.body.append(el); }
    const isi = opsi(sah.map(ambil));
    if (el.dataset.isi !== isi) { el.dataset.isi = isi; el.innerHTML = isi; }
  });
  $('#alatInv').hidden = !sup;
  const isi = (daftar.map(x =>
    `<tr><td>${sup ? `<input type="checkbox" class="pilih" value="${esc(x.InvoiceID)}">` : ''}<td>${esc(x.NoInvoice)}<td>${esc(x.Tanggal)}<td>${esc(x.Nama)}<td>${rp(x.TotalTagihan)}<td>${rp(x.PPN || 0)}<td>${rp(x.PPh23)}<td>${esc(x.JatuhTempo)}<td>${statusHtml(x)}<td>` +
    `<button data-pdf="${esc(x.InvoiceID)}">PDF</button> <button data-xlsx="${esc(x.InvoiceID)}">⬇ Excel</button> ${tombolRevisi(x)} ${tombolTgl(x)}` + (sup ? ` <button data-batal="${esc(x.InvoiceID)}">Batal</button>` : '') + `<td>${esc(x.PIC || x.DibuatOleh)}</tr>`).join('')
    || `<tr><td colspan="11">${mencari ? 'Tidak ada invoice yang cocok.' : 'Belum ada invoice di bulan ini.'}</tr>`);
  const tabel = $('#tInv'), cari = tabel.querySelector('tr.saring');
  if (cari && cari.dataset.peran === saya.Peran) {
    // Baris pencarian dibiarkan supaya daftar pilihan dan kursor tidak hilang saat mengetik
    cari.querySelectorAll('[data-saring]').forEach(el => { if (el !== document.activeElement) el.value = saring[el.dataset.saring] || ''; });
    while (cari.nextElementSibling) cari.nextElementSibling.remove();
    cari.insertAdjacentHTML('afterend', isi);
    if ($('#halIni')) $('#halIni').checked = false;
  } else {
    tabel.innerHTML = '<tr><th>' + (sup ? '<input type="checkbox" id="halIni" title="Centang halaman ini">' : '') + '<th>No. Invoice<th>Tanggal<th>Customer<th>Tagihan<th>PPN<th>PPh 23<th>Jatuh tempo<th>Status<th><th>PIC</tr>' + barisSaring() + isi;
    tabel.querySelector('tr.saring').dataset.peran = saya.Peran;
  }
  kartu();
}
// Daftar langsung diperbarui di layar, tidak perlu memuat ulang dari server
// Tombol Batal di satu baris: pilih input ulang (dihapus) atau permanen (nomor tetap terpakai)
function pilihBatal(id) {
  const x = invoice.find(i => i.InvoiceID === id);
  if (!x || !invAktif(x)) return hapusInvoiceUI([id]);
  const kotak = $('#pilihBatal');
  $('#batalNomor').textContent = x.NoInvoice + ' · ' + x.Nama;
  kotak.hidden = false;
  const tutup = () => { kotak.hidden = true; };
  $('#batalTutup').onclick = tutup;
  $('#batalUlang').onclick = () => { tutup(); hapusInvoiceUI([id]); };
  $('#batalTetap').onclick = async () => {
    tutup();
    if (!confirm('Batal permanen ' + x.NoInvoice + '?\nSemua nilainya menjadi 0 dan tidak bisa dikembalikan.')) return;
    try {
      Object.assign(x, await api('invoice.permanen', { id }));
      tampilInvoice(); pesan(x.NoInvoice + ' dibatalkan permanen');
      muatInvoice().catch(() => {});
    } catch (_) {}
  };
}
async function hapusInvoiceUI(ids) {
  if (!ids.length) return pesan('Centang invoice dulu');
  if (!confirm('Hapus ' + ids.length + ' invoice?')) return;
  pesan('Menghapus...');
  $('#hapusPilih').disabled = true;
  try {
    await api('invoice.batal', { ids });
    invoice = invoice.filter(x => !ids.includes(x.InvoiceID));
    tampilInvoice();
    pesan(ids.length + ' invoice dihapus');
  } catch (_) {} finally { $('#hapusPilih').disabled = false; }
}
async function buatPdf(id, diam) {
  $('#unduh').textContent = 'Menyiapkan PDF...';
  try {
    const r = await api('invoice.pdf', { id }, diam);
    $('#unduh').innerHTML = `<a class="panel" download="${esc(r.nama)}" href="data:application/pdf;base64,${r.isi}">⬇ Unduh ${esc(r.nama)}</a>`;
    $('#unduh').scrollIntoView();
  } catch (_) { $('#unduh').textContent = ''; }
}
$('#fInv').teks.oninput = hitung;
$('#fInv').Keterangan.oninput = lihatKet;
$('#tInv').oninput = e => {
  const k = e.target.dataset.saring;
  const v = e.target.value;
  // Saat tahun baru diketik sebagian (0002, 0020) pencarian ditunda
  if (!k || v === (saring[k] || '') || (e.target.type === 'date' && v && v < '2000')) return;
  saring[k] = v; tampilDariAwal();
};
$('#tInv').onclick = async e => {
  if (e.target.hasAttribute('data-bersih')) { saring = {}; return tampilDariAwal(); }
  const { pdf, batal, ubah, lunas, xlsx, izin, tgl } = e.target.dataset;
  if (xlsx) buatExcel(xlsx);
  if (izin) mintaIzin(izin);
  if (pdf) buatPdf(pdf);
  if (ubah) ubahInvoice(ubah);
  if (tgl) isiTglDiterima(tgl);
  if (lunas) tandaiBayar(lunas, e.target);
  if (batal) pilihBatal(batal);
  if (e.target.id === 'halIni') document.querySelectorAll('#tInv tr:not([hidden]) .pilih').forEach(c => c.checked = e.target.checked);
};
// Pratinjau disiapkan diam-diam sejak data selesai diisi, agar saat tombolnya ditekan langsung tampil
let prSiap = null, prTunda;
function siapkanPratinjau() {
  const f = $('#fInv');
  if (!token || drafId || (!ubahId && !f.CustomerID.value) || (cara() === 'tempel' && gridTerisi())) return;
  if (templat() === 'T52' && !$('#periode52').value) return;
  const d = Object.fromEntries(new FormData(f));
  d.rinci = barisAktif(); delete d.teks; delete d.cara;
  if (ubahId) d.InvoiceID = ubahId;
  const kunci = JSON.stringify(d);
  if (!d.rinci.length || (prSiap && prSiap.kunci === kunci && Date.now() - prSiap.waktu < 60000)) return;
  prSiap = { kunci, waktu: Date.now(), janji: api('invoice.pratinjau', d, true) };
  prSiap.janji.catch(() => {});
}
['input', 'change', 'click'].forEach(jenis => $('#fInv').addEventListener(jenis, e => {
  if (e.target.closest('[type=submit], .utama')) return;
  clearTimeout(prTunda); prTunda = setTimeout(siapkanPratinjau, 1200);
}));
async function ambilPratinjau(d) {
  clearTimeout(prTunda);
  if (prSiap && prSiap.kunci === JSON.stringify(d) && Date.now() - prSiap.waktu < 60000) {
    tandaSibuk(1);
    try { return await prSiap.janji; } catch (_) { prSiap = null; } finally { tandaSibuk(-1); }
  }
  return api('invoice.pratinjau', d);
}
onKirim('#fInv', async (d, f) => {
  if (!ubahId && !d.CustomerID) return pesan('Pilih customer dari daftar dulu');
  const pilih = barisCentang();
  if (drafId && !pilih.length && barisBerisi().length) return pesan('Centang baris yang sudah siap ditagih. Untuk semuanya, centang kotak di judul tabel.');
  // Sisa tempelan di kotak dimasukkan dulu ke tabel
  if (!pilih.length && cara() === 'tempel' && gridTerisi() && f.teks.value.trim() && !tempelKeTabel()) return aturCara('tempel');
  if (pilih.length) {
    const kosong = pilih.find(tr => !barisGrid([tr]).length);
    if (kosong) return pesan('Baris ke-' + kosong.rowIndex + ' dicentang tetapi belum lengkap (unit atau harga kosong)');
    // Yang tidak dicentang kembali ke draf, nomor urut tidak ikut dibawa
    const tinggal = barisBerisi().filter(tr => !pilih.includes(tr)), isi = isiDraf(tinggal);
    isi.Urut = '';
    if (tinggal.length || isi.teks.trim()) d.Sisa = { isi, Baris: tinggal.length + pecah(isi.teks).length };
  }
  if (templat() === 'T52' && !$('#periode52').value) return pesan('Pilih dulu keterangan periode 0, 1, atau 2');
  d.rinci = barisAktif(); delete d.teks; delete d.cara;
  if (ubahId) d.InvoiceID = ubahId;
  else if (drafId) { d.DrafID = drafId; d.Versi = drafVersi; }
  // Lihat dulu hasilnya; disimpan hanya setelah disetujui
  const lihat = await ambilPratinjau(d);
  if (!await setujuiPratinjau(lihat.html, ubahId)) return;
  const r = await api('invoice.simpan', d);
  prSiap = null;
  pesan((ubahId ? 'Perubahan tersimpan: ' : 'Tersimpan: ') + r.NoInvoice + (d.Sisa ? '. ' + d.Sisa.Baris + ' baris yang belum siap tetap di draf.' : ''));
  formBaru();
  $('#fNomor').reset(); $('#hasilNomor').textContent = '';
  muatNomor();
  if (bulanPilih !== 'semua') bulanPilih = r.Tanggal.slice(0, 7);
  muatDraf();
  muatInvoice().catch(() => {});
  buatPdf(r.InvoiceID, true); // PDF disiapkan di belakang, layar langsung bisa dipakai
});

/* Tabel ketik / ubah. Satu kolom: [judul, nomor isian (0-6), bagian ke-, jenis]
   jenis: t teks, q jumlah unit, p harga satuan, j nilai (unit x harga), n angka lain */
let ubahId = '', jenisGrid = '';
const KOL = {
  T1: [['Tanggal SJ',0,null,'d'],['Nomor SJ',1],['Nomor Polisi',2],['Unit',3,null,'q'],['Harga',4,null,'n'],['Kota',5],['Kap',6]],
  borong: [['Tanggal',0,null,'d'],['No. Polisi',2],['No. SL / Surat Jalan',1],['Unit',3,null,'q'],['Harga',4,null,'n'],['Keterangan',5]],
  satuan: [['No. Truk',2],['Shipping List',1],['Tanggal',0,null,'d'],['Unit',3,null,'q'],['Harga / Unit',6,null,'p'],['Jumlah',4,null,'j'],['Ket.',5]],
  satuanDO: [['No. Truk',2],['No. DO',1,0],['Shipping List',1,1],['Tanggal',0,null,'d'],['Unit',3,null,'q'],['Harga / Unit',6,null,'p'],['Jumlah',4,null,'j'],['Ket.',5]],
  dealer: [['No. Polisi',2],['BSTK',1],['Tanggal',0,null,'d'],['Nama Dealer',5,0],['Kota',5,1],['Unit',3,null,'q'],['Harga',6,null,'p'],['Jumlah',4,null,'j']],
  lift: [['No. Polisi',2],['BSTK',1],['Tanggal',0,null,'d'],['Nama Dealer',5,0],['Kota',5,1],['Unit',3,null,'q'],['Harga',6,0,'p'],['Jumlah',6,1,'n'],['Subsidi Lift',6,2,'n'],['Total',4,null,'j'],['Range',6,3],['Jenis Truk',6,4]],
  kategori: [['No. Polisi',2],['No. SL',1],['Tanggal',0,null,'d'],['Tujuan',5,0],['Kategori',5,2],['Qty',3,null,'q'],['Tarif',6,null,'p'],['Amount',4,null,'j']],
  kategoriKota: [['No. Polisi',2],['No. SJ',1],['Tanggal',0,null,'d'],['Tujuan',5,0],['Kota',5,1],['Kategori',5,2],['Qty',3,null,'q'],['Tarif',6,null,'p'],['Amount',4,null,'j']],
  T52: [['Area',5],['Unit',3,null,'q'],['Jumlah (Rp)',4,null,'n']],
  truk: [['No. Polisi',2],['Jumlah Truk',3,null,'q'],['Jumlah (Rp)',4,null,'n']],
  T25: [['Periode',0],['No. Polisi',2],['Tarif / Truk',6,null,'p'],['Jumlah Truk',3,null,'q'],['Total',4,null,'j'],['Biaya tambahan (No. Polisi kosong)',5]],
  T26: [['Tanggal',0,null,'d'],['Kota',5,0],['Nama Dealer',5,1],['No. Surat Jalan',1],['No. Polisi',2],['Unit',3,null,'q'],['Jumlah',4,null,'n'],['R',6,0,'n'],['M',6,1,'n'],['P',6,2,'n'],['EM1',6,3,'n']],
  T27: [['No SL Fysis',5,0],['Kapal',5,1],['No Container',5,2],['Tgl Shipping',5,3,'d'],['Tipe',1],['@ Cost',6,null,'p'],['Qty',3,null,'q'],['Total',4,null,'j']],
  // T28, T29, T35, T36: sama dengan kolom Excel. Isinya dipetakan oleh keSelSewa / dariSelSewa
  sewa: [['Tanggal',0,null,'w'],['No. Pol',2],['Harga Sewa',4,null,'n'],['Tujuan',5],['Jam Berangkat',6,0,'t'],['Overtime Mulai',6,1,'t'],['Overtime Selesai',6,2,'t'],['Tarif',4,null,'n'],['Ket. (otomatis)',3,null,'k']],
  rate: [['No. Polisi',2],['No. SJ',1],['Tanggal',0,null,'d'],['Rate',6,null,'p'],['Qty',3,null,'q'],['Amount',4,null,'j'],['Keterangan',5,0],['Sub Area',5,1]],
  kirim: [['Tanggal',0,null,'d'],['No. Polisi',2],['Deskripsi',5,0],['No. SJ',1],['Penerima',5,1],['Qty',3,null,'q'],['Tujuan',5,2],['Harga (kosong = satu kiriman)',4,null,'n']]
};
function jenisDari(t, rows) {
  if (/^T(38|39|40|48)$/.test(t)) return (rows.length ? Number(rows[0][6]) : /^T4[08]$/.test(t)) ? 'rate' : 'borong';
  if (t === 'T52') return 'T52';
  if (t === 'T44' || t === 'T45') return 'truk';
  if (t === 'T1' || t === 'T25' || t === 'T26' || t === 'T27') return t;
  if (/^T(28|29|35|36)$/.test(t)) return 'sewa';
  if (/^T1[01]$/.test(t)) return 'lift';
  if (/^T1[3-8]$/.test(t)) return 'dealer';
  if (/^T(19|2[01])$/.test(t)) return 'kategori';
  if (/^T2[2-4]$/.test(t)) return 'kategoriKota';
  if (/^T(49|5[01])$/.test(t)) return 'kirim';
  if (/^T(3|4|4[4-7])$/.test(t)) return 'borong';
  return /^T(2|3[0-4]|37)$/.test(t) ? 'satuanDO' : 'satuan';
}
const pemisah = i => jenisGrid === 'T27' && i === 5 ? '~' : '|';
const adaPotongan = () => ['borong', 'satuan', 'satuanDO'].includes(jenisGrid);
const cara = () => $('#fInv').querySelector('[name=cara]:checked').value;
const BLN = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
// Tulisan tanggal (28/12/2026, 9-Dec, 2026-12-28) menjadi isian kalender; '' bila tidak dikenali
function isoTgl(t) {
  const s = String(t || '').trim(), th = ($('#fInv').Tanggal.value || new Date().toLocaleDateString('sv-SE')).slice(0, 4);
  let m, y, b, d;
  if ((m = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/.exec(s))) [, y, b, d] = m;
  else if ((m = /^(\d{1,2})[-.\/ ](\d{1,2})[-.\/ ](\d{4}|\d{2})$/.exec(s))) [, d, b, y] = m;
  else if ((m = /^(\d{1,2})[-.\/ ]([a-z]{3})[a-z]*(?:[-.\/ ](\d{4}|\d{2}))?$/i.exec(s))) { d = m[1]; b = BLN[m[2].toLowerCase()]; y = m[3] || th; }
  else return '';
  if (!(+b >= 1 && +b <= 12 && +d >= 1 && +d <= 31)) return '';
  return `${String(y).length === 2 ? '20' + y : y}-${String(b).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function nilaiInput(el, jenis) {
  if (jenis !== 'd' || el.type !== 'date') return el.value.trim();
  if (!el.value) return '';
  // Tanggal yang tidak diganti tetap ditulis seperti aslinya
  if (el.dataset.asli && isoTgl(el.dataset.asli) === el.value) return el.dataset.asli;
  return el.value.split('-').reverse().join('/');
}
function barisHtml(isi) {
  return '<tr>' + KOL[jenisGrid].map((k, n) => {
    const v = isi[n] ?? '', iso = k[3] === 'd' ? isoTgl(v) : '';
    const atribut = k[3] === 'd' && (iso || !v) ? `type="date" value="${iso}" data-asli="${esc(v)}"`
      : `value="${esc(v)}"` + ('qpjn'.includes(k[3] || '-') ? ' class="angka" inputmode="numeric"' : '')
        + (k[3] === 't' ? ' list="dlJam" autocomplete="off" inputmode="numeric" placeholder="jam"' : '') + (k[3] === 'k' ? ' readonly tabindex="-1"' : '')
        + (jenisGrid === 'sewa' && n === 3 ? ' list="dlTujuan" autocomplete="off" style="min-width:320px"' : '') + (jenisGrid === 'sewa' && k[3] === 'w' ? ' placeholder="tgl" style="min-width:110px"' : '');
    const combo = jenisGrid === 'sewa' ? '' : /^(Ket\.|Keterangan|Kategori|Tipe)$/.test(k[0]) ? 'dlKat' : /^(Tujuan|Kota)$/.test(k[0]) ? 'dlKota' : k[0] === 'Area' ? 'dlArea' : '';
    return `<td><input data-n="${n}" aria-label="${esc(k[0])}" ${atribut}${combo ? ` list="${combo}" autocomplete="off"` : ''}>`;
  }).join('') + '<td><button type="button" data-buang title="Hapus baris">✕</button></tr>';
}
// Format ini harganya per truk: baris lanjutan dengan nomor polisi sama boleh tanpa harga
const perTruk = () => jenisGrid === 'T1' || jenisGrid === 'borong';
const keSel = r => jenisGrid === 'sewa' ? keSelSewa(r) : KOL[jenisGrid].map(([, i, b, j]) => {
  const v = String((b == null ? r[i] : String(r[i] ?? '').split(pemisah(i))[b]) ?? '');
  if (perTruk() && (i === 3 || i === 4) && v === '0') return '';
  return j && j !== 'q' && j !== 'd' && /^\d+$/.test(v) ? rp(v) : v;
});
function gambarGrid(rows) {
  const t = templat();
  $('#potong').value = '';
  if (!$('#fInv').CustomerID.value) { jenisGrid = ''; $('#grid').innerHTML = '<tr><th>Pilih customer dulu, kolomnya akan muncul sesuai format.</tr>'; $('#kotakPotong').style.display = 'none'; return; }
  jenisGrid = jenisDari(t, rows);
  const isi = rows.filter(r => {
    const pot = String(r[5]).startsWith('POTONGAN') && Number(r[4]) < 0;
    if (pot) $('#potong').value = (/(\d+(?:[.,]\d+)?)\s*%/.exec(r[5]) || [])[1] || '';
    return !pot;
  }).map(keSel);
  if (!isi.length) isi.push([]);
  $('#grid').innerHTML = '<tr>' + KOL[jenisGrid].map(k => '<th>' + k[0]).join('') + '<th></tr>' + isi.map(barisHtml).join('');
  $('#kotakPotong').style.display = adaPotongan() ? 'flex' : 'none';
  $('#tambahBiaya').hidden = jenisGrid !== 'T1';
  $('#alatSewa').hidden = jenisGrid !== 'sewa';
  if (jenisGrid === 'sewa') siapkanSewa();
}
function barisGrid(daftar) {
  if (!jenisGrid) return [];
  const kol = KOL[jenisGrid], hasil = [];
  (daftar || [...$('#grid').rows].slice(1)).forEach(tr => {
    const v = [...tr.querySelectorAll('input[data-n]')].map((x, n) => nilaiInput(x, kol[n][3]));
    if (jenisGrid === 'sewa') { const r = dariSelSewa(v); if (r) hasil.push(r); return; }
    // Sewa truk T44/T45: baris tanpa nomor polisi belum diisi, angkanya hanya salinan baris atas
    if (jenisGrid === 'truk' && !v[0]) return;
    // Baris tanpa unit dan tanpa nilai dianggap kosong
    if (!kol.some(([, i, , j], n) => v[n] && (i === 3 || i === 4 || (jenisGrid === 'sewa' && i === 5) || (jenisGrid === 'kirim' && i === 1)))) return;
    const r = ['', '', '', '', '', '', ''];
    kol.forEach(([, i, b, j], n) => {
      const x = j && j !== 'd' ? (v[n] ? String(angka(v[n])) : '') : v[n];
      if (b == null) r[i] = x;
      else { const p = r[i] ? r[i].split(pemisah(i)) : []; while (p.length <= b) p.push(''); p[b] = x; r[i] = p.join(pemisah(i)); }
    });
    r[3] = r[3] || '0'; r[4] = r[4] || '0';
    hasil.push(r);
  });
  const persen = Number($('#potong').value.replace(',', '.'));
  if (adaPotongan() && persen > 0 && hasil.length) {
    const nilai = Math.round(hasil.reduce((a, x) => a + +x[4], 0) * persen / 100);
    hasil.push(['', '', '', '0', String(-nilai), 'POTONGAN PENJUALAN ' + $('#potong').value + '%', '']);
  }
  return hasil;
}
// Tabel adalah tempat penampungan: tempelan baru dari Excel ditambahkan di bawah isi yang sudah ada
const barisAktif = () => barisCentang().length ? barisGrid(barisCentang()) : cara() === 'ketik' ? barisGrid() : gridTerisi() ? barisGrid().concat(rincian($('#fInv').teks.value)) : rincian($('#fInv').teks.value);
function aturCara(nilai) {
  const f = $('#fInv'), ketik = nilai === 'ketik';
  f.querySelector(`[name=cara][value=${nilai}]`).checked = true;
  f.teks.hidden = ketik; f.teks.required = !ketik && !gridTerisi();
  $('#kotakGrid').hidden = !ketik; $('#petunjuk').hidden = ketik;
}
$('#caraInv').onchange = e => {
  // Hasil tempelan dibawa ke tabel supaya bisa diperiksa dan dibetulkan
  if (e.target.value === 'ketik') {
    if ($('#fInv').teks.value.trim() && $('#fInv').CustomerID.value) { if (!tempelKeTabel()) return aturCara('tempel'); }
    else if (!gridTerisi()) gambarGrid([]);
  }
  aturCara(e.target.value);
  if (e.target.value === 'tempel' && gridTerisi()) pesan('Isi tabel tetap tersimpan. Tempelan baru akan ditambahkan di bawahnya.');
  hitung();
};
// T1: baris biaya tambahan hanya berisi keterangan dan harga, ikut nomor polisi di atasnya
$('#tambahBiaya').onclick = () => {
  $('#grid').tBodies[0].insertAdjacentHTML('beforeend', barisHtml(['', '', 'TAMBAHAN', '', '', '', '']));
  const tr = $('#grid').rows[$('#grid').rows.length - 1];
  tr.querySelector('[data-n="4"]').focus();
};
$('#tambahBaris').onclick = () => {
  if (!jenisGrid) return pesan('Pilih customer dulu');
  if (jenisGrid === 'sewa') return tambahSewa();
  const kol = KOL[jenisGrid];
  const akhir = $('#grid').rows.length > 1 ? [...$('#grid').rows[$('#grid').rows.length - 1].querySelectorAll('input[data-n]')].map((x, n) => nilaiInput(x, kol[n][3])) : [];
  // Disalin dari baris sebelumnya: tanggal, nomor polisi, harga satuan, dan kota/kap (format per truk)
  $('#grid').tBodies[0].insertAdjacentHTML('beforeend', barisHtml(kol.map(([, i, , j], n) =>
    jenisGrid === 'truk' ? (n ? akhir[n] : '') : i === 0 || i === 2 || j === 'p' || (perTruk() && (i === 5 || i === 6)) || (jenisGrid === 'T27' && i === 5) ? akhir[n] : '')));
};
// Angka uang diberi titik ribuan: 3810000 menjadi 3.810.000
function titik(el) {
  const k = el.dataset.n !== undefined && KOL[jenisGrid][el.dataset.n];
  if (jenisGrid === 'sewa' && k) rapikanSewa(el, k[3]);
  if (k && 'pjn'.includes(k[3] || '-') && el.value.trim()) el.value = rp(angka(el.value));
}
$('#grid').onchange = e => e.target.type === 'checkbox' ? centang(e.target) : titik(e.target);
$('#grid').oninput = e => {
  if (e.target.type === 'checkbox') return;
  const tr = e.target.closest('tr'), kol = KOL[jenisGrid], diubah = kol[e.target.dataset.n];
  const sel = n => tr.querySelector(`[data-n="${n}"]`);
  const cari = f => kol.findIndex(f);
  const q = cari(k => k[3] === 'q'), p = cari(k => k[3] === 'p'), j = cari(k => k[3] === 'j');
  const unit = q < 0 ? 0 : angka(sel(q).value);
  if (jenisGrid === 'lift') {
    if (diubah[3] === 'q' || diubah[3] === 'p') sel(7).value = rp(unit * angka(sel(p).value));
    if (diubah[3] === 'q') sel(8).value = rp(unit * 18000);
    if (diubah[3] !== 'j') sel(j).value = rp(angka(sel(7).value) + angka(sel(8).value));
  } else if (p >= 0 && j >= 0 && (diubah[3] === 'q' || diubah[3] === 'p')) sel(j).value = rp(unit * angka(sel(p).value));
  hitung();
};
$('#grid').onclick = e => {
  if (!e.target.hasAttribute('data-buang')) return;
  e.target.closest('tr').remove(); hitung(); labelSimpan(); kotor = true;
};
// Enter pindah ke baris bawah seperti di Excel; di baris terakhir menambah baris baru
$('#grid').onkeydown = e => {
  if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'checkbox') return;
  e.preventDefault();
  titik(e.target);
  const tr = e.target.closest('tr');
  let bawah = tr.nextElementSibling;
  // Kotak kosong atau tombol Enter yang ditahan tidak menambah baris
  if (!bawah && !e.repeat && e.target.value.trim()) { $('#tambahBaris').click(); bawah = tr.nextElementSibling; }
  if (bawah) bawah.querySelector(`[data-n="${e.target.dataset.n}"]`).focus();
  hitung();
};
$('#potong').oninput = hitung;
// Blok dari Excel diisikan ke samping dan ke bawah mulai dari kotak yang dipilih; baris kurang ditambah sendiri
$('#grid').addEventListener('paste', e => {
  const awal = e.target.closest('input[data-n]');
  if (!awal) return;
  const teks = e.clipboardData.getData('text').replace(/[\r\n]+$/, '');
  if (!/[\t\n]/.test(teks)) return;
  e.preventDefault();
  const kol = KOL[jenisGrid], n0 = Number(awal.dataset.n), r0 = awal.closest('tr').rowIndex;
  const data = teks.split(/\r?\n/).map(b => b.split('\t').map(x => x.trim()));
  const kena = kol.slice(n0, n0 + Math.max(...data.map(b => b.length))).map(k => k[3]);
  data.forEach((b, i) => {
    if (!$('#grid').rows[r0 + i]) $('#grid').tBodies[0].insertAdjacentHTML('beforeend', barisHtml([]));
    const tr = $('#grid').rows[r0 + i];
    b.forEach((v, j) => {
      const el = tr.querySelector(`input[data-n="${n0 + j}"]`);
      if (!el || el.readOnly) return;
      if (el.type === 'date') {
        const iso = isoTgl(v);
        if (iso) { el.dataset.asli = v; el.value = iso; return; }
        if (v) el.type = 'text';
      }
      el.value = v;
      titik(el);
    });
    // Jumlah dihitung sendiri bila kolom jumlahnya tidak ikut ditempel
    const hitungDari = tr.querySelector(`input[data-n="${kol.findIndex((k, n) => n >= n0 && n < n0 + b.length && (k[3] === 'q' || k[3] === 'p'))}"]`);
    if (hitungDari && !kena.includes('j')) hitungDari.dispatchEvent(new Event('input', { bubbles: true }));
  });
  kotor = true; hitung(); labelSimpan();
  pesan(data.length + ' baris ditempel ke tabel');
});
function setujuiPratinjau(html, ubah) {
  const kotak = $('#pratinjau');
  $('#prIsi').srcdoc = '<style>body{margin:0;padding:24px;background:#fff}</style>' + html;
  $('#prSimpan').textContent = ubah ? '✔ Simpan perubahan' : '✔ Simpan invoice';
  kotak.hidden = false;
  return new Promise(selesai => {
    const tutup = setuju => { kotak.hidden = true; $('#prIsi').srcdoc = ''; selesai(setuju); };
    $('#prSimpan').onclick = () => tutup(true);
    $('#prBatal').onclick = () => tutup(false);
  });
}
// Menu invoice: buat langsung atau lewat draf
function tabInv(nama) {
  $('#inv').classList.toggle('langsung', nama === 'langsung');
  $('#panelDraf').hidden = nama !== 'draf';
  $('#inv').classList.toggle('pdf', nama === 'pdf');
  $('#panelPdf').hidden = nama !== 'pdf';
  document.querySelectorAll('#tabInv button').forEach(b => b.classList.toggle('aktif', b.dataset.tab === nama));
}
function formBaru() {
  const f = $('#fInv');
  ubahId = ''; jenisGrid = ''; drafId = drafVersi = ''; kotor = false; f.reset(); delete $('#bulan52').dataset.dipilih; f.CustomerID.disabled = f.Urut.disabled = $('#ketikCust').disabled = false;
  $('#grid').innerHTML = ''; $('#potong').value = '';
  aturCara('tempel');
  $('#judulInv').textContent = 'Buat invoice baru'; $('#simpanInv').textContent = '👁 Pratinjau & Simpan';
  $('#batalUbah').hidden = true; $('#caraInv').hidden = false;
  $('#judulDraf').hidden = $('#simpanDraf').hidden = $('#kosongkan').hidden = false; $('#simpanDraf').textContent = '📝 Simpan draf';
  $('#petunjuk').textContent = 'Pilih customer dulu.'; $('#hitung').textContent = $('#infoKet').textContent = $('#cekHarga').textContent = '';
  isiPilihHarga();
  if (geser.inv) f.Tanggal.value = tanggalPeriode(geser.inv);
}
$('#batalUbah').onclick = () => { formBaru(); muatInvoice(); };
async function ubahInvoice(id) {
  pesan('Membuka invoice...');
  $('#unduh').textContent = ''; $('#hasilNomor').textContent = '';
  try {
    const r = await api('invoice.ambil', { id });
    formBaru(); tabInv('langsung');
    ubahId = id;
    $('#judulDraf').hidden = $('#simpanDraf').hidden = $('#kosongkan').hidden = true;
    const f = $('#fInv'), x = r.inv;
    if (![...f.CustomerID.options].some(o => o.value === x.CustomerID)) f.CustomerID.add(new Option(r.nama, x.CustomerID));
    f.CustomerID.value = x.CustomerID; $('#ketikCust').value = r.nama; f.CustomerID.disabled = f.Urut.disabled = $('#ketikCust').disabled = true;
    f.Tanggal.value = x.Tanggal; f.TglDiterima.value = x.TglDiterima || ''; f.Urut.value = parseInt(x.NoInvoice, 10); isiBank(); f.Keterangan.value = /^(BIAYA ANGKUT|FREIGHT FORWARDING|Biaya sewa.*)$/.test(x.Keterangan) ? '' : x.Keterangan;
    aturCara('ketik'); gambarGrid(r.rinci);
    $('#caraInv').hidden = true;
    $('#judulInv').textContent = 'Ubah invoice ' + x.NoInvoice; $('#simpanInv').textContent = 'Submit perubahan';
    $('#batalUbah').hidden = false;
    hitung(); f.scrollIntoView();
  } catch (_) {}
}

/* Sewa + overtime (T28, T29, T35, T36) */
const BLN_PENDEK = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const dua = n => String(n).padStart(2, '0');
const tglSewa = d => `${d.getDate()}-${BLN_PENDEK[d.getMonth()]}-${dua(d.getFullYear() % 100)}`;
$('#dlJam').innerHTML = Array.from({ length: 48 }, (_, i) => `<option value="${Math.floor(i / 2)}:${i % 2 ? '30' : '00'}">`).join('');
// "1200" menjadi "12:00", "6" menjadi "6:00", "17.40" menjadi "17:40"
function tulisJam(t) {
  const s = String(t).replace(/\s/g, '');
  const m = /^(\d{1,2})[:.,](\d{2})(?:[:.]\d{2})?$/.exec(s) || /^(\d{1,2}?)(\d{2})$/.exec(s) || /^(\d{1,2})()$/.exec(s);
  if (!m || +m[1] > 23 || +(m[2] || 0) > 59) return null;
  return +m[1] + ':' + (m[2] || '00');
}
// Tanggal sebuah baris; baris sewa ("02-30/11/26") memakai tanggal awal periodenya
function bacaTgl(t) {
  const p = /^\s*(\d{1,2})\s*-\s*\d{1,2}\/(\d{1,2})\/(\d{2,4})/.exec(t);
  const iso = p ? `${p[3].length === 2 ? '20' + p[3] : p[3]}-${dua(p[2])}-${dua(p[1])}` : isoTgl(t);
  return iso ? new Date(iso + 'T00:00:00') : null;
}
const barisSel = () => [...$('#grid').rows].slice(1).map(tr => [...tr.querySelectorAll('input[data-n]')]);
function rapikanSewa(el, jenis) {
  const tr = el.closest('tr'), sel = [...tr.querySelectorAll('input[data-n]')], v = el.value.trim();
  if (jenis === 't' && v) {
    const j = tulisJam(v);
    if (j) el.value = j; else pesan('Jam "' + v + '" tidak dikenali. Contoh: 1200 atau 12:00');
  }
  // Cukup ketik "3" atau "3/11": bulan dan tahun mengikuti baris di atasnya
  if (jenis === 'w' && v && !/\d\s*-\s*\d+\//.test(v)) {
    const m = /^(\d{1,2})(?:[\/.\- ](\d{1,2}))?$/.exec(v);
    if (m) {
      const atas = barisSel().slice(0, tr.rowIndex - 1).map(x => bacaTgl(x[0].value)).filter(Boolean).pop()
        || new Date(($('#fInv').Tanggal.value || new Date().toLocaleDateString('sv-SE')) + 'T00:00:00');
      el.value = tglSewa(new Date(atas.getFullYear(), m[2] ? m[2] - 1 : atas.getMonth(), +m[1]));
    } else if (bacaTgl(v)) el.value = tglSewa(bacaTgl(v));
  }
  isiOtomatisSewa(tr, sel);
}
// Tarif terisi begitu jam overtime diketik; Ket. mengikuti isinya
function isiOtomatisSewa(tr, sel) {
  const [, , harga, tujuan, , mulai, selesai, tarif, ket] = sel;
  if (!harga.value.trim()) {
    if ((mulai.value || selesai.value) && !tarif.value) {
      const atas = barisSel().slice(0, tr.rowIndex - 1).map(x => x[7].value).filter(Boolean).pop();
      // Tarif overtime T28, T29, T35, T36 sama: Rp 714.286 kecuali diganti di kotak "Tarif overtime"
      const t = angka($('#sTarif').value) || angka(atas) || 714286;
      if (t) { tarif.value = rp(t); tarif.dataset.auto = '1'; }
    } else if (!mulai.value && !selesai.value && tarif.dataset.auto) { tarif.value = ''; delete tarif.dataset.auto; }
  }
  ket.value = harga.value.trim() ? 'SEWA' : tarif.value.trim() ? 'OVERTIME' : '';
  $('#dlTujuan').innerHTML = opsi(barisSel().map(x => x[3].value));
}
function keSelSewa(r) {
  const sewa = +r[3] > 0, j = String(r[6] || '').split('|'), uang = +r[4] ? rp(+r[4]) : '';
  return [r[0] || '', r[2] || '', sewa ? uang : '', r[5] === 'SEWA' ? '' : r[5] || '', j[0] || '', j[1] || '', j[2] || '', sewa ? '' : uang, sewa ? 'SEWA' : uang ? 'OVERTIME' : ''];
}
function dariSelSewa(v) {
  const harga = angka(v[2]), tarif = angka(v[7]);
  // Baris yang baru berisi tanggal dianggap kosong
  if (![v[2], v[3], v[4], v[5], v[6], v[7]].some(Boolean)) return null;
  return [v[0], '', v[1], harga ? '1' : '0', String(harga || tarif || 0), harga ? v[3] || 'SEWA' : v[3], [v[4], v[5], v[6]].join('|')];
}
function tambahBarisSewa(isi) { $('#grid').tBodies[0].insertAdjacentHTML('beforeend', barisHtml(isi)); }
// Baris baru melanjutkan tanggal berikutnya
function tambahSewa() {
  const semua = barisSel();
  let d = semua.map(x => ({ d: bacaTgl(x[0].value), sewa: x[2].value.trim() })).filter(x => x.d).pop();
  if (d) {
    const lanjut = new Date(d.d);
    if (!d.sewa) lanjut.setDate(lanjut.getDate() + 1);
    if ($('#sMinggu').checked && lanjut.getDay() === 0) lanjut.setDate(lanjut.getDate() + 1);
    d = tglSewa(lanjut);
  }
  const jam = semua.map(x => x[4].value).filter(Boolean).pop() || $('#sJam').value;
  tambahBarisSewa([d || '', '', '', '', d ? jam : '']);
}
function siapkanSewa() {
  const t = new Date(($('#fInv').Tanggal.value || new Date().toLocaleDateString('sv-SE')) + 'T00:00:00');
  $('#sDari').value = new Date(t.getFullYear(), t.getMonth(), 1).toLocaleDateString('sv-SE');
  $('#sSampai').value = new Date(t.getFullYear(), t.getMonth() + 1, 0).toLocaleDateString('sv-SE');
  $('#dlTujuan').innerHTML = opsi(barisSel().map(x => x[3].value));
}
$('#sJam').onchange = e => { e.target.value = tulisJam(e.target.value) || '6:00'; };
$('#sHarga').onchange = $('#sTarif').onchange = e => { e.target.value = angka(e.target.value) ? rp(angka(e.target.value)) : ''; };
$('#alatSewa').onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.onchange && e.target.onchange(e); $('#sBuat').click(); } };
// Satu truk: baris sewa lalu satu baris untuk tiap tanggal
$('#sBuat').onclick = () => {
  const dari = $('#sDari').value, sampai = $('#sSampai').value, pol = $('#sPol').value.trim().toUpperCase(), harga = angka($('#sHarga').value);
  if (!dari || !sampai || dari > sampai || dari.slice(0, 7) !== sampai.slice(0, 7)) return pesan('Isi tanggal dari dan sampai dalam bulan yang sama');
  if (!pol || !harga) return pesan('Isi No. Polisi dan harga sewa dulu');
  // Baris kosong bawaan dibuang dulu
  barisSel().forEach(x => { if (x.every(i => !i.value.trim())) x[0].closest('tr').remove(); });
  const [th, bln] = dari.split('-'), jam = tulisJam($('#sJam').value) || '6:00';
  const hari = [];
  for (const d = new Date(dari + 'T00:00:00'); d.toLocaleDateString('sv-SE') <= sampai; d.setDate(d.getDate() + 1))
    if (!$('#sMinggu').checked || d.getDay() !== 0) hari.push(new Date(d));
  if (!hari.length) return pesan('Tidak ada tanggal di rentang itu');
  // Periode di baris sewa memakai hari kerja pertama sampai terakhir, mis. 02-30/11/26
  tambahBarisSewa([`${dua(hari[0].getDate())}-${dua(hari[hari.length - 1].getDate())}/${bln}/${th.slice(2)}`, pol, rp(harga), '', '', '', '', '', 'SEWA']);
  hari.forEach(d => tambahBarisSewa([tglSewa(d), '', '', '', jam]));
  $('#sPol').value = '';
  hitung();
};

/* Draf invoice */
let drafId = '', drafVersi = '', kotor = false, daftarDraf = [];
const selGrid = () => [...$('#grid').rows].slice(1).map(tr => [...tr.querySelectorAll('input[data-n]')]);
const gridTerisi = () => !!jenisGrid && selGrid().some(s => s.some(i => i.value.trim()));
// Memindahkan isi kotak tempel ke tabel tanpa menghapus baris yang sudah ada
function tempelKeTabel() {
  const teks = $('#fInv').teks.value, rows = rincian(teks);
  // Baris yang punya nomor polisi atau shipping list mestinya terbaca semua
  const data = pecah(teks).filter(b => b.some(x => NOPOL.test(x) || SL.test(x))).length;
  if (!rows.length) { pesan('Belum ada baris yang terbaca. Buka pilihan Draf invoice untuk menyimpannya dulu.'); return false; }
  if (rows.length < data && !confirm(`Dari ${data} baris, hanya ${rows.length} yang terbaca lengkap. Baris yang belum lengkap tidak ikut ke tabel. Lanjutkan?`)) return false;
  const ada = gridTerisi();
  if (!ada) gambarGrid(rows);
  else {
    if (jenisDari(templat(), rows) !== jenisGrid) { pesan('Bentuk tabel tempelan berbeda dengan isi draf'); return false; }
    selGrid().forEach(s => { if (s.every(i => !i.value.trim())) s[0].closest('tr').remove(); });
    const baru = rows.filter(r => !(String(r[5]).startsWith('POTONGAN') && Number(r[4]) < 0));
    $('#grid').tBodies[0].insertAdjacentHTML('beforeend', baru.map(r => barisHtml(keSel(r))).join(''));
    pesan(baru.length + ' baris ditambahkan ke tabel');
  }
  lengkapiGrid();
  $('#fInv').teks.value = '';
  return true;
}
// Tempelan berikutnya selalu mulai di baris baru
$('#fInv').teks.onpaste = e => {
  const t = e.target;
  if (t.selectionStart === t.value.length && t.value && !t.value.endsWith('\n')) t.setRangeText('\n', t.value.length, t.value.length, 'end');
};
async function muatDraf() {
  try { daftarDraf = await api('draf.daftar'); tampilDraf(); } catch (_) {}
}
function tampilDraf() {
  const q = $('#cariDraf').value.trim().toLowerCase();
  const d = daftarDraf.filter(x => !q || [x.Nama, x.Judul, x.PIC, x.Template].some(v => String(v).toLowerCase().includes(q)));
  $('#jmlDraf').textContent = daftarDraf.length;
  const pilihan = opsi(daftarDraf.flatMap(x => [x.Nama, x.Judul, x.PIC]));
  if ($('#dlDraf').dataset.isi !== pilihan) { $('#dlDraf').dataset.isi = pilihan; $('#dlDraf').innerHTML = pilihan; }
  $('#tDraf').innerHTML = '<tr><th>Customer<th>Format<th>Nama draf<th>Baris<th>Terakhir diisi<th>Oleh<th></tr>' + (d.map(x =>
    `<tr><td>${esc(x.Nama)}<td>${esc(x.Template)}<td>${esc(x.Judul || '-')}<td>${esc(x.Baris)}<td>${esc(x.Waktu)}<td>${esc(x.PIC)}<td>` +
    `<button type="button" data-lanjut="${esc(x.DrafID)}">✏️ Lanjutkan isi</button> <button type="button" class="utama" data-buatinv="${esc(x.DrafID)}">🧾 Buat invoice</button>` + (x.boleh ? ` <button type="button" data-hapusdraf="${esc(x.DrafID)}">Hapus</button>` : '') + '</tr>').join('')
    || `<tr><td colspan="7">${q ? 'Tidak ada draf yang cocok.' : 'Belum ada draf.'}</tr>`);
}
$('#cariDraf').oninput = () => { $('#tDraf').dataset.awal = '1'; tampilDraf(); };
$('#fInv').addEventListener('input', () => kotor = true);
const bolehBuang = () => !kotor || confirm('Isian di form belum disimpan. Buang isian itu?');
$('#kosongkan').onclick = () => { if (bolehBuang()) { formBaru(); muatInvoice(); } };
$('#judulDraf').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#simpanDraf').click(); } };
$('#simpanDraf').onclick = async e => {
  const f = $('#fInv');
  if (!f.CustomerID.value) return pesan('Pilih customer dulu');
  if (!gridTerisi() && !f.teks.value.trim()) return pesan('Isi dulu minimal satu baris');
  // Disimpan apa adanya, termasuk baris yang belum lengkap
  const isi = isiDraf(barisBerisi());
  const baris = isi.baris;
  e.target.disabled = true;
  try {
    const r = await api('draf.simpan', { DrafID: drafId, Versi: drafVersi, CustomerID: f.CustomerID.value, Judul: $('#judulDraf').value,
      Baris: baris.length + pecah(f.teks.value).length, isi });
    drafId = r.DrafID; drafVersi = r.Versi; kotor = false;
    tandaiDraf();
    pesan('Draf tersimpan. Bisa dilanjutkan kapan saja.');
    muatDraf();
  } catch (_) {} finally { e.target.disabled = false; }
};
/* Centang baris di dalam draf */
const barisBerisi = () => gridTerisi() ? [...$('#grid').rows].slice(1).filter(tr => [...tr.querySelectorAll('input[data-n]')].some(i => i.value.trim())) : [];
const barisCentang = () => drafId ? barisBerisi().filter(tr => tr.querySelector('.pilihBaris:checked')) : [];
function isiDraf(trs) {
  const f = $('#fInv');
  const baris = trs.map(tr => [...tr.querySelectorAll('input[data-n]')].map((x, n) => nilaiInput(x, KOL[jenisGrid][n][3])));
  return { cara: cara(), teks: f.teks.value, jenis: baris.length ? jenisGrid : '', baris, siap: trs.map(tr => !!tr.querySelector('.pilihBaris:checked')),
    potong: $('#potong').value, Tanggal: f.Tanggal.value, TglDiterima: f.TglDiterima.value, Urut: f.Urut.value, Keterangan: f.Keterangan.value };
}
function pasangCentang() {
  if (!drafId || !jenisGrid) return;
  [...$('#grid').rows].forEach((tr, i) => {
    if (tr.querySelector('.kolPilih')) return;
    tr.insertAdjacentHTML('afterbegin', i ? '<td class="kolPilih"><input type="checkbox" class="pilihBaris" aria-label="Siap ditagih">'
      : '<th class="kolPilih"><input type="checkbox" id="pilihSiap" title="Centang semua baris">');
  });
}
// Baris baru atau tabel yang digambar ulang otomatis diberi kotak centang
new MutationObserver(pasangCentang).observe($('#grid'), { childList: true, subtree: true });
function labelSimpan() {
  if (ubahId) return;
  const n = barisCentang().length;
  $('#simpanInv').textContent = !drafId ? '👁 Pratinjau & Simpan' : n ? `🧾 Buat invoice dari ${n} baris dicentang` : 'Buat invoice (centang baris dulu)';
}
// Harga per truk dan blok sewa dicentang satu kelompok agar harganya tidak tertinggal
function centang(kotak) {
  const semua = [...$('#grid').rows].slice(1), tr = kotak.closest('tr');
  if (kotak.id === 'pilihSiap') semua.forEach(x => x.querySelector('.pilihBaris').checked = kotak.checked);
  else {
    const isi = (x, i) => { const n = KOL[jenisGrid].findIndex(k => k[1] === i && k[3] !== 'k'); return x.querySelector(`[data-n="${n}"]`).value.trim(); };
    const ikut = daftar => daftar.forEach(x => x.querySelector('.pilihBaris').checked = kotak.checked);
    const k = semua.indexOf(tr);
    if (jenisGrid === 'sewa' && isi(tr, 4)) {
      // Baris sewa membawa semua tanggal di bawahnya sampai baris sewa truk berikutnya
      let z = k + 1;
      while (z < semua.length && !isi(semua[z], 4)) z++;
      ikut(semua.slice(k, z));
    } else if (perTruk()) {
      let truk = '';
      const kunci = semua.map(x => truk = kunciPol(isi(x, 2)) || truk);
      const kelompok = semua.filter((x, i) => kunci[i] === kunci[k]);
      if (kelompok.some(x => !isi(x, 4))) ikut(kelompok);
    }
  }
  labelSimpan(); hitung();
}
function tandaiDraf() {
  $('#judulInv').textContent = 'Lanjutkan draf'; $('#simpanDraf').textContent = '📝 Simpan perubahan draf';
  $('#ketikCust').disabled = true;
  pasangCentang(); labelSimpan();
}
async function bukaDraf(id, untukInvoice) {
  if (!bolehBuang()) return;
  pesan('Membuka draf...');
  try {
    const d = await api('draf.ambil', { id }), x = d.isi;
    formBaru(); tabInv('draf');
    if (!pilihanCust().some(o => o.value === d.CustomerID)) return pesan('Customer draf ini tidak aktif');
    pilihCustomer(d.CustomerID);
    const f = $('#fInv');
    f.Tanggal.value = x.Tanggal; f.TglDiterima.value = x.TglDiterima || ''; f.Urut.value = x.Urut; f.Keterangan.value = x.Keterangan; f.teks.value = x.teks; $('#judulDraf').value = d.Judul;
    if (x.baris.length) {
      jenisGrid = x.jenis;
      $('#grid').innerHTML = '<tr>' + KOL[jenisGrid].map(k => '<th>' + k[0]).join('') + '<th></tr>' + x.baris.map(barisHtml).join('');
      $('#potong').value = x.potong;
      $('#kotakPotong').style.display = adaPotongan() ? 'flex' : 'none';
  $('#tambahBiaya').hidden = jenisGrid !== 'T1';
      $('#alatSewa').hidden = jenisGrid !== 'sewa';
      if (jenisGrid === 'sewa') { siapkanSewa(); selGrid().forEach(s => { if (s[7].value && !s[2].value) s[7].dataset.auto = '1'; }); }
    } else if (x.cara === 'ketik') gambarGrid([]);
    aturCara(x.cara);
    lengkapiGrid();
    drafId = d.DrafID; drafVersi = d.Versi; kotor = false;
    tandaiDraf();
    // Centang "siap" yang pernah disimpan dipasang kembali
    const tr = [...$('#grid').rows].slice(1);
    (x.siap || []).forEach((v, k) => { if (v && tr[k]) tr[k].querySelector('.pilihBaris').checked = true; });
    if (untukInvoice) {
      // Draf yang masih berupa tempelan dipindah ke tabel supaya bisa dicentang
      if (f.teks.value.trim() && !gridTerisi() && tempelKeTabel()) aturCara('ketik');
      if (!f.Tanggal.value) f.Tanggal.value = tanggalPeriode(geser.inv);
      pesan('Centang baris yang sudah siap, lalu klik tombol Buat invoice');
    }
    labelSimpan(); hitung();
    f.scrollIntoView();
  } catch (_) {}
}
$('#tDraf').onclick = async e => {
  const { lanjut, buatinv, hapusdraf } = e.target.dataset;
  if (lanjut) return bukaDraf(lanjut);
  if (buatinv) return bukaDraf(buatinv, true);
  if (!hapusdraf || !confirm('Hapus draf ini? Isinya tidak bisa dikembalikan.')) return;
  try {
    await api('draf.hapus', { id: hapusdraf });
    if (drafId === hapusdraf) { formBaru(); muatInvoice(); }
    pesan('Draf dihapus');
  } catch (_) {}
  await muatDraf();
};

/* Status pembayaran */
const statusHtml = x => !invAktif(x) ? '<span style="color:#c0262d;font-weight:600">✖ Batal Permanen</span>' : x.Status === 'Lunas' ? '<span class="lunas">✔ Sudah Bayar</span>'
  : saya.Peran !== 'Supervisor' ? esc(x.Status) : `${esc(x.Status)} <button type="button" data-lunas="${esc(x.InvoiceID)}">Tandai sudah bayar</button>`;
async function tandaiBayar(id, tombol) {
  const x = inv(id);
  const tgl = prompt('Invoice ' + x.NoInvoice + ' sudah dibayar penuh.\nTanggal bayar (tahun-bulan-tanggal):', new Date().toLocaleDateString('sv-SE'));
  if (!tgl) return;
  tombol.disabled = true;
  try {
    await api('bayar.lunas', { id, TglBayar: tgl.trim() });
    pesan(x.NoInvoice + ' sudah bayar');
    await muatBayar();
  } catch (_) { tombol.disabled = false; }
}
onKirim('#fUser', async (d, f) => { await api('user.simpan', d); f.reset(); pesan('Pengguna disimpan'); await muatUser(); });
onKirim('#fSandi', async (d, f) => { await api('sandi.ganti', d); f.reset(); pesan('Sandi diganti'); });

document.querySelectorAll('nav [data-h]').forEach(b => b.onclick = () => { buka(b.dataset.h); if (b.dataset.h === 'user') muatUser(); if (b.dataset.h === 'inv') muatInvoice(); });
$('#burger').onclick = () => $('#menu').classList.toggle('buka');
$('#keluar').onclick = () => { api('logout').catch(() => {}); saring = {}; $('#papan').innerHTML = $('#kartu').innerHTML = $('#kotakTempo').innerHTML = $('#cariAtas').value = ''; formBaru(); bulanPilih = ''; saring = {}; token = ''; customer = []; invoice = []; terima = []; $('#tBuka').innerHTML = $('#tTerima').innerHTML = $('#tBupot').innerHTML = $('#tLap').innerHTML = ''; $('#unduh').textContent = $('#tInv').innerHTML = ''; harga = []; rekonPPN = []; faktur = []; fpUbah = {}; $('#tFp').innerHTML = ''; manual = []; $('#tManual').innerHTML = ''; $('#tHarga').innerHTML = $('#tPpn').innerHTML = $('#tPpnRinci').innerHTML = ''; $('#tCust').innerHTML = $('#tUser').innerHTML = ''; $('#fCust').hidden = true; $('#app').hidden = true; $('#masuk').hidden = false; };
$('#baru').onclick = () => { caraCustomer('input'); formCustomer(); };
function caraCustomer(nama) {
  $('#kotakImpor').hidden = nama !== 'impor';
  if (nama === 'impor') $('#fCust').hidden = true;
  $('#imporBuka').classList.toggle('aktif', nama === 'impor');
}
$('#imporBuka').onclick = () => caraCustomer($('#kotakImpor').hidden ? 'impor' : 'input');
$('#tabInv').onclick = e => {
  const nama = (e.target.closest('button') || {}).dataset?.tab;
  if (!nama) return;
  // Draf yang sedang dibuka tidak boleh ikut terbawa ke invoice langsung
  if (nama === 'langsung' && (drafId || ubahId)) { if (!bolehBuang()) return; formBaru(); muatInvoice(); }
  tabInv(nama);
  if (nama === 'draf') muatDraf();
  if (nama === 'pdf') siapkanPdf();
};

/* ---------- Upload PDF surat jalan menjadi draf ---------- */
let pdfBaca = null, tipeMotor = {};
// Hanya customer yang formatnya memakai kolom No. Truk, No. DO, dan Shipping List
const custPdf = () => customer.filter(c => c.Aktif === 'YA' && /^T(2|3[0-4]|37)$/.test(c.TemplateID)).sort((a, b) => a.Nama.localeCompare(b.Nama));
const hargaPdf = (id, ket) => [...new Set(harga.filter(h => h.CustomerID === id && !lembur(h) && rapiKat(h.Catatan) === rapiKat(ket)).map(h => Number(h.Harga)))];
const tampilTipe = () => $('#tTipe').innerHTML = '<tr><th>Kode Type<th>Keterangan</tr>' + Object.keys(tipeMotor).sort().map(k => `<tr><td>${esc(k)}<td>${esc(tipeMotor[k])}</tr>`).join('');
async function siapkanPdf() {
  const sel = $('#pdfCust'), lama = sel.value;
  sel.innerHTML = '<option value="">— pilih customer —</option>' + custPdf().map(c => `<option value="${esc(c.CustomerID)}">${esc(c.Nama)}</option>`).join('');
  sel.value = lama;
  try { tipeMotor = await api('tipe.list'); tampilTipe(); } catch (_) {}
}
// Baris draf: [tanggal, DO|shipping list, truk, unit, jumlah, keterangan, harga satuan]
function barisPdf() {
  const id = $('#pdfCust').value;
  return pdfBaca.baris.map(b => {
    const ket = tipeMotor[b.kode] || '', h = ket ? hargaPdf(id, ket) : [], satuan = h.length === 1 ? h[0] : 0;
    return { b, ket, satuan, isi: [b.tanggal, b.doNo + '|' + b.ppb, b.truk, String(b.unit), satuan ? String(satuan * b.unit) : '', ket, satuan ? String(satuan) : ''] };
  });
}
function tampilPdf() {
  const el = $('#pdfHasil');
  if (!pdfBaca) { el.innerHTML = ''; return; }
  const d = barisPdf(), asing = [...new Set(d.filter(x => !x.ket).map(x => x.b.kode))];
  const kosong = [...new Set(d.filter(x => x.ket && !x.satuan).map(x => x.ket))];
  const catatan = pdfBaca.peringatan.concat(
    asing.map(k => 'Kode Type ' + k + ' belum dikenal. Tambahkan di "Daftar Type motor" di bawah.'),
    kosong.map(k => 'Harga ' + k + ' untuk customer ini belum ada atau lebih dari satu. Isi harganya di draf.'));
  el.innerHTML = `<p><b>Terbaca ${pdfBaca.lembar} lembar · ${d.length} baris · ${total(d, x => x.b.unit)} unit · Rp ${rp(total(d, x => x.satuan * x.b.unit))}</b></p>` +
    (catatan.length ? '<ul style="color:#c0262d;margin:6px 0 6px 18px">' + catatan.map(c => '<li>' + esc(c)).join('') + '</ul>' : '<p class="lunas">✔ Jumlah baris cocok dengan angka Total di tiap surat.</p>') +
    '<div class="gulir"><table><tr><th>No. Truk<th>No. DO<th>Shipping List<th>Tanggal<th>Type<th>Unit<th>Harga<th>Jumlah<th>Ket.</tr>' +
    d.map(x => `<tr><td>${esc(x.b.truk)}<td>${esc(x.b.doNo)}<td>${esc(x.b.ppb)}<td>${esc(x.b.tanggal)}<td>${esc(x.b.kode)}<td>${x.b.unit}<td>${rp(x.satuan)}<td>${rp(x.satuan * x.b.unit)}<td>${esc(x.ket)}</tr>`).join('') +
    '</table></div><p>Cocokkan dulu dengan surat jalannya.</p><button type="button" class="utama" id="pdfDraf">📝 Buat draf</button>';
}
$('#pdfCust').onchange = tampilPdf;
$('#pdfBerkas').onchange = () => { pdfBaca = null; tampilPdf(); };
$('#pdfBaca').onclick = async e => {
  const berkas = $('#pdfBerkas').files[0];
  if (!$('#pdfCust').value) return pesan('Pilih customer dulu');
  if (!berkas) return pesan('Pilih berkas PDF dulu');
  if (berkas.size > 14e6) return pesan('PDF terlalu besar (maksimal 14 MB). Pecah menjadi beberapa berkas.');
  const tombol = e.target;
  tombol.disabled = true; pdfBaca = null; $('#pdfHasil').textContent = 'Sedang membaca PDF, bisa sampai beberapa menit...';
  try {
    const isi = await new Promise((ok, gagal) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.onerror = gagal; f.readAsDataURL(berkas); });
    const hasil = await api('pdf.baca', { isi });
    // Jumlah halaman PDF dibandingkan dengan lembar yang terbaca, agar tidak ada surat yang terlewat
    const halaman = (atob(isi).match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
    if (halaman && halaman !== hasil.lembar) hasil.peringatan.unshift('PDF berisi ' + halaman + ' halaman, tetapi yang terbaca ' + hasil.lembar + ' lembar.');
    pdfBaca = hasil; tipeMotor = hasil.tipe; tampilTipe(); tampilPdf();
  } catch (_) { $('#pdfHasil').textContent = ''; }
  finally { tombol.disabled = false; }
};
$('#pdfHasil').onclick = e => {
  if (e.target.id !== 'pdfDraf' || !bolehBuang()) return;
  const id = $('#pdfCust').value, rows = barisPdf().map(x => x.isi), judul = 'PDF ' + $('#pdfBerkas').files[0].name.replace(/\.pdf$/i, '');
  formBaru(); tabInv('draf'); pilihCustomer(id);
  gambarGrid(rows); aturCara('ketik'); hitung();
  $('#judulDraf').value = judul.slice(0, 100);
  pdfBaca = null; tampilPdf(); $('#pdfBerkas').value = '';
  $('#simpanDraf').click();
};
$('#fTipe').onsubmit = async e => {
  e.preventDefault();
  const f = e.target;
  try { tipeMotor = await api('tipe.simpan', { Kode: f.Kode.value, Keterangan: f.Keterangan.value }); f.reset(); tampilTipe(); tampilPdf(); pesan('Type disimpan'); } catch (_) {}
};
$('#keluar').addEventListener('click', () => { pdfBaca = null; tampilPdf(); $('#pdfBerkas').value = ''; });

$('#cari').oninput = () => { $('#tCust').dataset.awal = '1'; tabelCustomer(); };
$('#tCust').onclick = e => { const id = e.target.dataset.id; if (id) formCustomer(customer.find(c => c.CustomerID === id)); };

/* Penerimaan, bukti potong, laporan */
let terima = [];
const inv = id => invoice.find(x => x.InvoiceID === id) || {};
async function muatBayar(siap) {
  // Admin tidak membuka data pembayaran, cukup daftar invoice
  if (saya.Peran !== 'Supervisor') { invoice = siap || await api('invoice.list'); return tampilInvoice(); }
  const d = siap || await api('bayar.data');
  invoice = d.invoice; terima = d.terima;
  const buka = invoice.filter(x => invAktif(x));
  $('#custBayar').innerHTML = opsi(buka.map(x => x.Nama));
  tabelBuka();
  $('#tTerima').innerHTML = '<tr><th>Tanggal<th>No. Invoice<th>Customer<th>Diterima<th>Klaim<th>Referensi<th></tr>' + terima.slice().reverse().map(t =>
    `<tr><td>${esc(t.TglBayar)}<td>${esc(inv(t.InvoiceID).NoInvoice)}<td>${esc(inv(t.InvoiceID).Nama)}<td>${rp(t.Diterima)}<td>${rp(t.Klaim)}<td>${esc(t.Referensi)}<td>` +
    (saya.Peran === 'Supervisor' ? `<button type="button" data-batal="${esc(t.TerimaID)}">Batal</button>` : '') + '</tr>').join('');
  tampilBupot();
  tampilJadwal();
  laporan(); tampilPPN(); tampilFP(); tampilInvoice();
}
let dasarBupot = 'invoice';
// Tanggal pembayaran yang masuk periode terpilih, dari yang terlama
const bayarDi = x => terima.filter(t => t.InvoiceID === x.InvoiceID && (!PP.bupot || PP.bupot.cocok(t.TglBayar))).map(t => t.TglBayar).sort();
const daftarBupot = () => invoice.filter(x => invAktif(x) && Number(x.PPh23) > 0
    && (dasarBupot === 'bayar' ? bayarDi(x).length : !PP.bupot || PP.bupot.cocok(x.Tanggal)))
  .sort((a, b) => !!a.NoBupot - !!b.NoBupot || urutNomor(a, b));
function tampilBupot() {
  const pph = daftarBupot();
  $('#tBupot').innerHTML = '<tr><th>No. Invoice<th>Customer<th>PPh 23<th>No. bukti potong<th>Tanggal<th></tr>' + pph.map(x =>
    `<tr><td>${esc(x.NoInvoice)}${dasarBupot === 'bayar' ? '<br><small>Dibayar ' + bayarDi(x).map(t => t.split('-').reverse().join('/')).join(', ') + '</small>' : ''}<td>${esc(x.Nama)}<td>${rp(x.PPh23)}<td><input value="${esc(x.NoBupot)}" placeholder="Belum diterima"><td><input type="date" value="${esc(x.TglBupot)}"><td><button data-id="${esc(x.InvoiceID)}">Simpan</button></tr>`).join('');
  if (!pph.length) $('#tBupot').insertAdjacentHTML('beforeend', `<tr class="kosong"><td colspan="6">${dasarBupot === 'bayar' ? 'Belum ada pembayaran di periode ini.' : 'Belum ada invoice ber-PPh 23 di periode ini.'}`);
  pasangCariBupot(pph);
}
$('#tabBupot').onclick = e => {
  const nama = (e.target.closest('button') || {}).dataset?.tab;
  if (!nama) return;
  dasarBupot = nama;
  document.querySelectorAll('#tabBupot button').forEach(b => b.classList.toggle('aktif', b.dataset.tab === nama));
  $('#tBupot').dataset.awal = '1'; tampilBupot();
};
function tabelBuka() {
  const nama = $('#bCust').value.trim().toLowerCase();
  const d = invoice.filter(x => invAktif(x) && nama && x.Nama.toLowerCase() === nama);
  $('#tBuka').dataset.nama = nama;
  $('#tBuka').innerHTML = d.length ? '<tr><th>No. Invoice<th>Jatuh tempo<th>Sisa<th>Diterima<th>Klaim<th>Ket. klaim</tr>' + d.map(x => x.Status === 'Lunas'
    ? `<tr><td>${esc(x.NoInvoice)}<td>${esc(x.JatuhTempo)}<td>0<td colspan="3"><span class="lunas">✔ Sudah Bayar</span></tr>`
    : `<tr data-id="${esc(x.InvoiceID)}"><td>${esc(x.NoInvoice)}<td>${esc(x.JatuhTempo)}<td><button type="button" data-sisa="${x.Sisa}" title="Isi penuh">${rp(x.Sisa)}</button><td><input inputmode="numeric"><td><input inputmode="numeric"><td><input></tr>`).join('') : '';
}
// Baris yang tampil juga yang diunduh
let lapRekap = [], lapRinci = [];
function laporan() {
  const mode = $('#periode').value;
  const kunci = t => {
    if (mode === 'h') return t;
    if (mode === 'b') return t.slice(0, 7);
    const d = new Date(t + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
    return d.toISOString().slice(0, 10);
  };
  const q = $('#lCust').value.trim().toLowerCase(), status = $('#lStatus').value, pajak = $('#lPajak').value;
  const dari = $('#lDari').value, sampai = $('#lSampai').value, hari = new Date().toLocaleDateString('sv-SE');
  const dalam = t => (!dari || t >= dari) && (!sampai || t <= sampai);
  const sah = invoice.filter(invAktif);
  $('#dlLap').innerHTML = opsi(sah.map(x => x.Nama));
  const cocok = sah.filter(x => (!q || x.Nama.toLowerCase().includes(q)) && (!pajak || x.KodePajak === pajak)
    && (!status || (status === 'lewat' ? x.Sisa > 1 && x.JatuhTempo < hari : x.Status === status)));
  const ada = new Set(cocok.map(x => x.InvoiceID));
  const daftar = cocok.filter(x => dalam(x.Tanggal)).sort(urutNomor);
  const p = {};
  const ambil = k => p[k] || (p[k] = { n: 0, v: 0, m: new Set(), d: 0, k: 0 });
  daftar.forEach(x => { const a = ambil(kunci(x.Tanggal)); a.n++; a.v += Number(x.TotalTagihan); });
  terima.filter(t => ada.has(t.InvoiceID) && dalam(t.TglBayar)).forEach(t => { const a = ambil(kunci(t.TglBayar)); a.m.add(t.InvoiceID); a.d += Number(t.Diterima); a.k += Number(t.Klaim); });
  const urut = Object.keys(p).sort();
  const label = k => mode === 'b' ? namaBulan(k) : k.slice(8) + '/' + k.slice(5, 7);
  const akhir = urut.slice(-12);
  $('#gLap').innerHTML = akhir.length ? grafikBatang(akhir.map(label), [{ nama: 'Invoice dibuat', warna: '#1565f0', nilai: akhir.map(k => p[k].v) }, { nama: 'Diterima', warna: '#16a34a', nilai: akhir.map(k => p[k].d) }]) : '<p class="kosong">Tidak ada data.</p>';

  const tgl = t => String(t || '').split('-').reverse().join('/');
  const jml = f => urut.reduce((s, k) => s + f(p[k]), 0);
  lapRekap = [[mode === 'm' ? 'Minggu mulai' : 'Periode', 'Invoice dibuat', 'Nilai tagihan', 'Invoice dibayar', 'Uang diterima', 'Klaim']]
    .concat(urut.slice().reverse().map(k => [mode === 'b' ? namaBulan(k) : tgl(k), p[k].n, rp(p[k].v), p[k].m.size, rp(p[k].d), rp(p[k].k)]));
  if (urut.length) lapRekap.push(['TOTAL', jml(a => a.n), rp(jml(a => a.v)), jml(a => a.m.size), rp(jml(a => a.d)), rp(jml(a => a.k))]);
  lapRinci = [['No. Invoice', 'Tanggal', 'Customer', 'Kode pajak', 'Tagihan', 'PPN', 'PPh 23', 'Jatuh tempo', 'Sisa', 'Status']]
    .concat(daftar.map(x => [x.NoInvoice, tgl(x.Tanggal), x.Nama, x.KodePajak, rp(x.TotalTagihan), rp(x.PPN || 0), rp(x.PPh23), tgl(x.JatuhTempo), rp(Math.round(x.Sisa) || 0), x.Status]));
  if (daftar.length) lapRinci.push(['TOTAL', '', '', '', rp(total(daftar, x => x.TotalTagihan)), rp(total(daftar, x => x.PPN)), rp(total(daftar, x => x.PPh23)), '', rp(Math.round(total(daftar, x => x.Sisa)) || 0), '']);
  const tabel = d => d.map((r, i) => '<tr>' + r.map(v => (i ? '<td>' : '<th>') + esc(v)).join('') + '</tr>').join('');
  $('#tLap').innerHTML = tabel(lapRekap);
  $('#tRinci').innerHTML = tabel(lapRinci);
  $('#judulRinci').textContent = 'Rincian invoice (' + daftar.length + ')';
}
['periode', 'lCust', 'lStatus', 'lPajak', 'lDari', 'lSampai'].forEach(i => $('#' + i).oninput = $('#' + i).onchange = laporan);
$('#lBersih').onclick = () => { ['lCust', 'lStatus', 'lPajak', 'lDari', 'lSampai'].forEach(i => $('#' + i).value = ''); laporan(); };
document.querySelectorAll('#lap [data-unduh]').forEach(tombol => tombol.onclick = async () => {
  const filter = [['Customer', $('#lCust').value], ['Status', $('#lStatus').selectedOptions[0].text], ['Kode pajak', $('#lPajak').value], ['Dari', $('#lDari').value], ['Sampai', $('#lSampai').value]]
    .filter(x => x[1] && x[1] !== 'Semua').map(x => x.join(': ')).join(' | ');
  tombol.disabled = true;
  try {
    const r = await api('laporan.unduh', { Format: tombol.dataset.unduh, Filter: filter, Rekap: lapRekap, Rinci: lapRinci });
    const biner = atob(r.isi), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([Uint8Array.from(biner, c => c.charCodeAt(0))], { type: 'application/octet-stream' }));
    a.download = r.nama; document.body.append(a); a.click(); a.remove();
    pesan('Laporan diunduh: ' + r.nama);
  } finally { tombol.disabled = false; }
});
// Tabel hanya digambar ulang bila customernya berganti, agar angka yang sudah diketik tidak hilang
const gantiBayar = () => { if ($('#bCust').value.trim().toLowerCase() !== ($('#tBuka').dataset.nama || '')) tabelBuka(); };
$('#bCust').oninput = $('#bCust').onchange = gantiBayar;
// Enter: cukup ketik sebagian nama
$('#bCust').onkeydown = e => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const q = e.target.value.trim().toLowerCase();
  const semua = [...$('#custBayar').options].map(o => o.value);
  const cocok = semua.filter(n => n.toLowerCase() === q);
  const d = cocok.length ? cocok : semua.filter(n => n.toLowerCase().includes(q));
  if (q && d.length === 1) { e.target.value = d[0]; gantiBayar(); }
  else if (q) pesan(d.length ? d.length + ' customer cocok, pilih dari daftar' : 'Customer tidak ditemukan');
};
$('#tBuka').onclick = e => { const s = e.target.dataset.sisa; if (s) e.target.closest('tr').querySelector('input').value = s; };
onKirim('#fBayar', async (d, f) => {
  d.baris = [...document.querySelectorAll('#tBuka tr[data-id]')].map(tr => {
    const [a, k, ket] = tr.querySelectorAll('input');
    return { id: tr.dataset.id, diterima: angka(a.value), klaim: angka(k.value), ket: ket.value };
  }).filter(b => b.diterima || b.klaim);
  const n = await api('bayar.simpan', d);
  pesan(n + ' invoice dicatat'); f.reset(); await muatBayar();
});
$('#tTerima').onclick = async e => {
  const id = e.target.dataset.batal;
  if (id && confirm('Batalkan penerimaan ini?')) { await api('bayar.batal', { id }); await muatBayar(); }
};
$('#tBupot').onclick = async e => {
  const id = e.target.dataset.id;
  if (!id) return;
  const [no, tgl] = e.target.closest('tr').querySelectorAll('input');
  await api('bupot.simpan', { id, NoBupot: no.value, TglBupot: tgl.value });
  pesan('Bukti potong disimpan'); await muatBayar();
};
document.querySelectorAll('nav [data-h=bayar], nav [data-h=bupot], nav [data-h=jadwal], nav [data-h=lap], nav [data-h=ppn], nav [data-h=fp], nav [data-h=dash]')
  .forEach(b => b.addEventListener('click', () => muatBayar()));

/* Pengingat WA */
let tagih = [];
async function muatWA() {
  const r = await api('wa.daftar', { hMin: $('#hMin').value });
  tagih = r.daftar;
  $('#fToken').hidden = saya.Peran !== 'Supervisor';
  $('#adaToken').textContent = r.adaToken ? 'Token sudah tersimpan' : 'Token belum diisi';
  $('#daftarWA').innerHTML = tagih.length ? tagih.map((x, i) => `<div class="panel" data-i="${i}">
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" ${x.tolak || !x.nomor ? 'disabled' : ''}><b>${esc(x.nama)}</b></label>
    <p>${x.jumlah} invoice | Rp ${rp(x.total)} | ${esc(x.nomor || 'No. WA kosong')}${x.tolak ? ' | menolak WA' : ''}${x.terakhir ? ' | terakhir dikirim ' + esc(x.terakhir) : ''}</p>
    <textarea rows="8" style="width:100%">${esc(x.pesan)}</textarea>
    <button type="button" data-manual ${x.nomor ? '' : 'disabled'}>Buka WhatsApp (kirim manual)</button></div>`).join('') : '<div class="panel">Tidak ada tagihan jatuh tempo.</div>';
}
$('#hMin').onchange = muatWA;
$('#daftarWA').onclick = e => {
  if (!e.target.hasAttribute('data-manual')) return;
  const kartuWA = e.target.closest('[data-i]');
  window.open('https://wa.me/' + tagih[kartuWA.dataset.i].nomor + '?text=' + encodeURIComponent(kartuWA.querySelector('textarea').value), '_blank');
};
$('#kirimWA').onclick = async e => {
  const kirim = [...document.querySelectorAll('#daftarWA [data-i]')].filter(k => k.querySelector('input').checked)
    .map(k => ({ id: tagih[k.dataset.i].id, pesan: k.querySelector('textarea').value }));
  if (!kirim.length) return pesan('Centang customer dulu');
  if (!confirm('Kirim WA ke ' + kirim.length + ' customer?')) return;
  e.target.disabled = true;
  try {
    const hasil = await api('wa.kirim', { kirim, hMin: $('#hMin').value });
    $('#hasilWA').textContent = hasil.join('\n');
    await muatWA();
  } catch (_) {} finally { e.target.disabled = false; }
};
onKirim('#fToken', async (d, f) => { await api('wa.token', d); f.reset(); pesan('Token disimpan'); await muatWA(); });
document.querySelector('nav [data-h=wa]').addEventListener('click', muatWA);
$('#keluar').addEventListener('click', () => { tagih = []; $('#daftarWA').innerHTML = $('#hasilWA').textContent = ''; });

$('#bulanInv').onchange = e => { bulanPilih = e.target.value; saring = {}; tampilDariAwal(); };

/* Pilih customer: bisa digulir atau diketik untuk mencari */
const pilihanCust = () => [...$('#fInv').CustomerID.options].filter(o => o.value);
const namaTerpilih = () => (pilihanCust().find(o => o.value === $('#fInv').CustomerID.value) || {}).text || '';
function daftarCari(q) {
  const kata = q.toLowerCase().split(/\s+/).filter(Boolean);
  const cocok = pilihanCust().filter(o => kata.every(k => o.text.toLowerCase().includes(k)));
  $('#daftarCust').innerHTML = cocok.map((o, i) => `<button type="button" tabindex="-1" data-id="${esc(o.value)}" ${i ? '' : 'class="aktif"'}>${esc(o.text)}</button>`).join('')
    || '<p>Customer tidak ditemukan.</p>';
  $('#daftarCust').hidden = false;
}
function pilihCustomer(id) {
  const s = $('#fInv').CustomerID, beda = s.value !== id;
  s.value = id; $('#ketikCust').value = namaTerpilih(); $('#daftarCust').hidden = true;
  if (beda) { $('#unduh').textContent = ''; s.onchange(); }
}
$('#ketikCust').onfocus = $('#ketikCust').onclick = e => { e.target.select(); daftarCari(''); };
$('#ketikCust').oninput = e => daftarCari(e.target.value);
$('#ketikCust').onblur = e => {
  const pas = pilihanCust().find(o => o.text.toLowerCase() === e.target.value.trim().toLowerCase());
  if (pas) pilihCustomer(pas.value); else { e.target.value = namaTerpilih(); $('#daftarCust').hidden = true; }
};
$('#ketikCust').onkeydown = e => {
  const semua = [...$('#daftarCust').querySelectorAll('button')], i = semua.findIndex(b => b.classList.contains('aktif'));
  if (e.key === 'Escape') $('#daftarCust').hidden = true;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if ($('#daftarCust').hidden) return daftarCari('');
    const n = Math.max(0, Math.min(semua.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
    semua.forEach((b, k) => b.classList.toggle('aktif', k === n));
    if (semua[n]) semua[n].scrollIntoView({ block: 'nearest' });
  }
  if (e.key === 'Enter') { e.preventDefault(); if (!$('#daftarCust').hidden && semua[i]) pilihCustomer(semua[i].dataset.id); }
};
// mousedown dicegah agar kotak cari tidak kehilangan fokus sebelum pilihan diklik
$('#daftarCust').onmousedown = e => e.preventDefault();
$('#daftarCust').onclick = e => { if (e.target.dataset.id) pilihCustomer(e.target.dataset.id); };

/* Ambil (kunci) nomor invoice */
let daftarNomor = [];
const tiga = n => String(n).padStart(3, '0');
const tglNomor = () => $('#fInv').Tanggal.value || new Date().toLocaleDateString('sv-SE');
async function muatNomor() {
  $('#namaCust').innerHTML = customer.filter(c => c.Aktif === 'YA').map(c => `<option value="${esc(c.Nama)}">`).join('');
  try {
    const tgl = tglNomor(), r = await api('nomor.info', { Tanggal: tgl });
    daftarNomor = r.booking;
    $('#catatanNomor').innerHTML = `${BULAN_NAMA[tgl.slice(5, 7) - 1]} ${tgl.slice(0, 4)}: nomor terakhir terpakai <b>${r.terakhir ? tiga(r.terakhir.urut) + ' (' + esc(r.terakhir.pic) + ')' : 'belum ada'}</b>. Nomor yang bisa diambil: <b>${tiga(r.berikut)}</b>.`;
    isiDari($('#fNomor').Dari, r.berikut);
    const sup = saya.Peran === 'Supervisor';
    $('#tNomor').innerHTML = daftarNomor.length ? '<tr><th>Nomor terkunci<th>Customer<th>Diambil oleh<th></tr>' + daftarNomor.map(b =>
      `<tr><td><b>${tiga(b.urut)}</b><td>${esc(b.customer || '-')}<td>${esc(b.pic)}<td>` +
      (b.milik ? `<button type="button" data-pakai="${esc(b.id)}">Pakai</button> ` : '') +
      (b.milik || sup ? `<button type="button" data-lepas="${esc(b.id)}">Lepas</button>` : '') + '</tr>').join('') : '';
  } catch (_) {}
}
let sedangAmbil = false;
onKirim('#fNomor', async (d, f) => {
  if (sedangAmbil) return;
  sedangAmbil = true;
  const nama = d.customer.trim().toLowerCase();
  const c = customer.find(x => x.Nama.toLowerCase() === nama);
  if (nama && !c) return pesan('Pilih nama customer dari daftar, atau kosongkan');
  try {
    const [n, catatan] = await ambilOtomatis('nomor.ambil', { Tanggal: tglNomor(), Dari: d.Dari, Jumlah: d.Jumlah, CustomerID: c ? c.CustomerID : '' }, f.Dari);
    $('#hasilNomor').style.color = '#15803d';
    $('#hasilNomor').textContent = catatan + 'Nomor ' + n.join(', ') + ' sudah terkunci atas nama Anda.';
    f.reset();
  } catch (e) {
    $('#hasilNomor').style.color = '#c0262d';
    $('#hasilNomor').textContent = e.message;
  }
  // Tombol baru aktif lagi setelah daftar nomor terkunci tampil
  try { await muatNomor(); } finally { sedangAmbil = false; }
});
$('#tNomor').onclick = async e => {
  const { pakai, lepas } = e.target.dataset;
  if (pakai) {
    const b = daftarNomor.find(x => x.id === pakai), f = $('#fInv');
    if (ubahId || (drafId && b.CustomerID && b.CustomerID !== f.CustomerID.value)) formBaru();
    f.Urut.value = b.urut;
    if (!f.Tanggal.value) f.Tanggal.value = tglNomor();
    if (b.CustomerID && pilihanCust().some(o => o.value === b.CustomerID)) pilihCustomer(b.CustomerID);
    f.scrollIntoView();
  }
  if (lepas && confirm('Lepas nomor ini agar bisa dipakai orang lain?')) {
    try { await api('nomor.lepas', { id: lepas }); } catch (_) {}
    await muatNomor();
  }
};
$('#fInv').Tanggal.addEventListener('change', muatNomor);
document.querySelector('nav [data-h=inv]').addEventListener('click', muatNomor);
document.querySelector('nav [data-h=inv]').addEventListener('click', muatDraf);
// Diperbarui sendiri agar nomor yang diambil rekan cepat terlihat
setInterval(() => { if (token && !$('#inv').hidden && !document.hidden) muatNomor(); }, 30000);
$('#keluar').addEventListener('click', () => { daftarDraf = []; $('#tDraf').innerHTML = $('#cariDraf').value = ''; $('#jmlDraf').textContent = 0; });
$('#keluar').addEventListener('click', () => { daftarNomor = []; $('#tNomor').innerHTML = $('#hasilNomor').textContent = ''; $('#fNomor').reset(); });

/* Unduh Excel */
async function buatExcel(id) {
  $('#unduh').textContent = 'Menyiapkan Excel...';
  try {
    const r = await api('invoice.excel', { id });
    $('#unduh').innerHTML = `<a class="panel" download="${esc(r.nama)}" href="data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${r.isi}">⬇ Unduh ${esc(r.nama)}</a>`;
    $('#unduh').scrollIntoView();
  } catch (_) { $('#unduh').textContent = ''; }
}

/* Izin revisi */
function tombolRevisi(x) {
  if (!invAktif(x)) return '';
  const id = esc(x.InvoiceID);
  if (saya.Peran === 'Supervisor' || x.Revisi === 'Diizinkan') return `<button data-ubah="${id}" class="utama">Revisi</button>`;
  if (x.Revisi === 'Menunggu') return '<button disabled>Menunggu izin</button>';
  if (x.Status !== 'Belum Bayar') return '';
  const tolak = x.Revisi === 'Ditolak' ? `<span style="color:#c0262d">Ditolak${x.CatatanRevisi ? ': ' + esc(x.CatatanRevisi) : ''}</span> ` : '';
  return tolak + `<button data-izin="${id}">Minta izin revisi</button>`;
}
// Tanggal diterima: Admin AR hanya bisa mengisi yang masih kosong, Supervisor bisa mengubah dan menghapus
function tombolTgl(x) {
  if (!invAktif(x)) return '';
  const id = esc(x.InvoiceID);
  if (saya.Peran === 'Supervisor') return `<button data-tgl="${id}">${x.TglDiterima ? 'Ubah tgl diterima' : 'Isi tgl diterima'}</button>`;
  return x.TglDiterima ? '' : `<button data-tgl="${id}">Isi tgl diterima</button>`;
}
let idTgl = '';
function isiTglDiterima(id) {
  idTgl = id;
  const x = invoice.find(i => i.InvoiceID === id), f = $('#fTgl');
  f.reset();
  $('#judulTgl').textContent = 'Tanggal diterima ' + x.NoInvoice;
  f.TglDiterima.value = x.TglDiterima || '';
  f.TglDiterima.min = x.Tanggal;
  f.TglDiterima.max = new Date().toLocaleDateString('sv-SE');
  f.TglDiterima.disabled = saya.Peran !== 'Supervisor' && !!x.TglDiterima;
  $('#dlgTgl').showModal();
}
$('#tutupTgl').onclick = () => $('#dlgTgl').close();
onKirim('#fTgl', async d => {
  const r = await api('invoice.tglDiterima', { id: idTgl, TglDiterima: d.TglDiterima || '' });
  $('#dlgTgl').close();
  const x = invoice.find(i => i.InvoiceID === idTgl);
  if (x) { x.TglDiterima = r.TglDiterima; x.JatuhTempo = r.JatuhTempo; }
  tampilInvoice();
  pesan(r.TglDiterima ? 'Tanggal diterima disimpan' : 'Tanggal diterima dihapus');
});
let idIzin = '';
function mintaIzin(id) {
  idIzin = id;
  $('#fIzin').reset();
  $('#judulIzin').textContent = 'Minta izin revisi ' + inv(id).NoInvoice;
  $('#dlgIzin').showModal();
}
$('#tutupIzin').onclick = () => $('#dlgIzin').close();
onKirim('#fIzin', async d => {
  await api('revisi.minta', { id: idIzin, ...d });
  $('#dlgIzin').close();
  pesan('Permintaan terkirim ke Supervisor');
  await muatInvoice();
});
async function muatRevisi() {
  try {
    const d = await api('revisi.daftar');
    const n = d.filter(r => r.Status === 'Menunggu').length;
    $('#jmlRevisi').hidden = !n; $('#jmlRevisi').textContent = n;
    $('#tRevisi').innerHTML = '<tr><th>No. Invoice<th>Customer<th>Diminta oleh<th>Mau diganti<th>Alasan<th>Keputusan</tr>' + (d.map(r =>
      `<tr><td>${esc(r.NoInvoice)}<td>${esc(r.Customer)}<td>${esc(r.PIC)}<br><small>${esc(r.Waktu)}</small><td>${esc(r.Diganti)}<td>${esc(r.Alasan)}<td>` +
      (r.Status === 'Menunggu' ? `<button type="button" class="utama" data-ya="${esc(r.RevisiID)}">Izinkan</button> <button type="button" data-tidak="${esc(r.RevisiID)}">Tolak</button>`
        : esc(r.Status) + (r.Catatan ? ': ' + esc(r.Catatan) : '')) + '</tr>').join('') || '<tr><td colspan="6">Belum ada permintaan revisi.</tr>');
  } catch (_) {}
}
$('#tRevisi').onclick = async e => {
  const { ya, tidak } = e.target.dataset;
  if (!ya && !tidak) return;
  const catatan = tidak ? prompt('Alasan ditolak (boleh kosong):', '') : '';
  if (catatan === null) return;
  e.target.disabled = true;
  try { await api('revisi.putus', { id: ya || tidak, izinkan: !!ya, Catatan: catatan }); pesan(ya ? 'Revisi diizinkan' : 'Revisi ditolak'); } catch (_) {}
  await muatRevisi();
};
document.querySelector('nav [data-h=revisi]').addEventListener('click', muatRevisi);
// Supervisor melihat jumlah permintaan baru; admin melihat keputusan tanpa memuat ulang
setInterval(() => {
  if (!token || document.hidden) return;
  if (saya.Peran === 'Supervisor') muatRevisi();
  else if (!$('#inv').hidden && !ubahId) muatInvoice();
}, 30000);
$('#keluar').addEventListener('click', () => { $('#tRevisi').innerHTML = ''; $('#jmlRevisi').hidden = true; $('#dlgIzin').close(); });

/* Pencarian di Bukti Potong: baris disembunyikan saja, isian yang belum disimpan tidak hilang */
let saringBupot = {};
function saringkanBupot() {
  const t = $('#tBupot');
  t.querySelectorAll('tr[data-cari]').forEach(tr => {
    const d = JSON.parse(tr.dataset.cari);
    const cocok = Object.entries(saringBupot).every(([k, v]) => {
      const q = v.trim().toLowerCase();
      if (!q) return true;
      if (k === 'PPh23') return d[k].includes(q.replace(/\D/g, ''));
      return d[k].toLowerCase().includes(q);
    });
    tr.classList.toggle('buang', !cocok);
  });
  if (t.ulang) t.ulang();
}
function pasangCariBupot(data) {
  const t = $('#tBupot'), nilai = k => esc(saringBupot[k]);
  const isian = (k, tipe, tambahan) => `<th><input type="${tipe}" data-sb="${k}" value="${nilai(k)}" aria-label="Cari ${k}" ${tambahan || ''}>`;
  [...t.rows].slice(1).forEach((tr, i) => {
    const x = data[i];
    if (!x) return;
    tr.dataset.cari = JSON.stringify({ NoInvoice: x.NoInvoice, Nama: x.Nama, PPh23: String(x.PPh23), NoBupot: x.NoBupot || '', TglBupot: x.TglBupot || '' });
  });
  const daftar = (id, nilaiNya) => `<datalist id="${id}">${opsi(data.map(nilaiNya))}</datalist>`;
  t.rows[0].insertAdjacentHTML('afterend', `<tr class="saring">${isian('NoInvoice', 'search', 'placeholder="🔍 nomor" list="bpNo" autocomplete="off"')}` +
    `${isian('Nama', 'search', 'placeholder="🔍 pilih / ketik nama" list="custBupot" autocomplete="off"')}${isian('PPh23', 'search', 'placeholder="🔍" list="bpPph" autocomplete="off"')}` +
    `${isian('NoBupot', 'search', 'placeholder="🔍" list="bpBukti" autocomplete="off"')}${isian('TglBupot', 'date')}<th><button type="button" data-bersihbupot>✕ Hapus</button>` +
    daftar('custBupot', x => x.Nama) + daftar('bpNo', x => x.NoInvoice) + daftar('bpPph', x => rp(x.PPh23)) + daftar('bpBukti', x => x.NoBupot) + '</tr>');
  saringkanBupot();
}
$('#tBupot').oninput = e => {
  const k = e.target.dataset.sb;
  if (k) { saringBupot[k] = e.target.value; return saringkanBupot(); }
  // Tanggal terisi hari ini begitu nomor bukti potong diketik
  const tr = e.target.closest('tr'), tgl = tr.querySelector('input[type=date]');
  if (e.target !== tgl && e.target.value && !tgl.value) tgl.value = new Date().toLocaleDateString('sv-SE');
};
$('#tBupot').addEventListener('click', e => {
  if (!e.target.hasAttribute('data-bersihbupot')) return;
  saringBupot = {};
  document.querySelectorAll('#tBupot [data-sb]').forEach(i => i.value = '');
  saringkanBupot();
});

/* Jadwal penerimaan */
const dicentang = new Set();
const tglTampil = t => t ? t.split('-').reverse().join('/') : '';
function tampilJadwal() {
  const hari = new Date().toLocaleDateString('sv-SE'), q = $('#jCust').value.trim().toLowerCase();
  const buka = invoice.filter(x => invAktif(x) && x.Sisa > 1);
  $('#custJadwal').innerHTML = [...new Set(buka.map(x => x.Nama))].sort().map(n => `<option value="${esc(n)}">`).join('');
  const d = buka.filter(x => x.Nama.toLowerCase().includes(q) && (!$('#jTempo').checked || x.JatuhTempo < hari))
    .sort((a, b) => a.JatuhTempo.localeCompare(b.JatuhTempo) || a.Nama.localeCompare(b.Nama));
  // Yang tidak tampil tidak ikut dijadwalkan
  const tampak = new Set(d.map(x => x.InvoiceID));
  dicentang.forEach(id => tampak.has(id) || dicentang.delete(id));
  $('#tJadwal').innerHTML = '<tr><th><input type="checkbox" id="jSemua" title="Centang semua yang tampil"><th>Customer<th>No. Invoice<th>Jatuh tempo<th>Telat<th>Sisa<th>Estimasi diterima<th>Catatan<th></tr>' + (d.map(x => {
    const telat = Math.round((Date.parse(hari) - Date.parse(x.JatuhTempo)) / 864e5);
    return `<tr data-id="${esc(x.InvoiceID)}"><td><input type="checkbox" class="jPilih" ${dicentang.has(x.InvoiceID) ? 'checked' : ''}><td>${esc(x.Nama)}<td>${esc(x.NoInvoice)}<td>${tglTampil(x.JatuhTempo)}` +
      `<td>${telat > 0 ? '<b style="color:#c0262d">' + telat + ' hari</b>' : '-'}<td>${rp(x.Sisa)}<td><input type="date" value="${esc(x.Estimasi)}"><td><input class="jNote" value="${esc(x.CatatanJadwal)}" maxlength="200"><td><button type="button" data-simpan>Simpan</button></tr>`;
  }).join('') || '<tr><td colspan="9">Tidak ada invoice yang belum dibayar.</tr>');
}
async function simpanJadwal(ids, Tanggal, Catatan) {
  const n = await api('jadwal.simpan', { ids, Tanggal, Catatan });
  pesan(Tanggal ? n + ' invoice dijadwalkan' : 'Jadwal dihapus');
  await muatBayar();
}
$('#jCust').oninput = $('#jTempo').onchange = tampilJadwal;
$('#tJadwal').onchange = e => {
  const semua = e.target.id === 'jSemua';
  if (semua) document.querySelectorAll('#tJadwal .jPilih').forEach(c => c.checked = e.target.checked);
  document.querySelectorAll('#tJadwal .jPilih').forEach(c => dicentang[c.checked ? 'add' : 'delete'](c.closest('tr').dataset.id));
};
$('#tJadwal').onclick = async e => {
  if (!e.target.hasAttribute('data-simpan')) return;
  const tr = e.target.closest('tr');
  e.target.disabled = true;
  try { await simpanJadwal([tr.dataset.id], tr.querySelector('input[type=date]').value, tr.querySelector('.jNote').value); } catch (_) { e.target.disabled = false; }
};
$('#jTerapkan').onclick = async e => {
  if (!dicentang.size) return pesan('Centang invoice dulu');
  if (!$('#jTgl').value) return pesan('Pilih tanggal estimasi dulu');
  e.target.disabled = true;
  try { await simpanJadwal([...dicentang], $('#jTgl').value, $('#jCatatan').value); dicentang.clear(); tampilJadwal(); } catch (_) {}
  e.target.disabled = false;
};
// Periode awal: bulan ini sampai akhir bulan depan
function periodeAwal() {
  const n = new Date();
  $('#rDari').value = new Date(n.getFullYear(), n.getMonth(), 1).toLocaleDateString('sv-SE');
  $('#rSampai').value = new Date(n.getFullYear(), n.getMonth() + 2, 0).toLocaleDateString('sv-SE');
}
periodeAwal();
document.querySelectorAll('[data-rekap]').forEach(b => b.onclick = async () => {
  const Format = b.dataset.rekap;
  b.disabled = true;
  $('#rUnduh').textContent = 'Menyiapkan...';
  try {
    const r = await api('jadwal.rekap', { Dari: $('#rDari').value, Sampai: $('#rSampai').value, Kelompok: $('#rKelompok').value, Format });
    if (Format) {
      const tipe = Format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      $('#rUnduh').innerHTML = `<a class="panel" download="${esc(r.nama)}" href="data:${tipe};base64,${r.isi}">⬇ Unduh ${esc(r.nama)}</a>`;
    } else {
      $('#rUnduh').textContent = '';
      $('#tRekap').innerHTML = r.baris.map(row => !row.length ? '<tr class="judul"><td>&nbsp;</tr>'
        : row[0].garis ? '<tr>' + row.map(c => `<td colspan="${c.lebar}" ${c.tebal ? 'class="tebal"' : ''}>${esc(c.v)}`).join('') + '</tr>'
          : `<tr class="judul"><td colspan="11">${esc(row[0].v)}</tr>`).join('');
    }
  } catch (_) { $('#rUnduh').textContent = ''; }
  b.disabled = false;
});
$('#keluar').addEventListener('click', () => { saringBupot = {}; dicentang.clear(); $('#tJadwal').innerHTML = $('#tRekap').innerHTML = $('#rUnduh').textContent = $('#jCust').value = ''; });

/* Hapus massal */
$('#pilihSemua').onclick = () => {
  const c = [...document.querySelectorAll('#tInv .pilih')], nyala = c.some(x => !x.checked);
  c.forEach(x => x.checked = nyala);
};
$('#hapusPilih').onclick = () => hapusInvoiceUI([...document.querySelectorAll('#tInv .pilih:checked')].map(c => c.value));
/* 10 baris per halaman */
const PER_HALAMAN = 10;
['#tInv', '#tCust', '#tTerima', '#tBupot', '#tDraf', '#tHarga', '#tManual', '#mGrid'].forEach(id => {
  const t = $(id), alat = document.createElement('div');
  alat.className = 'alat';
  t.parentElement.after(alat);
  let hal = 1;
  const gambar = () => {
    const baris = [...t.rows].slice(1).filter(r => !r.classList.contains('saring') && !r.classList.contains('buang')), n = Math.max(1, Math.ceil(baris.length / PER_HALAMAN));
    if (t.dataset.awal) { hal = 1; delete t.dataset.awal; }
    if (t.dataset.akhir) { hal = n; delete t.dataset.akhir; }
    hal = Math.min(hal, n);
    baris.forEach((r, i) => r.hidden = i < (hal - 1) * PER_HALAMAN || i >= hal * PER_HALAMAN);
    alat.innerHTML = baris.length > PER_HALAMAN
      ? `<span>Halaman <b>${hal}</b> dari ${n} (Total ${baris.length})</span><button type="button" data-g="-1" ${hal === 1 ? 'disabled' : ''}>‹ Prev</button><button type="button" data-g="1" ${hal === n ? 'disabled' : ''}>Next ›</button>` : '';
  };
  alat.onclick = e => { const g = Number(e.target.dataset.g); if (g) { hal += g; gambar(); } };
  new MutationObserver(gambar).observe(t, { childList: true, subtree: true });
  t.ulang = () => { hal = 1; gambar(); };
});

/* Lihat sandi dan Enter untuk masuk */
$('#mata').onclick = () => {
  const s = $('#sandiMasuk'), lihat = s.type === 'password';
  s.type = lihat ? 'text' : 'password';
  $('#mata').textContent = lihat ? '🙈' : '👁';
};
$('#fLogin').onkeydown = e => {
  if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); $('#fLogin').requestSubmit($('#fLogin .utama')); }
};

/* ---------- Daftar harga ---------- */
let harga = [];
const custNama = id => (customer.find(c => c.CustomerID === id) || {}).Nama || '-';
async function muatHarga() {
  try { harga = await api('harga.list'); } catch (_) { return; }
  tampilHarga(); isiPilihHarga();
}
function tampilHarga() {
  if (!saya || saya.Peran !== 'Supervisor') return;
  const sel = $('#fHarga').CustomerID, lama = sel.value;
  sel.innerHTML = '<option value="">Pilih customer</option>' + customer.filter(c => c.Aktif === 'YA').sort((a, b) => a.Nama.localeCompare(b.Nama))
    .map(c => `<option value="${esc(c.CustomerID)}">${esc(c.Nama)}</option>`).join('');
  sel.value = lama;
  $('#dlHarga').innerHTML = opsi(harga.flatMap(h => [custNama(h.CustomerID), h.Rute, h.Catatan]));
  const kata = $('#cariHarga').value.toLowerCase().split(/\s+/).filter(Boolean);
  const d = harga.filter(h => { const t = [custNama(h.CustomerID), h.Rute, h.Jenis, h.Catatan].join(' ').toLowerCase(); return kata.every(k => t.includes(k)); });
  $('#jmlHarga').textContent = d.length + ' harga';
  const isi = (k, v, lebar) => `<input data-k="${k}" value="${esc(v)}" aria-label="${k}" style="width:${lebar}px">`;
  $('#tHarga').innerHTML = '<tr><th>Customer<th>Tujuan / Rute<th>Jenis<th>Satuan<th>Harga (Rp)<th>Catatan<th></tr>' + (d.map(h =>
    `<tr data-id="${esc(h.HargaID)}"><td>${esc(custNama(h.CustomerID))}<td>${isi('Rute', h.Rute, 240)}<td>${isi('Jenis', h.Jenis, 150)}<td>${isi('Satuan', h.Satuan, 70)}<td>${isi('Harga', rp(h.Harga), 120)}<td>${isi('Catatan', h.Catatan, 130)}<td><button type="button" data-simpanharga>Simpan</button> <button type="button" data-hapusharga>Hapus</button></tr>`).join('')
    || '<tr><td colspan="7">Belum ada harga. Buka "Impor dari Excel" di atas.</tr>');
}
$('#cariHarga').oninput = () => { $('#tHarga').dataset.awal = '1'; tampilHarga(); };
onKirim('#fHarga', async (d, f) => { d.Harga = angka(d.Harga); await api('harga.simpan', d); f.reset(); pesan('Harga disimpan'); await muatHarga(); });
onKirim('#fImporHarga', async (d, f) => {
  const baris = pecah(d.teks).filter(b => b.length >= 6 && !/^nama customer/i.test(b[0].trim()) && b[0].trim())
    .map(b => [b[0], b[1], b[2], b[3], b[4], angka(b[5]), b[6] || '']);
  if (!baris.length) return pesan('Tidak ada baris yang terbaca. Salin kolom A sampai G dari Excel.');
  const r = await api('harga.impor', { baris });
  $('#hasilHarga').textContent = r.masuk + ' harga tersimpan untuk ' + r.customer + ' customer.' + (r.lewati ? '\n' + r.lewati + ' baris berharga kosong/0 dilewati.' : '')
    + (r.gagal.length ? '\nCustomer tidak ditemukan (harganya belum masuk):\n- ' + r.gagal.join('\n- ') : '');
  f.reset(); await muatHarga();
});
$('#tHarga').onclick = async e => {
  const tr = e.target.closest('tr[data-id]');
  if (!tr) return;
  const h = harga.find(x => x.HargaID === tr.dataset.id);
  if (e.target.hasAttribute('data-simpanharga')) {
    const d = { HargaID: h.HargaID, CustomerID: h.CustomerID };
    tr.querySelectorAll('[data-k]').forEach(i => d[i.dataset.k] = i.value);
    d.Harga = angka(d.Harga);
    try { await api('harga.simpan', d); pesan('Harga disimpan'); await muatHarga(); } catch (_) {}
  }
  if (e.target.hasAttribute('data-hapusharga') && confirm('Hapus harga ini?')) {
    try { await api('harga.hapus', { id: h.HargaID }); pesan('Harga dihapus'); await muatHarga(); } catch (_) {}
  }
};

/* Harga di form invoice. Baris subsidi tidak ikut dipilih karena dihitung sendiri oleh kolom Subsidi Lift */
const hargaCust = () => harga.filter(h => h.CustomerID === $('#fInv').CustomerID.value && String(h.Catatan).toUpperCase() !== 'SUBSIDI');
const lembur = h => /over\s*time|lembur/i.test(h.Jenis);
function isiPilihHarga() {
  const d = hargaCust();
  $('#kotakHarga').hidden = !d.length;
  $('#pilihHarga').innerHTML = d.map(h => `<option value="${esc(h.HargaID)}">${esc([h.Rute, /harga per unit/i.test(h.Jenis) ? '' : h.Jenis, h.Catatan === '-' ? '' : h.Catatan].filter(Boolean).join(' · '))} — Rp ${rp(h.Harga)}</option>`).join('');
  const ot = d.find(lembur);
  $('#sTarif').value = ot ? rp(ot.Harga) : '714.286';
}
let barisFokus = null;
$('#grid').addEventListener('focusin', e => barisFokus = e.target.closest('tr'));
function isiHarga(semua) {
  const h = hargaCust().find(x => x.HargaID === $('#pilihHarga').value);
  if (!h || !jenisGrid) return pesan('Pilih customer dan harga dulu');
  const kol = KOL[jenisGrid], sewa = jenisGrid === 'sewa';
  if (sewa) $(lembur(h) ? '#sTarif' : '#sHarga').value = rp(h.Harga);
  let n = kol.findIndex(k => k[3] === 'p');
  if (n < 0) n = kol.findIndex(k => k[1] === 4 && k[3] !== 'j');
  if (sewa && lembur(h)) n = 7;
  // Di tabel sewa, mengisi semua yang kosong akan mengubah tiap tanggal menjadi baris sewa
  if (sewa && semua) return pesan('Harga sudah dipasang di kotak tarif. Untuk mengisi satu baris, klik barisnya lalu "Isi ke baris yang sedang dipilih".');
  const trs = semua ? [...$('#grid').rows].slice(1) : barisFokus && barisFokus.isConnected ? [barisFokus] : [];
  let jml = 0;
  trs.forEach(tr => {
    const el = tr.querySelector(`[data-n="${n}"]`);
    if (!el || (semua && el.value.trim())) return;
    let nilai = h.Harga;
    // Harga per unit/truk yang diisi ke kolom jumlah dikalikan banyaknya
    const iq = kol.findIndex(k => k[3] === 'q');
    if (iq >= 0 && kol[n][3] === 'n' && !sewa && (h.Satuan === 'unit' || jenisGrid === 'truk')) {
      const q = tr.querySelector(`[data-n="${iq}"]`);
      if (!angka(q.value)) q.value = 1;
      nilai = h.Harga * angka(q.value);
    }
    el.value = rp(nilai);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    if (sewa) el.dispatchEvent(new Event('change', { bubbles: true }));
    jml++;
  });
  pesan(jml ? 'Harga diisi ke ' + jml + ' baris' : semua ? 'Tidak ada harga yang kosong' : 'Klik dulu salah satu kotak di baris yang mau diisi');
  hitung(); kotor = true;
}
$('#hargaBaris').onclick = () => isiHarga(false);
$('#hargaKosong').onclick = () => isiHarga(true);
// Peringatan saja: harga di rincian yang tidak ada di daftar harga customer
function cekHarga(rows) {
  const d = harga.filter(h => h.CustomerID === $('#fInv').CustomerID.value);
  let teks = '';
  if (d.length && rows.length && jenisDari(templat(), rows) !== 'sewa') {
    const t = templat(), jenis = jenisDari(t, rows), satuan = KOL[jenis].some(k => k[3] === 'p'), ada = new Set(d.map(h => Number(h.Harga)));
    let beda = rows.filter(r => !(Number(r[4]) < 0) && !(t === 'T25' && !r[2]))
      // Di kolom jumlah, angkanya boleh berupa harga satuan dikali banyaknya
      .map(r => satuan ? [angka(String(r[6]).split('|')[0])] : [Number(r[4]), Number(r[4]) / (Number(r[3]) || 1)])
      .filter(v => v[0] > 0 && !v.some(x => ada.has(x))).map(v => v[0]);
    // T26: baris campuran (mis. REGULAR + PREMIUM) benar bila jumlahnya = tiap tipe x harganya di satu rute
    if (t === 'T26') {
      const rute = {};
      d.forEach(h => (rute[h.Rute] = rute[h.Rute] || {})[rapiKat(h.Catatan)] = Number(h.Harga));
      const cocok = r => { const n = String(r[6] || '').split('|').map(Number); return n.some(x => x > 0) && Object.values(rute).some(h =>
        ['REGULAR', 'MEDIUM', 'PREMIUM', 'EMI'].reduce((a, k, i) => a + (n[i] ? n[i] * (h[k] || NaN) : 0), 0) === Number(r[4])); };
      beda = rows.filter(r => Number(r[4]) > 0 && !cocok(r) && !ada.has(Number(r[4]) / (Number(r[3]) || 1))).map(r => Number(r[4]));
    }
    if (beda.length) teks = '⚠ Periksa harga: ' + beda.length + ' baris tidak sama dengan daftar harga (Rp ' + [...new Set(beda)].slice(0, 5).map(rp).join(', Rp ') + '). Invoice tetap bisa disimpan.';
  }
  $('#cekHarga').textContent = teks;
}

/* ---------- Laporan PPN ---------- */
let rekonPPN = [], ppnRekap = [], ppnRinci = [];
const KODE_PPN = ['04', '05', '08'];
// Kode 04 dan 08 memakai DPP nilai lain 11/12 dari nilai jasa; PPN kode 08 dibebaskan (tidak ditagih)
const dpp = x => x.KodePajak === '05' ? Number(x.NilaiJasa) : Math.round(Number(x.NilaiJasa) * 11 / 12);
const ppnFaktur = x => x.KodePajak === '08' ? Math.round(Number(x.NilaiJasa) * 11 / 100) : Number(x.PPN || 0);
$('#pBulan').value = new Date().toLocaleDateString('sv-SE').slice(0, 7);
function tampilPPN() {
  if (!saya || saya.Peran !== 'Supervisor') return;
  const bln = $('#pBulan').value, P = PP.ppn, rentang = !!P && P.mode === 'tanggal';
  const diPeriode = t => rentang ? P.cocok(t) : t.slice(0, 7) === bln;
  // Penjualan barang bekas ikut kode 04; tidak ada di invoice, tagihan, maupun dashboard
  const daftar = invoice.filter(x => invAktif(x) && diPeriode(x.Tanggal)).sort((a, b) => parseInt(a.NoInvoice, 10) - parseInt(b.NoInvoice, 10))
    .concat(barang.filter(x => diPeriode(x.Tanggal)).sort((a, b) => a.Tanggal.localeCompare(b.Tanggal)).map(x => {
      const nilai = Number(x.Nilai), ppn = Math.round(nilai * 11 / 100);
      return { barang: true, KodePajak: '04', NilaiJasa: nilai, PPN: ppn, TotalTagihan: nilai + ppn, NoInvoice: x.Nomor || '-', Tanggal: x.Tanggal, Nama: x.Pembeli, NPWP: x.NPWP, NoFaktur: x.NoFaktur };
    }));
  const jumlah = d => [d.length, total(d, x => x.NilaiJasa), total(d, dpp), total(d, ppnFaktur), total(d, x => x.TotalTagihan)];
  const selisih = v => v === null ? '-' : v === 0 ? '<span class="lunas">✔ Cocok</span>' : `<b style="color:#c0262d">${rp(v)}</b>`;
  ppnRekap = [['Kode pajak', 'Jumlah transaksi', 'Nilai jasa / barang', 'DPP', 'PPN', 'Total + PPN', 'DPP Coretax', 'PPN Coretax', 'Selisih DPP', 'Selisih PPN']];
  const baris = KODE_PPN.map(k => {
    const [n, nilai, d, ppn, tot] = jumlah(daftar.filter(x => x.KodePajak === k));
    const c = rekonPPN.find(r => r.Kunci === bln + '|' + k) || {};
    const cd = c.DPP === undefined || c.DPP === '' ? null : Number(c.DPP), cp = c.PPN === undefined || c.PPN === '' ? null : Number(c.PPN);
    const sd = cd === null ? null : d - cd, sp = cp === null ? null : ppn - cp;
    ppnRekap.push([k, n, rp(nilai), rp(d), rp(ppn), rp(tot), cd === null ? '' : rp(cd), cp === null ? '' : rp(cp), sd === null ? '' : rp(sd), sp === null ? '' : rp(sp)]);
    return `<tr data-kode="${k}"><td><b>${k}</b>${k === '08' ? '<br><small>PPN dibebaskan</small>' : ''}<td>${n}<td>${rp(nilai)}<td>${rp(d)}<td><b>${rp(ppn)}</b><td>${rp(tot)}<td><input data-c="DPP" inputmode="numeric" value="${cd === null ? '' : rp(cd)}" style="width:120px"><td><input data-c="PPN" inputmode="numeric" value="${cp === null ? '' : rp(cp)}" style="width:110px"><td>${selisih(sd)}<td>${selisih(sp)}<td><button type="button" data-rekon>Simpan</button></tr>`;
  }).join('');
  const s = jumlah(daftar);
  const dipungut = total(daftar.filter(x => x.KodePajak !== '08'), x => x.PPN);
  s[3] = dipungut;
  ppnRekap.push(['TOTAL (PPN dipungut: 04 + 05)', s[0], rp(s[1]), rp(s[2]), rp(s[3]), rp(s[4]), '', '', '', '']);
  $('#tPpn').innerHTML = '<tr>' + ppnRekap[0].map(v => '<th>' + v).join('') + '<th></tr>' + baris +
    `<tr><td><b>TOTAL</b><br><small>PPN dipungut 04+05</small><td><b>${s[0]}</b><td><b>${rp(s[1])}</b><td><b>${rp(s[2])}</b><td><b>${rp(s[3])}</b><td><b>${rp(s[4])}</b><td colspan="5"></tr>`;
  // Pendapatan dipisah antara jasa dan penjualan barang
  const pendapatan = [['Pendapatan jasa', daftar.filter(x => !x.barang)], ['Pendapatan penjualan barang', daftar.filter(x => x.barang)]].map(([judul, d]) => {
    const j = jumlah(d);
    j[3] = total(d.filter(x => x.KodePajak !== '08'), x => x.PPN);
    return [judul, j[0], rp(j[1]), rp(j[2]), rp(j[3]), rp(j[4])];
  });
  pendapatan.forEach(x => {
    ppnRekap.push(x.concat('', '', '', ''));
    $('#tPpn').insertAdjacentHTML('beforeend', '<tr>' + x.map(v => '<td>' + esc(v)).join('') + '<td colspan="5">');
  });
  // Pencocokan Coretax hanya per bulan; untuk rentang tanggal kolomnya tidak dipakai
  if (rentang) {
    ppnRekap = ppnRekap.map(r => r.slice(0, 6));
    $('#tPpn').innerHTML = ppnRekap.map((r, i) => '<tr>' + r.map(v => (i ? '<td>' : '<th>') + esc(v)).join('') + '</tr>').join('');
  }
  const fpDari = x => x.barang ? x.NoFaktur : (faktur.find(f => f.InvoiceID === x.InvoiceID) || {}).NoFaktur;
  ppnRinci = [['Kode', 'No. Faktur Pajak', 'No. Invoice', 'Tanggal', 'Customer / Pembeli', 'NPWP', 'Jenis', 'Nilai jasa / barang', 'DPP', 'PPN', 'Total + PPN']];
  KODE_PPN.forEach(k => {
    const d = daftar.filter(x => x.KodePajak === k);
    if (!d.length) return;
    d.forEach(x => ppnRinci.push([k, fpDari(x) || 'belum ada', x.NoInvoice, tglTampil(x.Tanggal), x.Nama, x.barang ? x.NPWP : (customer.find(c => c.CustomerID === x.CustomerID) || {}).NPWP || '',
      x.barang ? 'Penjualan barang' : 'Jasa', rp(x.NilaiJasa), rp(dpp(x)), rp(ppnFaktur(x)), rp(x.TotalTagihan)]));
    const j = jumlah(d);
    ppnRinci.push(['SUBTOTAL ' + k, '', '', '', '', '', '', rp(j[1]), rp(j[2]), rp(j[3]), rp(j[4])]);
  });
  $('#tPpnRinci').innerHTML = ppnRinci.map((r, i) => '<tr>' + r.map(v => (i ? '<td>' : '<th>') + (/^SUBTOTAL/.test(r[0]) ? '<b>' + esc(v) + '</b>' : esc(v))).join('') + '</tr>').join('')
    + (ppnRinci.length === 1 ? '<tr><td colspan="11">Belum ada transaksi di periode ini.</tr>' : '');
}
async function muatRekonPPN() { try { [rekonPPN, faktur, barang] = await Promise.all([api('ppn.rekon'), api('fp.list'), api('barang.list')]); tampilPPN(); } catch (_) {} }

/* ---------- Penjualan barang bekas ---------- */
let barang = [], barangID = '';
const fB = () => $('#fBarang');
function hitungB() {
  const n = angka(fB().Nilai.value);
  $('#bHitung').textContent = 'Kode pajak 04 · DPP nilai lain Rp ' + rp(Math.round(n * 11 / 12)) + ' · PPN Rp ' + rp(Math.round(n * 11 / 100)) + ' · Total + PPN Rp ' + rp(n + Math.round(n * 11 / 100));
}
function baruB() {
  fB().reset(); barangID = ''; fB().Tanggal.value = new Date().toLocaleDateString('sv-SE');
  $('#judulBarang').textContent = 'Catat penjualan barang bekas'; hitungB();
}
const barangPeriode = () => barang.filter(x => !PP.barang || PP.barang.cocok(x.Tanggal)).sort((a, b) => a.Tanggal.localeCompare(b.Tanggal));
function tampilB() {
  const d = barangPeriode();
  $('#bTotal').textContent = d.length + ' penjualan · Harga jual Rp ' + rp(total(d, x => x.Nilai)) + ' · PPN Rp ' + rp(total(d, x => Math.round(x.Nilai * 11 / 100)));
  $('#tBarang').innerHTML = '<tr><th>Tanggal<th>No. invoice / nota<th>Pembeli<th>Uraian barang<th>Harga jual<th>PPN<th>No. faktur pajak<th></tr>' + (d.map(x =>
    `<tr data-id="${esc(x.BarangID)}"><td>${tglTampil(x.Tanggal)}<td>${esc(x.Nomor)}<td>${esc(x.Pembeli)}<td>${esc(x.Uraian)}<td>${rp(x.Nilai)}<td>${rp(Math.round(x.Nilai * 11 / 100))}<td>${esc(x.NoFaktur || 'belum ada')}<td><button type="button" data-b="ubah">Ubah</button> <button type="button" data-b="hapus">Hapus</button></tr>`).join('') || '<tr><td colspan="8">Belum ada.</tr>');
}
async function muatB() { try { barang = await api('barang.list'); tampilB(); } catch (_) {} }
const dataBarang = () => {
  const d = barangPeriode(), ppn = x => Math.round(x.Nilai * 11 / 100);
  const rinci = [['No', 'Tanggal', 'No. invoice / nota', 'Pembeli', 'NPWP', 'Uraian barang', 'Harga jual', 'PPN', 'No. faktur pajak']]
    .concat(d.map((x, i) => [i + 1, tglID(x.Tanggal), x.Nomor, x.Pembeli, x.NPWP, x.Uraian, rp(x.Nilai), rp(ppn(x)), x.NoFaktur]));
  if (d.length) rinci.push(['TOTAL', '', '', '', '', '', rp(total(d, x => x.Nilai)), rp(total(d, ppn)), '']);
  return { nama: 'Penjualan Barang ' + PP.barang.judul(), judul: 'B. RINCIAN PENJUALAN BARANG', rinci,
    rekap: [['Jumlah penjualan', 'Harga jual', 'PPN'], [d.length, rp(total(d, x => x.Nilai)), rp(total(d, ppn))]] };
};
$('#fBarang').oninput = hitungB;
$('#bBaru').onclick = baruB;
onKirim('#fBarang', async d => {
  d.BarangID = barangID;
  await api('barang.simpan', d);
  pesan('Penjualan barang disimpan');
  baruB(); await muatB();
});
$('#tBarang').onclick = async e => {
  const aksi = e.target.dataset.b;
  if (!aksi) return;
  const x = barang.find(b => b.BarangID === e.target.closest('tr').dataset.id);
  if (aksi === 'ubah') {
    barangID = x.BarangID;
    ['Tanggal', 'Nomor', 'Pembeli', 'NPWP', 'Uraian', 'NoFaktur'].forEach(k => fB()[k].value = x[k]);
    fB().Nilai.value = rp(x.Nilai);
    $('#judulBarang').textContent = 'Ubah penjualan barang'; hitungB(); fB().scrollIntoView();
  } else if (confirm('Hapus penjualan ke ' + x.Pembeli + ' senilai Rp ' + rp(x.Nilai) + '?')) {
    try { await api('barang.hapus', { id: x.BarangID }); pesan('Dihapus'); if (barangID === x.BarangID) baruB(); await muatB(); } catch (_) {}
  }
};
document.querySelector('nav [data-h=barang]').addEventListener('click', () => { if (!barangID) baruB(); muatB(); });
$('#keluar').addEventListener('click', () => { barang = []; $('#tBarang').innerHTML = ''; baruB(); });
$('#pBulan').onchange = tampilPPN;
$('#tPpn').onclick = async e => {
  if (!e.target.hasAttribute('data-rekon')) return;
  const tr = e.target.closest('tr'), nilai = k => { const v = tr.querySelector(`[data-c=${k}]`).value.trim(); return v ? angka(v) : ''; };
  e.target.disabled = true;
  try { await api('ppn.simpan', { Bulan: $('#pBulan').value, Kode: tr.dataset.kode, DPP: nilai('DPP'), PPN: nilai('PPN') }); pesan('Angka Coretax disimpan'); await muatRekonPPN(); }
  catch (_) { e.target.disabled = false; }
};
document.querySelectorAll('[data-ppn]').forEach(tombol => tombol.onclick = async () => {
  const nama = 'Laporan PPN ' + PP.ppn.judul();
  tombol.disabled = true;
  try {
    const r = await api('laporan.unduh', { Format: tombol.dataset.ppn, Judul: nama.toUpperCase(), Nama: nama, Rekap: ppnRekap, Rinci: ppnRinci });
    const biner = atob(r.isi), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([Uint8Array.from(biner, c => c.charCodeAt(0))], { type: 'application/octet-stream' }));
    a.download = r.nama; document.body.append(a); a.click(); a.remove();
    pesan('Diunduh: ' + r.nama);
  } finally { tombol.disabled = false; }
});
document.querySelector('nav [data-h=ppn]').addEventListener('click', muatRekonPPN);
document.querySelector('nav [data-h=harga]').addEventListener('click', muatHarga);

/* ---------- Faktur pajak & rekonsiliasi ---------- */
let faktur = [], fpUbah = {}, fpTidakDicentang = new Set();
const JENIS_FP = ['PENDAPATAN', 'PENDAPATAN FF', 'PENDAPATAN SEWA', 'PENDAPATAN LAINNYA'];
$('#fpBulan').value = new Date().toLocaleDateString('sv-SE').slice(0, 7);
const jenisFP = x => {
  const t = (customer.find(c => c.CustomerID === x.CustomerID) || {}).TemplateID || '';
  return x.KodePajak === '05' ? 'PENDAPATAN FF' : x.KodePajak === '04' && /^T(25|28|29|35|36|44|45)$/.test(t) ? 'PENDAPATAN SEWA' : 'PENDAPATAN';
};
const dataFP = id => Object.assign({ NoFaktur: '', Jenis: '' }, faktur.find(f => f.InvoiceID === id), fpUbah[id]);
const fpBulanIni = () => invoice.filter(x => invAktif(x) && x.Tanggal.slice(0, 7) === $('#fpBulan').value)
  .sort((a, b) => parseInt(a.NoInvoice, 10) - parseInt(b.NoInvoice, 10));
function tampilFP() {
  if (!saya || saya.Peran !== 'Supervisor') return;
  const semua = fpBulanIni(), saring = $('#fpSaring').value;
  const tersimpan = id => (faktur.find(f => f.InvoiceID === id) || {}).NoFaktur;
  const daftar = semua.filter(x => !saring || (saring === 'sudah') === !!tersimpan(x.InvoiceID));
  const belum = semua.filter(x => !tersimpan(x.InvoiceID)).length;
  $('#fpInfo').textContent = semua.length + ' invoice · ' + belum + ' belum ada faktur pajak' + (Object.keys(fpUbah).length ? ' · ' + Object.keys(fpUbah).length + ' perubahan belum disimpan' : '');
  const n2 = v => Number(v).toLocaleString('id-ID', { maximumFractionDigits: 0 });
  let t = [0, 0], ppnPungut = 0, ppnBebas = 0;
  const baris = daftar.map(x => {
    const f = dataFP(x.InvoiceID), k = x.KodePajak, nilai = Number(x.NilaiJasa);
    const lain = k === '05' ? nilai : nilai * 11 / 12, ppn = k === '05' ? nilai * 0.011 : nilai * 0.11;
    t = [t[0] + nilai, t[1] + lain];
    k === '08' ? ppnBebas += ppn : ppnPungut += ppn;
    const centang = !tersimpan(x.InvoiceID) && !fpTidakDicentang.has(x.InvoiceID);
    return `<tr data-id="${esc(x.InvoiceID)}"><td><input type="checkbox" class="fpPilih" ${centang ? 'checked' : ''}><td><input class="fpNo" value="${esc(f.NoFaktur)}" inputmode="numeric" maxlength="20" placeholder="belum ada" style="width:180px"><td>${tglTampil(x.Tanggal)}<td>${esc(x.NoInvoice)}` +
      `<td>${n2(nilai)}<td>${n2(lain)}<td><b>${esc(k)}</b><td>${n2(ppn)}<td><select class="fpJenis">${JENIS_FP.map(j => `<option ${j === (f.Jenis || jenisFP(x)) ? 'selected' : ''}>${j}</option>`).join('')}</select><td>${esc(x.Nama)}</tr>`;
  }).join('');
  $('#tFp').innerHTML = '<tr><th><input type="checkbox" id="fpSemua" aria-label="Centang semua"><th>No. Faktur Pajak<th>Tgl Invoice<th>No. Invoice<th>DPP<th>DPP Nilai Lain<th>Kode Pajak<th>PPN<th>Jenis<th>Nama Customer</tr>' +
    (baris || '<tr><td colspan="10">Tidak ada invoice.</tr>') + (baris ? `<tr><td colspan="4"><b>TOTAL</b><td><b>${n2(t[0])}</b><td><b>${n2(t[1])}</b><td><td><b>${n2(ppnPungut)}</b><br><small>dipungut 04+05</small>${ppnBebas ? '<br><small>08 dibebaskan: ' + n2(ppnBebas) + '</small>' : ''}<td colspan="2"></tr>` : '');
}
async function muatFP() { try { faktur = await api('fp.list'); tampilFP(); } catch (_) {} }
$('#fpBulan').onchange = () => { fpTidakDicentang.clear(); tampilFP(); };
$('#fpSaring').onchange = tampilFP;
$('#tFp').onchange = e => {
  const semua = e.target.id === 'fpSemua';
  if (semua) { $('#tFp').querySelectorAll('.fpPilih').forEach(c => { c.checked = e.target.checked; tandaiFP(c); }); return; }
  if (e.target.classList.contains('fpPilih')) return tandaiFP(e.target);
  const tr = e.target.closest('tr[data-id]');
  if (tr) fpUbah[tr.dataset.id] = { InvoiceID: tr.dataset.id, NoFaktur: tr.querySelector('.fpNo').value.trim(), Jenis: tr.querySelector('.fpJenis').value };
  if (tr && !sedangTempel) simpanFPOtomatis();
};
// Nomor faktur langsung tersimpan, sehingga Laporan PPN ikut terisi tanpa menekan tombol Simpan
let sedangTempel = false, antreFP = Promise.resolve();
function simpanFPOtomatis() {
  antreFP = antreFP.then(async () => {
    const daftar = Object.values(fpUbah).filter(x => /^(\d{16,17})?$/.test(x.NoFaktur.replace(/[\s.\-]/g, '')));
    if (!daftar.length) return;
    try { await api('fp.simpan', { daftar }, true); } catch (e) { return pesan('Nomor faktur belum tersimpan: ' + e.message); }
    daftar.forEach(x => {
      const baru = Object.assign({}, x, { NoFaktur: x.NoFaktur.replace(/\D/g, '') });
      faktur = faktur.filter(f => f.InvoiceID !== x.InvoiceID).concat(baru);
      if (fpUbah[x.InvoiceID] === x) delete fpUbah[x.InvoiceID];
      // Centang "belum dibuatkan faktur" dilepas, tabel tidak digambar ulang agar posisi ketik tidak hilang
      const tr = [...$('#tFp').querySelectorAll('tr[data-id]')].find(r => r.dataset.id === x.InvoiceID);
      if (tr && baru.NoFaktur) tr.querySelector('.fpPilih').checked = false;
    });
    tampilPPN();
    pesan(daftar.length + ' nomor faktur tersimpan');
  });
}
// Blok dari Excel diisikan ke bawah mulai dari kotak yang dipilih, satu baris Excel untuk satu invoice
$('#tFp').addEventListener('paste', e => {
  if (!e.target.classList.contains('fpNo')) return;
  const teks = e.clipboardData.getData('text').replace(/[\r\n]+$/, '');
  if (!/[\t\n]/.test(teks)) return;
  e.preventDefault();
  const kotak = [...$('#tFp').querySelectorAll('.fpNo')], mulai = kotak.indexOf(e.target);
  const baris = teks.split(/\r?\n/);
  let masuk = 0, lewat = 0, awal = '', akhir = '';
  sedangTempel = true;
  baris.forEach((b, i) => {
    const el = kotak[mulai + i];
    const no = b.split('\t').map(x => x.replace(/[\s.\-']/g, '')).find(x => /^\d{16,17}$/.test(x));
    if (!el || !no) { if (b.trim()) lewat++; return; }
    el.value = no; masuk++;
    akhir = el.closest('tr').cells[3].textContent; awal = awal || akhir;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  sedangTempel = false;
  const ringkas = masuk + ' nomor faktur ditempel' + (lewat ? ', ' + lewat + ' baris tidak terpakai' : '');
  // Urutan tempelan diperiksa dulu sebelum disimpan
  setTimeout(() => {
    if (masuk && confirm(ringkas + ', dari invoice ' + awal + ' sampai ' + akhir + '.\nUrutannya sudah cocok? Klik OK untuk menyimpan.')) simpanFPOtomatis();
    else pesan(ringkas + '. Belum disimpan.');
  }, 100);
});
function tandaiFP(c) { const id = c.closest('tr').dataset.id; c.checked ? fpTidakDicentang.delete(id) : fpTidakDicentang.add(id); }
$('#fpCocok').onclick = () => {
  const peta = new Map(invoice.filter(x => invAktif(x)).map(x => [x.NoInvoice.toUpperCase(), x]));
  let cocok = 0; const gagal = [];
  $('#fpTempel').value.split(/\r?\n/).filter(b => b.trim()).forEach(b => {
    const no = /\d{3,}\/PT-TM\/[A-Z]+\/[IVX]+\/\d{4}/i.exec(b), fp = /(?<!\d)\d{16,17}(?!\d)/.exec(b);
    const x = no && peta.get(no[0].toUpperCase());
    if (!x || !fp) return gagal.push(b.trim().slice(0, 60));
    fpUbah[x.InvoiceID] = { InvoiceID: x.InvoiceID, NoFaktur: fp[0], Jenis: dataFP(x.InvoiceID).Jenis };
    cocok++;
  });
  tampilFP();
  alert(cocok + ' nomor faktur cocok. Klik "Simpan nomor faktur" untuk menyimpannya.' + (gagal.length ? '\n\nTidak cocok (' + gagal.length + '):\n' + gagal.slice(0, 10).join('\n') : ''));
};
function unduhIsi(r) {
  const biner = atob(r.isi), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([Uint8Array.from(biner, c => c.charCodeAt(0))], { type: 'application/octet-stream' }));
  a.download = r.nama; document.body.append(a); a.click(); a.remove();
  pesan('Diunduh: ' + r.nama);
}
async function tombolFP(tombol, kerja) { tombol.disabled = true; try { await kerja(); } catch (_) {} finally { tombol.disabled = false; } }
$('#fpSimpan').onclick = e => tombolFP(e.target, async () => {
  const daftar = Object.values(fpUbah);
  if (!daftar.length) return pesan('Belum ada perubahan');
  const n = await api('fp.simpan', { daftar });
  fpUbah = {}; await muatFP(); pesan(n + ' nomor faktur disimpan');
});
$('#fpCoretax').onclick = e => tombolFP(e.target, async () => {
  const ids = [...$('#tFp').querySelectorAll('.fpPilih:checked')].map(c => c.closest('tr').dataset.id);
  if (!ids.length) return pesan('Centang dulu invoice yang mau dibuatkan faktur');
  unduhIsi(await api('fp.coretax', { ids }));
});
$('#fpRekon').onclick = e => tombolFP(e.target, async () => {
  if (Object.keys(fpUbah).length) return pesan('Simpan nomor faktur dulu');
  unduhIsi(await api('fp.rekon', { Bulan: $('#fpBulan').value }));
});
document.querySelector('nav [data-h=fp]').addEventListener('click', muatFP);

/* ---------- Invoice manual / adjustment ---------- */
const YIMM = 'PT YAMAHA INDONESIA MOTOR MFG - JAKARTA\nJl. DR KRT Radjiman Widyodiningrat\nRT/RW 009/06 Rawa Ternate\nCakung - Jakarta Timur 13920\nU.P. Ibu Dini (Logistic)';
const MANUAL = {
  wj: { nama: 'Lembur WJ', kepada: YIMM, ket: 'Biaya LEMBUR WJ dari YIMM - KARAWANG (DC2)' },
  kuraire: { nama: 'Lembur Kuraire', kepada: YIMM, ket: 'Biaya LEMBUR KURAIRE dari YIMM - PD UNGU (SLP)' },
  tol: { nama: 'Penggantian Tol', kepada: YIMM, ket: 'Biaya penggantian tol Pemalang dan Kandeman' }
};
const KOL_M = {
  lembur: ['Tanggal (hh/bb/tttt)', 'No. SJ', 'No. Polisi', 'Nama Sopir', 'Unit', 'Mulai', 'Akhir', 'Keterangan'],
  tol: ['Tanggal (hh/bb/tttt)', 'Tujuan', 'No. SJ', 'No. Truck', 'Nama Tol', 'Tarif']
};
const ROMAWI = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
let manual = [], manualID = '', kunciManual = [];
const fM = () => $('#fManual');
const kolM = () => KOL_M[fM().Jenis.value === 'tol' ? 'tol' : 'lembur'];
const barisM = () => [...$('#mGrid').querySelectorAll('tr')].slice(1).map(tr => [...tr.querySelectorAll('input')].map(i => i.value.trim())).filter(r => r.some(Boolean));
function gambarM(rows) {
  const kol = kolM();
  if (!rows.length) rows = [[]];
  $('#mGrid').innerHTML = '<tr>' + kol.map(k => '<th>' + k).join('') + '<th></tr>' + rows.map(r => '<tr>' + kol.map((k, n) => `<td><input value="${esc(r[n] || '')}" aria-label="${k}">`).join('') + '<td><button type="button" data-buang>✕</button></tr>').join('');
  hitungM();
}
const menitM = s => { const m = /^(\d{1,2})[:.](\d{2})/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
const lamaM = (a, b) => menitM(a) === null || menitM(b) === null ? 0 : ((menitM(b) - menitM(a)) % 1440 + 1440) % 1440;
function hitungM() {
  const d = barisM();
  if (fM().Jenis.value === 'tol') { $('#mHitung').textContent = d.length + ' baris · Total Rp ' + rp(total(d, r => angka(r[5]))); return; }
  const menit = total(d, r => lamaM(r[5], r[6]));
  $('#mHitung').textContent = d.length + ' baris · ' + total(d, r => angka(r[4])) + ' unit · ' + Math.floor(menit / 60) + ':' + String(menit % 60).padStart(2, '0') + ' jam · Total Rp ' + rp(Math.round(menit * angka(fM().Tarif.value) / 60));
}
function jenisM(isiUlang) {
  const f = fM(), j = MANUAL[f.Jenis.value], tol = f.Jenis.value === 'tol';
  $('#mKotakPeriode').hidden = $('#mKotakTarif').hidden = tol;
  if (isiUlang) { f.Kepada.value = j.kepada; f.Keterangan.value = j.ket; $('#mGrid').dataset.awal = '1'; gambarM([]); }
}
function baruM() {
  const f = fM(), jenis = f.Jenis.value;
  f.reset(); manualID = ''; f.Jenis.value = jenis; f.Jenis.disabled = f.Urut.disabled = false;
  f.Tanggal.value = tanggalPeriode(geser.manual);
  f.Periode.value = judulBulan(bulanDari(geser.manual));
  $('#judulManual').textContent = 'Buat invoice manual (tidak masuk pajak dan piutang)'; $('#mTempel').value = '';
  jenisM(true); nomorInfoM();
}
function tampilM() {
  const bln = $('#mBulan').value, P = PP.manual;
  if (P && P.mode === 'bulan' && bln) P.set(bln);
  const d = manual.filter(x => P ? P.cocok(x.Tanggal) : !bln || x.Tanggal.startsWith(bln)).sort((a, b) => b.Nomor.slice(-4).localeCompare(a.Nomor.slice(-4)) || parseInt(b.Nomor, 10) - parseInt(a.Nomor, 10));
  $('#mTotal').textContent = d.length + ' tagihan · Total Rp ' + rp(total(d, x => x.Total));
  const sup = saya.Peran === 'Supervisor';
  $('#alatM').hidden = !sup;
  $('#tManual').innerHTML = '<tr><th>' + (sup ? '<input type="checkbox" id="halM" title="Centang halaman ini">' : '') + '<th>Nomor<th>Tanggal<th>Jenis<th>Total<th></tr>' + (d.map(x =>
    `<tr data-id="${esc(x.ManualID)}"><td>${sup ? '<input type="checkbox" class="mPilih">' : ''}<td>${esc(x.Nomor)}<td>${tglTampil(x.Tanggal)}<td>${esc((MANUAL[x.Jenis] || {}).nama)}<td>Rp ${rp(x.Total)}<td><button type="button" class="utama" data-m="pdf">PDF</button> <button type="button" data-m="ubah">Ubah</button>${sup ? ' <button type="button" data-m="hapus">Hapus</button>' : ''}</tr>`).join('') || '<tr><td colspan="6">Belum ada.</tr>');
}
async function muatM() {
  try { manual = await api('manual.list'); } catch (_) { return; }
  tampilM();
  if (!manualID && !barisM().length) baruM();
}
// Tempelan dibaca dari bentuk isinya, jadi urutan atau jumlah kolom Excel tidak harus sama persis
const SJ_M = /^[A-Z]{3}\d{4,6}$/i, POL_M = /^[A-Z]{1,2}\s?\d{1,4}\s?[A-Z]{0,3}$/i, JAM_M = /^\d{1,2}[:.]\d{2}([:.]\d{2})?$/;
function tglM(s) {
  let m = /^(\d{1,2})[-\s]([A-Za-z]{3})[A-Za-z]*[-\s](\d{2,4})$/.exec(s), h, b, t;
  if (m) { h = +m[1]; b = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[2].toLowerCase()) + 1 || ['jan','feb','mar','apr','mei','jun','jul','agu','sep','okt','nov','des'].indexOf(m[2].toLowerCase()) + 1; t = +m[3]; }
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s))) { h = +m[1]; b = +m[2]; t = +m[3]; }
  else return '';
  return b ? String(h).padStart(2, '0') + '/' + String(b).padStart(2, '0') + '/' + (t < 100 ? 2000 + t : t) : '';
}
function bacaM(teks) {
  const tol = fM().Jenis.value === 'tol', hasil = [];
  let lalu = ['', '', ''];
  teks.split(/\r?\n/).forEach(baris => {
    const c = baris.split('\t').map(x => x.trim()).filter(x => x && !/^x$/i.test(x));
    const tgl = c.map(tglM).find(Boolean), sj = c.find(x => SJ_M.test(x)), pol = c.find(x => POL_M.test(x) && !SJ_M.test(x));
    if (!tgl) return;
    if (tol) {
      const uang = c.filter(x => /^(Rp)?\s*\d{1,3}([.,]\d{3})+$|^(Rp)?\s*\d{4,}$/i.test(x)).pop();
      if (!uang) return;
      const tujuan = c.find(x => /^[A-Z ]+\/[A-Z ]+$/i.test(x));
      const gerbang = c.filter(x => /^[A-Za-z .]{3,}$/.test(x) && !/^rp$|tunas muda/i.test(x)).pop();
      if (sj) lalu = [tujuan || lalu[0], sj.toUpperCase(), pol || ''];
      hasil.push([tgl, sj ? lalu[0] : '', sj ? lalu[1] : '', sj ? lalu[2] : '', gerbang || '', rp(angka(uang))]);
    } else {
      const jam = c.filter(x => JAM_M.test(x));
      if (!jam.length || !pol) return;
      const sesudah = c.slice(c.indexOf(pol) + 1);
      const sopir = sesudah.find(x => /^[A-Za-z .']{2,}$/.test(x)) || '';
      const unit = sesudah.find(x => /^\d{1,3}$/.test(x)) || '';
      const ket = sesudah.find(x => x !== sopir && /[A-Za-z]{2}.*-.*[A-Za-z]{2}/.test(x) && !tglM(x)) || '';
      const pendek = v => v.replace('.', ':').split(':').slice(0, 2).join(':');
      // Kalau jam mulai tertulis dua kali, jam akhir diambil dari jam berikutnya yang lebih besar
      const w = jam.map(pendek), mulai = w[0];
      const akhir = w[1] && menitM(w[1]) !== menitM(mulai) ? w[1] : w.find(v => menitM(v) > menitM(mulai)) || '';
      hasil.push([tgl, (sj || '').toUpperCase(), pol.toUpperCase(), sopir, unit, mulai, akhir, ket]);
    }
  });
  return hasil;
}
const tglM_ = () => fM().Tanggal.value || new Date().toLocaleDateString('sv-SE');
async function nomorInfoM() {
  try {
    const tgl = tglM_(), r = await api('manual.nomor', { Tanggal: tgl });
    kunciManual = r.booking;
    $('#mCatatan').innerHTML = `Tahun ${tgl.slice(0, 4)}: nomor terakhir terpakai <b>${r.terakhir ? tiga(r.terakhir.urut) + ' (' + esc(r.terakhir.pic) + ')' : 'belum ada'}</b>. Nomor yang bisa diambil: <b>${tiga(r.berikut)}</b>.`;
    isiDari($('#fMNomor').Dari, r.berikut);
    $('#mKunci').innerHTML = kunciManual.length ? '<tr><th>Nomor terkunci<th>Diambil oleh<th></tr>' + kunciManual.map(b =>
      `<tr><td><b>${tiga(b.urut)}</b><td>${esc(b.pic)}<td>` + (b.milik ? `<button type="button" data-pakai="${esc(b.id)}">Pakai</button> ` : '') +
      (b.milik || saya.Peran === 'Supervisor' ? `<button type="button" data-lepas="${esc(b.id)}">Lepas</button>` : '') + '</tr>').join('') : '';
  } catch (_) {}
}
onKirim('#fMNomor', async (d, f) => {
  try {
    const [n, catatan] = await ambilOtomatis('manual.ambil', { Tanggal: tglM_(), Dari: d.Dari, Jumlah: d.Jumlah }, f.Dari);
    $('#mHasil').style.color = '#15803d';
    $('#mHasil').textContent = catatan + 'Nomor ' + n.join(', ') + ' sudah terkunci atas nama Anda.';
    f.reset();
  } catch (e) {
    $('#mHasil').style.color = '#c0262d';
    $('#mHasil').textContent = e.message;
  }
  nomorInfoM();
});
$('#mKunci').onclick = async e => {
  const { pakai, lepas } = e.target.dataset;
  if (pakai) {
    if (manualID) baruM();
    fM().Urut.value = kunciManual.find(x => x.id === pakai).urut; fM().scrollIntoView();
  }
  if (lepas && confirm('Lepas nomor ini agar bisa dipakai orang lain?')) {
    try { await api('nomor.lepas', { id: lepas }); } catch (_) {}
    await nomorInfoM();
  }
};
setInterval(() => { if (token && !$('#manual').hidden && !document.hidden) nomorInfoM(); }, 30000);
$('#keluar').addEventListener('click', () => { kunciManual = []; $('#mKunci').innerHTML = $('#mHasil').textContent = ''; $('#fMNomor').reset(); });
$('#mMasukkan').onclick = () => {
  const d = bacaM($('#mTempel').value);
  if (!d.length) return pesan('Tidak ada baris yang terbaca');
  gambarM(barisM().concat(d)); $('#mTempel').value = '';
  const kosong = fM().Jenis.value === 'tol' ? 0 : d.filter(r => !r[6]).length;
  pesan(d.length + ' baris masuk. ' + (kosong ? kosong + ' baris belum ada jam Akhir, isi dulu.' : 'Periksa isinya.'));
};
$('#fManual').Jenis.onchange = () => { jenisM(true); };
$('#fManual').Tanggal.onchange = () => nomorInfoM();
$('#fManual').oninput = e => { if (e.target.closest('#mGrid') || e.target.name === 'Tarif') hitungM(); };
$('#mTambah').onclick = () => ($('#mGrid').dataset.akhir = '1', gambarM(barisM().concat([[]]).map(r => r.length ? r : new Array(kolM().length).fill(''))));
$('#mGrid').onclick = e => { if (e.target.hasAttribute('data-buang')) { e.target.closest('tr').remove(); gambarM(barisM()); } };
$('#mBaru').onclick = baruM;
$('#mBulan').onchange = tampilM;
onKirim('#fManual', async (d, f) => {
  d.Jenis = f.Jenis.value; d.ManualID = manualID; d.Rinci = barisM();
  const lihat = await api('manual.pratinjau', d);
  if (!await setujuiPratinjau(lihat.html, manualID)) return;
  const r = await api('manual.simpan', d);
  pesan('Tersimpan ' + r.Nomor + ', total Rp ' + rp(r.Total));
  f.Urut.value = '';
  manualID = ''; $('#mGrid').innerHTML = ''; await muatM(); nomorInfoM();
});
async function hapusM(ids, tanya) {
  if (!ids.length) return pesan('Centang kwitansi dulu');
  if (!confirm(tanya)) return;
  $('#mHapusPilih').disabled = true;
  try {
    await api('manual.hapus', { ids });
    if (ids.includes(manualID)) { manualID = ''; $('#mGrid').innerHTML = ''; }
    await muatM(); nomorInfoM();
    pesan(ids.length + ' kwitansi dihapus');
  } catch (_) {} finally { $('#mHapusPilih').disabled = false; }
}
$('#mPilihSemua').onclick = () => {
  const c = [...document.querySelectorAll('#tManual .mPilih')], nyala = c.some(x => !x.checked);
  c.forEach(x => x.checked = nyala);
};
$('#mHapusPilih').onclick = () => {
  const ids = [...document.querySelectorAll('#tManual .mPilih:checked')].map(c => c.closest('tr').dataset.id);
  hapusM(ids, 'Hapus ' + ids.length + ' kwitansi?');
};
$('#tManual').onclick = async e => {
  if (e.target.id === 'halM') return document.querySelectorAll('#tManual tr:not([hidden]) .mPilih').forEach(c => c.checked = e.target.checked);
  const tr = e.target.closest('tr[data-id]'), a = e.target.dataset.m;
  if (!tr || !a) return;
  const x = manual.find(m => m.ManualID === tr.dataset.id);
  try {
    if (a === 'pdf') unduhIsi(await api('manual.pdf', { id: x.ManualID }));
    if (a === 'hapus') await hapusM([x.ManualID], 'Hapus ' + x.Nomor + '?');
    if (a === 'ubah') {
      const f = fM(); manualID = x.ManualID; f.Jenis.value = x.Jenis; f.Jenis.disabled = true; jenisM(false);
      ['Tanggal', 'Periode', 'Kepada', 'Keterangan'].forEach(k => f[k].value = x[k]);
      f.Urut.value = parseInt(x.Nomor, 10); f.Urut.disabled = true;
      if (x.Jenis !== 'tol') f.Tarif.value = rp(x.Tarif);
      $('#mGrid').dataset.awal = '1'; gambarM(x.Rinci); $('#judulManual').textContent = 'Ubah ' + x.Nomor; f.scrollIntoView();
    }
  } catch (_) {}
};
$('#mBulan').value = new Date().toLocaleDateString('sv-SE').slice(0, 7);
document.querySelector('nav [data-h=manual]').addEventListener('click', muatM);
document.querySelector('nav [data-h=manual]').addEventListener('click', nomorInfoM);

/* ---------- Buat untuk bulan lalu / berjalan / berikutnya ---------- */
const geser = { inv: 0, manual: 0 };
function bulanDari(g) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + g); return d.toLocaleDateString('sv-SE').slice(0, 7); }
const judulBulan = b => BULAN_NAMA[b.slice(5) - 1] + ' ' + b.slice(0, 4);
// Bulan berjalan: hari ini. Bulan lalu: tanggal terakhirnya. Bulan berikutnya: tanggal 1. Tanggalnya tetap bisa diganti.
function tanggalPeriode(g) {
  if (!g) return new Date().toLocaleDateString('sv-SE');
  if (g > 0) return bulanDari(g) + '-01';
  const [t, b] = bulanDari(g).split('-').map(Number);
  return bulanDari(g) + '-' + new Date(t, b, 0).getDate();
}
function gambarPeriode() {
  [['#periodeInv', geser.inv], ['#periodeM', geser.manual]].forEach(([id, pilih]) => {
    $(id).innerHTML = [[-1, 'bulan lalu'], [0, 'bulan berjalan'], [1, 'bulan berikutnya']]
      .map(([g, k]) => `<button type="button" data-g="${g}"${g === pilih ? ' class="utama"' : ''}>${judulBulan(bulanDari(g))} (${k})</button>`).join('');
  });
}
$('#periodeInv').onclick = e => {
  const g = e.target.dataset.g;
  if (g === undefined) return;
  if (ubahId) return pesan('Selesaikan atau batalkan dulu invoice yang sedang diubah');
  geser.inv = Number(g); gambarPeriode();
  $('#fNomor').Dari.value = ''; $('#hasilNomor').textContent = '';
  const f = $('#fInv');
  f.Tanggal.value = tanggalPeriode(geser.inv); f.Urut.value = '';
  f.Tanggal.dispatchEvent(new Event('change', { bubbles: true }));
  bulanPilih = geser.inv ? bulanDari(geser.inv) : ''; tampilDariAwal();
  pesan('Invoice dibuat untuk ' + judulBulan(bulanDari(geser.inv)));
};
$('#periodeM').onclick = e => {
  const g = e.target.dataset.g;
  if (g === undefined) return;
  geser.manual = Number(g); gambarPeriode();
  $('#fMNomor').Dari.value = ''; $('#mHasil').textContent = '';
  if (manualID) baruM();
  const f = fM();
  f.Tanggal.value = tanggalPeriode(geser.manual); f.Periode.value = judulBulan(bulanDari(geser.manual)); f.Urut.value = '';
  $('#mBulan').value = bulanDari(geser.manual); tampilM(); nomorInfoM();
};
document.querySelectorAll('nav [data-h=inv], nav [data-h=manual]').forEach(el => el.addEventListener('click', gambarPeriode));
$('#keluar').addEventListener('click', () => { geser.inv = geser.manual = 0; });
gambarPeriode();

/* ---------- Harga dan keterangan saling mengisi, mengikuti Daftar Harga customer ---------- */
const rapiKat = s => String(s || '').toUpperCase().replace(/\s*([<>])\s*/g, '$1').replace(/\s+/g, ' ').trim();
const adaKata = (teks, kata) => new RegExp('(^|[^A-Z0-9])' + kata.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^A-Z0-9])').test(teks);
const daftarKat = () => hargaCust().filter(h => !lembur(h) && h.Catatan && h.Catatan !== '-');
// Bila satu customer punya beberapa rute, dipersempit dengan nama tujuan yang tertulis di baris
function pilihRute(d, teks) {
  const kena = d.filter(h => { const tujuan = rapiKat(h.Rute).split(/\s*-\s*/).pop(); return tujuan && adaKata(teks, tujuan); });
  return kena.length ? kena : d;
}
function hargaKat(teks) {
  const t = rapiKat(teks), semua = daftarKat();
  const kat = semua.map(h => rapiKat(h.Catatan)).sort((a, b) => b.length - a.length).find(k => adaKata(t, k));
  if (!kat) return 0;
  const nilai = new Set(pilihRute(semua.filter(h => rapiKat(h.Catatan) === kat), t).map(h => Number(h.Harga)));
  return nilai.size === 1 ? [...nilai][0] : 0;
}
function katHarga(harga, teks) {
  const d = pilihRute(daftarKat().filter(h => Number(h.Harga) === harga), rapiKat(teks));
  return [...new Map(d.map(h => [rapiKat(h.Catatan), h.Catatan])).values()];
}
// asal: 'kat' = keterangan baru diketik, 'harga' = harga baru diketik, kosong = hanya isi yang belum ada
function isiBaris(tr, asal) {
  if (!jenisGrid || !daftarKat().length || ['sewa', 'truk', 'kirim', 'rate', 'T25'].includes(jenisGrid)) return false;
  const kol = KOL[jenisGrid], sel = n => tr.querySelector(`input[data-n="${n}"]`);
  const teksKol = kol.map((k, n) => k[1] === 5 || (jenisGrid === 'T27' && k[1] === 1) ? n : -1).filter(n => n >= 0);
  const teks = teksKol.map(n => sel(n) ? sel(n).value : '').join(' | ');
  let iHarga = kol.findIndex(k => k[3] === 'p');
  const iTotal = jenisGrid === 'T26' ? kol.findIndex(k => k[1] === 4) : -1;
  if (iTotal >= 0) iHarga = iTotal;
  const elHarga = sel(iHarga), elQty = sel(kol.findIndex(k => k[3] === 'q'));
  if (!elHarga) return false;
  const kali = iTotal >= 0 ? angka(elQty && elQty.value) || 1 : 1;
  const tulis = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  const nilai = angka(elHarga.value) / kali;
  if (asal !== 'harga' && (asal === 'kat' || !nilai)) {
    const h = hargaKat(teks);
    if (h && h !== nilai) { tulis(elHarga, rp(h * kali)); return true; }
  }
  if (asal !== 'kat' && nilai) {
    // Kolom yang diisi keterangan: Ket., Kategori, atau Tipe
    const iKet = kol.findIndex(k => jenisGrid === 'T27' ? k[1] === 1 : /^satuan/.test(jenisGrid) ? k[1] === 5 : /^kategori/.test(jenisGrid) && k[2] === 2);
    const el = sel(iKet);
    if (!el) return false;
    const nama = katHarga(nilai, teks), lama = rapiKat(el.value);
    // Tulisan lain yang bukan keterangan harga tidak ditimpa
    if (lama && (!daftarKat().some(h => rapiKat(h.Catatan) === lama) || nama.some(n => rapiKat(n) === lama))) return false;
    if (nama.length === 1) { tulis(el, nama[0]); return true; }
    if (nama.length > 1 && asal === 'harga') pesan('Harga ' + rp(nilai) + ' dipakai ' + nama.join(' dan ') + '. Tulis keterangannya sendiri.');
  }
  return false;
}
function lengkapiGrid() {
  const n = [...$('#grid').rows].slice(1).filter(tr => isiBaris(tr)).length;
  if (n) { hitung(); pesan(n + ' baris dilengkapi dari daftar harga. Periksa lagi.'); }
}
$('#grid').addEventListener('change', e => {
  const n = e.target.dataset.n;
  if (n === undefined || !jenisGrid) return;
  const k = KOL[jenisGrid][n];
  const asal = k[1] === 5 || (jenisGrid === 'T27' && k[1] === 1) || (jenisGrid === 'T26' && k[3] === 'q') ? 'kat' : k[3] === 'p' || (jenisGrid === 'T26' && k[1] === 4) ? 'harga' : '';
  if (asal && isiBaris(e.target.closest('tr'), asal)) hitung();
});

/* ---------- Nomor berikutnya ---------- */
// Kotak "Mulai nomor" selalu berisi nomor kosong berikutnya, kecuali sedang diketik sendiri
function isiDari(el, berikut) {
  if (document.activeElement !== el && (!el.value || el.value === el.dataset.auto || Number(el.value) < berikut)) el.value = berikut;
  el.dataset.auto = String(berikut); el.placeholder = tiga(berikut); el.autocomplete = 'off';
}
// Nomor yang diminta sudah terpakai: langsung diambilkan nomor kosong berikutnya
async function ambilOtomatis(aksi, data, el) {
  const diminta = data.Dari;
  if (diminta === el.dataset.auto) data.Dari = '';
  try {
    const n = await api(aksi, data);
    el.value = '';
    return [n, ''];
  } catch (e) {
    if (!data.Dari || !/sudah dipakai/i.test(e.message)) throw e;
    const n = await api(aksi, { ...data, Dari: '' });
    el.value = '';
    return [n, 'Nomor ' + tiga(diminta) + ' sudah dipakai, jadi diambilkan yang berikutnya. '];
  }
}

/* ---------- Muat ulang tanpa keluar ---------- */
$('#muatUlang').onclick = async e => {
  const tombol = e.currentTarget, halaman = [...document.querySelectorAll('main section')].find(s => !s.hidden);
  const tambahan = { inv: [muatNomor, muatDraf], manual: [muatM, nomorInfoM], user: [muatUser], revisi: [muatRevisi], wa: [muatWA], ppn: [muatRekonPPN], fp: [muatFP] };
  const asli = tombol.dataset.asli || (tombol.dataset.asli = tombol.innerHTML);
  tombol.disabled = true; tombol.innerHTML = '<span class="putar"></span>Memuat ulang...'; // berjalan di belakang, layar tetap bisa dipakai
  try {
    await Promise.all([muatAwal(), ...((halaman && tambahan[halaman.id]) || []).map(f => f())]);
    pesan('Data sudah diperbarui');
    tombol.innerHTML = '✔ Selesai';
    setTimeout(() => { if (!tombol.disabled) tombol.innerHTML = asli; }, 2000);
  } catch (_) { tombol.innerHTML = asli; } finally { tombol.disabled = false; }
};
$('#keluar').addEventListener('click', () => { $('#fNomor').Dari.value = $('#fMNomor').Dari.value = ''; });

/* ---------- Combo Keterangan dan Kota dari Daftar Harga customer ---------- */
['dlKat', 'dlKota', 'dlArea'].forEach(id => { const el = document.createElement('datalist'); el.id = id; document.body.append(el); });
$('#dlArea').innerHTML = opsi(['W/H SEMARANG', 'W/H BALI', 'DDS JAKARTA', 'DDS JABAR', 'DDS SEMARANG']);

/* ---------- T52: keterangan dipilih dari periode 0, 1, atau 2 ---------- */
const ket52 = (periode, bulan) => `BIAYA ANGKUT YIMM - WH - DEALER PERIODE ${periode} BULAN ${bulan}`;
const blnInvoice52 = () => Number(($('#fInv').Tanggal.value || new Date().toLocaleDateString('sv-SE')).slice(5, 7));
// Urutan: bulan di keterangan (ubah/draf), pilihan sendiri, lalu bulan tanggal invoice
function bulan52() {
  const ada = /^BIAYA ANGKUT YIMM - WH - DEALER PERIODE [012] BULAN ([A-Z]+)/i.exec($('#fInv').Keterangan.value);
  const no = ada ? NAMA_BLN.findIndex(n => n.toUpperCase() === ada[1].toUpperCase()) + 1 : 0;
  return no || Number($('#bulan52').dataset.dipilih) || blnInvoice52();
}
const teksBulan52 = () => NAMA_BLN[bulan52() - 1].toUpperCase();
const sj52 = () => {
  const th = Number(($('#fInv').Tanggal.value || new Date().toLocaleDateString('sv-SE')).slice(0, 4));
  return 'SJ ' + teksBulan52() + ' ' + (bulan52() > blnInvoice52() ? th - 1 : th);
};
function isiPeriode52() {
  const f = $('#fInv'), t52 = templat() === 'T52', sel = $('#periode52'), bln = $('#bulan52');
  $('#kotakPeriode52').style.display = $('#kotakBulan52').style.display = t52 ? '' : 'none';
  f.Keterangan.closest('label').style.display = t52 ? 'none' : '';
  const ada = /^BIAYA ANGKUT YIMM - WH - DEALER PERIODE ([012]) /.exec(f.Keterangan.value);
  if (!t52) { if (ada && f.CustomerID.value) f.Keterangan.value = ''; return; }
  if (!bln.options.length) bln.innerHTML = NAMA_BLN.map((n, i) => `<option value="${i + 1}">${n}</option>`).join('');
  bln.value = bulan52();
  const unit = total(barisAktif(), x => x[3]);
  sel.innerHTML = '<option value="">— pilih keterangan —</option>' + [0, 1, 2].map(i => `<option value="${i}">${ket52(i, teksBulan52())} SEBANYAK ${unit} UNIT</option>`).join('');
  sel.value = ada ? ada[1] : '';
  const judul = [...$('#grid').querySelectorAll('th')].find(x => /^Area/i.test(x.textContent));
  if (judul) judul.innerHTML = 'Area<br><small>' + sj52() + '</small>';
}
$('#periode52').onchange = e => {
  $('#fInv').Keterangan.value = e.target.value === '' ? '' : ket52(e.target.value, teksBulan52());
  hitung();
};
$('#bulan52').onchange = e => {
  const f = $('#fInv'), periode = $('#periode52').value;
  e.target.dataset.dipilih = e.target.value;
  f.Keterangan.value = periode === '' ? '' : ket52(periode, NAMA_BLN[e.target.value - 1].toUpperCase());
  kotor = true;
  hitung();
};
$('#fInv').Tanggal.addEventListener('change', () => hitung());
$('#grid').addEventListener('focusin', () => {
  $('#dlKat').innerHTML = opsi(daftarKat().map(h => h.Catatan));
  $('#dlKota').innerHTML = opsi(hargaCust().filter(h => !lembur(h)).map(h => String(h.Rute || '').split(/\s*-\s*/).pop()));
});

/* ---------- Pilihan periode: tahun + bulan, rentang tanggal, atau semua ---------- */
function pilihPeriode(sebelum, { tanggal = true, semua = false, mode = 'bulan', ubah }) {
  const kini = new Date().toLocaleDateString('sv-SE').slice(0, 7), th = Number(kini.slice(0, 4));
  const el = document.createElement('span');
  el.className = 'pp';
  el.innerHTML = (tanggal || semua ? '<select class="ppMode" aria-label="Jenis periode"><option value="bulan">Per bulan</option>' + (tanggal ? '<option value="tanggal">Pilih tanggal</option>' : '') + (semua ? '<option value="semua">Semua</option>' : '') + '</select>' : '') +
    '<span class="ppB"><select class="ppBln" aria-label="Bulan">' + NAMA_BLN.map((n, i) => `<option value="${String(i + 1).padStart(2, '0')}">${n}</option>`).join('') + '</select>' +
    '<select class="ppTh" aria-label="Tahun">' + Array.from({ length: 7 }, (_, i) => th + 1 - i).map(t => `<option>${t}</option>`).join('') + '</select></span>' +
    '<span class="ppT">Dari <input type="date" class="ppDari" aria-label="Dari tanggal"> sampai <input type="date" class="ppSampai" aria-label="Sampai tanggal"></span>';
  sebelum.before(el);
  const q = k => el.querySelector(k);
  const p = {
    el, mode, bln: kini, dari: '', sampai: '',
    atur(m) { p.mode = m; if (q('.ppMode')) q('.ppMode').value = m; q('.ppB').hidden = m !== 'bulan'; q('.ppT').hidden = m !== 'tanggal'; },
    set(b) {
      p.bln = b;
      if (![...q('.ppTh').options].some(o => o.value === b.slice(0, 4))) q('.ppTh').add(new Option(b.slice(0, 4)));
      q('.ppTh').value = b.slice(0, 4); q('.ppBln').value = b.slice(5, 7);
    },
    cocok: t => p.mode === 'semua' ? true : p.mode === 'bulan' ? t.startsWith(p.bln) : (!p.dari || t >= p.dari) && (!p.sampai || t <= p.sampai),
    judul: () => p.mode === 'semua' ? 'Semua Periode' : p.mode === 'bulan' ? NAMA_BLN[p.bln.slice(5) - 1] + ' ' + p.bln.slice(0, 4)
      : (p.dari ? p.dari.split('-').reverse().join('-') : 'awal') + ' sd ' + (p.sampai ? p.sampai.split('-').reverse().join('-') : 'akhir')
  };
  el.onchange = e => {
    e.stopPropagation();
    if (e.target.classList.contains('ppMode')) {
      // Rentang tanggal mulai dari bulan yang sedang dipilih
      if (e.target.value === 'tanggal' && !p.dari) {
        q('.ppDari').value = p.dari = p.bln + '-01';
        q('.ppSampai').value = p.sampai = p.bln + '-' + new Date(p.bln.slice(0, 4), p.bln.slice(5), 0).getDate();
      }
      p.atur(e.target.value);
    }
    p.bln = q('.ppTh').value + '-' + q('.ppBln').value;
    p.dari = q('.ppDari').value; p.sampai = q('.ppSampai').value;
    ubah(p);
  };
  p.set(kini); p.atur(mode);
  return p;
}
async function unduhData(tombol, format, nama, rekap, rinci, judulRincian) {
  const label = tombol.innerHTML;
  tombol.disabled = true; tombol.innerHTML = '<span class="putar"></span>Memproses...';
  try {
    const r = await api('laporan.unduh', { Format: format, Judul: nama.toUpperCase(), Nama: nama, Rekap: rekap, Rinci: rinci, Judul2: judulRincian });
    const biner = atob(r.isi), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([Uint8Array.from(biner, c => c.charCodeAt(0))], { type: 'application/octet-stream' }));
    a.download = r.nama; document.body.append(a); a.click(); a.remove();
    pesan('Diunduh: ' + r.nama);
  } finally { tombol.disabled = false; tombol.innerHTML = label; }
}
function tombolUnduh(wadah, data) {
  ['xlsx', 'pdf'].forEach(format => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'utama unduhData'; b.dataset.format = format; b.textContent = format === 'xlsx' ? '⬇ Excel' : '⬇ PDF';
    b.onclick = () => { const d = data(); if (d.rinci.length < 2) return pesan('Tidak ada data di periode ini'); unduhData(b, format, d.nama, d.rekap, d.rinci, d.judul); };
    wadah.append(b);
  });
}
const tglID = t => t ? String(t).split('-').reverse().join('/') : '';
const dataInvoice = () => {
  const P = PP.inv, d = invoice.filter(x => x.Status !== 'Batal' && P.cocok(x.Tanggal)).sort(urutNomor);
  const jml = k => rp(total(d, x => x[k]));
  const rinci = [['No', 'No. Invoice', 'Tanggal', 'Customer', 'Kode pajak', 'Nilai jasa', 'PPN', 'PPh 23', 'Total tagihan', 'Jatuh tempo', 'Status', 'Admin']]
    .concat(d.map((x, i) => [i + 1, x.NoInvoice, tglID(x.Tanggal), x.Nama, x.KodePajak, rp(x.NilaiJasa), rp(x.PPN || 0), rp(x.PPh23), rp(x.TotalTagihan), tglID(x.JatuhTempo), x.Status, x.PIC || x.DibuatOleh]));
  if (d.length) rinci.push(['TOTAL', '', '', '', '', jml('NilaiJasa'), jml('PPN'), jml('PPh23'), jml('TotalTagihan'), '', '', '']);
  return { nama: 'Daftar Invoice ' + P.judul(), judul: 'B. RINCIAN INVOICE', rinci,
    rekap: [['Jumlah invoice', 'Nilai jasa', 'PPN', 'PPh 23', 'Total tagihan'], [d.length, jml('NilaiJasa'), jml('PPN'), jml('PPh23'), jml('TotalTagihan')]] };
};
const dataBupot = () => {
  const d = daftarBupot().sort(urutNomor), sudah = d.filter(x => x.NoBupot), belum = d.filter(x => !x.NoBupot);
  const npwp = x => (customer.find(c => c.CustomerID === x.CustomerID) || {}).NPWP || '';
  const rinci = [['No', 'No. Invoice', 'Tanggal invoice', 'Customer', 'NPWP', 'Nilai jasa', 'PPh 23', 'No. bukti potong', 'Tanggal bukti potong', 'Tanggal bayar']]
    .concat(d.map((x, i) => [i + 1, x.NoInvoice, tglID(x.Tanggal), x.Nama, npwp(x), rp(x.NilaiJasa), rp(x.PPh23), x.NoBupot || 'Belum diterima', tglID(x.TglBupot), terima.filter(t => t.InvoiceID === x.InvoiceID && (dasarBupot !== 'bayar' || PP.bupot.cocok(t.TglBayar))).map(t => tglID(t.TglBayar)).join(', ')]));
  if (d.length) rinci.push(['TOTAL', '', '', '', '', rp(total(d, x => x.NilaiJasa)), rp(total(d, x => x.PPh23)), '', '', '']);
  return { nama: 'Bukti Potong PPh 23 ' + (dasarBupot === 'bayar' ? 'Pembayaran ' : 'Invoice ') + PP.bupot.judul(), judul: 'B. RINCIAN BUKTI POTONG', rinci,
    rekap: [['Status', 'Jumlah invoice', 'PPh 23'], ['Sudah diterima', sudah.length, rp(total(sudah, x => x.PPh23))], ['Belum diterima', belum.length, rp(total(belum, x => x.PPh23))], ['TOTAL', d.length, rp(total(d, x => x.PPh23))]] };
};
const dataManual = () => {
  const P = PP.manual, d = manual.filter(x => P.cocok(x.Tanggal)).sort((a, b) => a.Tanggal.localeCompare(b.Tanggal) || parseInt(a.Nomor, 10) - parseInt(b.Nomor, 10));
  const jenis = x => (MANUAL[x.Jenis] || {}).nama || x.Jenis;
  const rinci = [['No', 'Nomor', 'Tanggal', 'Jenis', 'Total']].concat(d.map((x, i) => [i + 1, x.Nomor, tglID(x.Tanggal), jenis(x), rp(x.Total)]));
  if (d.length) rinci.push(['TOTAL', '', '', '', rp(total(d, x => x.Total))]);
  const grup = [...new Set(d.map(jenis))].map(j => { const a = d.filter(x => jenis(x) === j); return [j, a.length, rp(total(a, x => x.Total))]; });
  return { nama: 'Invoice Manual ' + P.judul(), judul: 'B. RINCIAN INVOICE MANUAL', rinci,
    rekap: [['Jenis', 'Jumlah', 'Total']].concat(grup, [['TOTAL', d.length, rp(total(d, x => x.Total))]]) };
};
{
  const bar = document.createElement('div'), jarak = document.createElement('span'), teks = document.createElement('b');
  bar.className = 'alat panel'; teks.id = 'bTotal'; teks.style.alignSelf = 'center'; bar.append(jarak); $('#fBarang').after(bar);
  PP.barang = pilihPeriode(jarak, { semua: true, ubah: tampilB });
  tombolUnduh(bar, dataBarang); bar.append(teks);
}
// Kotak bulan lama disembunyikan; nilainya tetap dipakai bagian lain
const gantiKotak = (id, opsiPeriode) => { const lama = $(id).closest('label'); lama.style.display = 'none'; return pilihPeriode(lama, opsiPeriode); };
PP.inv = gantiKotak('#bulanInv', { semua: true, ubah: p => { if (p.mode !== 'tanggal') bulanPilih = p.mode === 'semua' ? 'semua' : p.bln; saring = {}; tampilDariAwal(); } });
tombolUnduh(PP.inv.el.parentElement, dataInvoice);
PP.manual = gantiKotak('#mBulan', { semua: true, ubah: p => { if (p.mode === 'bulan') $('#mBulan').value = p.bln; $('#tManual').dataset.awal = '1'; tampilM(); } });
tombolUnduh(PP.manual.el.parentElement, dataManual);
PP.ppn = gantiKotak('#pBulan', { ubah: p => { if (p.mode === 'bulan') $('#pBulan').value = p.bln; tampilPPN(); } });
PP.fp = gantiKotak('#fpBulan', { tanggal: false, ubah: p => { $('#fpBulan').value = p.bln; fpTidakDicentang.clear(); tampilFP(); } });
{
  const bar = document.createElement('div'), jarak = document.createElement('span');
  bar.className = 'alat panel'; bar.append(jarak); $('#tabBupot').after(bar);
  PP.bupot = pilihPeriode(jarak, { semua: true, mode: 'semua', ubah: () => { $('#tBupot').dataset.awal = '1'; tampilBupot(); } });
  tombolUnduh(bar, dataBupot);
}
