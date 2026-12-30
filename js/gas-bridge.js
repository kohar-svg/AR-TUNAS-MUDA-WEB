/* Jembatan google.script.run -> fetch ke backend Apps Script.
   app.js tidak diubah: tetap memanggil google.script.run.withSuccessHandler(...).api(aksi, token, data). */
(function () {
  function kirim(req) {
    return fetch(window.CONFIG.GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // tanpa preflight CORS
      body: JSON.stringify(req)
    }).then(function (r) {
      if (!r.ok) throw new Error('Server tidak merespons (HTTP ' + r.status + ').');
      return r.text();
    }).then(function (t) {
      try { return JSON.parse(t); }
      catch (e) { throw new Error('Respons server bukan JSON. Periksa alamat /exec dan akses "Siapa saja".'); }
    });
  }
  function jalankan(ok, gagal) {
    return {
      withSuccessHandler: function (f) { return jalankan(f, gagal); },
      withFailureHandler: function (f) { return jalankan(ok, f); },
      api: function (aksi, token, data) {
        var alamat = window.CONFIG && window.CONFIG.GAS_URL;
        if (!alamat || alamat.indexOf('PASTE_URL') === 0) {
          if (gagal) gagal({ message: 'Alamat backend belum diisi di js/config.js.' });
          return;
        }
        kirim({ action: aksi, token: token || '', payload: data || {} })
          .then(function (r) { if (ok) ok(r); },
                function (e) { if (gagal) gagal({ message: e.message || 'Koneksi gagal.' }); });
      }
    };
  }
  window.google = { script: { run: jalankan(null, null) } };
})();
