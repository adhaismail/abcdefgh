# ANDAL – Automated Network for Data Acquisition and Logging

> Dashboard monitoring real-time berbasis web untuk sistem IoT ESP32 + Google Sheets.

---

## 📸 Fitur Utama

| Fitur | Detail |
|-------|--------|
| 🎛️ Gauge Cards | Progress bar modern per parameter (tanpa jarum), animasi halus |
| 📊 Statistik Harian | MIN / MAX / AVG otomatis per hari |
| 📈 Grafik Tren | Chart gabungan + terpisah (Chart.js) |
| 🔁 Auto Refresh | Fetch data tiap 8 detik |
| 🌙 Dark / Light Mode | Toggle dengan simpan preferensi |
| 📋 History Table | Tabel data hari ini + filter pencarian |
| ⚡ Error Handling | Banner notifikasi jika gagal fetch |
| 📱 Responsif | HP, Tablet, Laptop |

---

## 📁 Struktur File

```
andal-dashboard/
├── index.html   ← Struktur HTML dashboard
├── style.css    ← Tema, gauge, grafik, tabel, responsive
├── script.js    ← Logika fetch, filter, chart, gauge, stats
└── README.md    ← Dokumentasi ini
```

---

## 🔌 Sumber Data

Dashboard mengambil data dari Google Apps Script endpoint:

```
https://script.google.com/macros/s/.../exec?action=read
```

Format JSON yang diharapkan:
```json
[
  {
    "timestamp": "29-04-26 10:10:10",
    "date":      "29-04-26",
    "monthYear": "04-26",
    "temp":      27.5,
    "hum":       60,
    "volume":    3.2,
    "level":     75
  }
]
```

> **Penting:** Field `date` harus berformat `YY-MM-DD` (misal `26-04-29` = 29 April 2026).  
> Dashboard hanya menampilkan data dengan `date` yang sama dengan hari ini.

---

## 🖥️ Menjalankan di Lokal

1. **Clone atau download** folder `andal-dashboard/`
2. Buka file `index.html` langsung di browser (double-click)  
   **ATAU** gunakan Live Server di VS Code untuk hasil terbaik:
   ```
   klik kanan index.html → Open with Live Server
   ```
3. Dashboard akan otomatis mengambil data dari endpoint Google Sheets

> **Catatan:** Karena fetch ke `script.google.com`, Anda tidak perlu server lokal.  
> Jika ada error CORS, gunakan HTTPS (GitHub Pages / Live Server dengan HTTPS).

---

## 🚀 Deploy ke GitHub Pages

### Langkah 1 – Buat Repository GitHub

1. Login ke [github.com](https://github.com)
2. Klik **New repository**
3. Beri nama misal: `andal-dashboard`
4. Pilih **Public**
5. Klik **Create repository**

### Langkah 2 – Upload File

**Cara A – Via GitHub Web (mudah):**
1. Buka repository yang baru dibuat
2. Klik **Add file → Upload files**
3. Drag & drop ketiga file: `index.html`, `style.css`, `script.js`, `README.md`
4. Klik **Commit changes**

**Cara B – Via Git CLI:**
```bash
git init
git add .
git commit -m "feat: initial ANDAL dashboard"
git branch -M main
git remote add origin https://github.com/USERNAME/andal-dashboard.git
git push -u origin main
```

### Langkah 3 – Aktifkan GitHub Pages

1. Buka repository → **Settings** → **Pages**
2. Di bagian **Source**, pilih branch: `main`, folder: `/ (root)`
3. Klik **Save**
4. Tunggu 1–2 menit
5. URL dashboard Anda: `https://USERNAME.github.io/andal-dashboard/`

---

## 🔗 Menghubungkan ke Google Sheets

### Alur Sistem

```
ESP32 (Sensor)
    │
    │  HTTP POST
    ▼
Google Apps Script  ←──────────────────────────────────┐
    │                                                   │
    │  Tulis ke Spreadsheet                             │
    ▼                                                   │
Google Sheets                                          │
    │                                                   │
    │  GET?action=read (JSON)                           │
    ▼                                                   │
Dashboard ANDAL ───────────────────────────────────────┘
```

### Setup Google Apps Script

1. Buka Google Sheet Anda
2. **Extensions → Apps Script**
3. Pastikan fungsi `doGet` mengembalikan JSON array dengan field:
   - `timestamp` (format: `YY-MM-DD HH:MM:SS`)
   - `date` (format: `YY-MM-DD`)
   - `temp`, `hum`, `volume`, `level`
4. **Deploy → New deployment** → Type: **Web app**
5. Execute as: **Me**, Who has access: **Anyone**
6. Copy URL deployment
7. Update `SHEET_URL` di `script.js` jika URL berubah

### Ganti URL Endpoint

Buka `script.js`, ubah baris berikut:
```js
const CONFIG = {
  SHEET_URL: 'https://script.google.com/macros/s/ID_BARU/exec?action=read',
  ...
};
```

---

## 🎨 Kustomisasi Warna Parameter

Edit di `style.css` bagian `:root`:
```css
:root {
  --temp:   #3b82f6;   /* Biru – Temperature */
  --hum:    #06b6d4;   /* Cyan – Humidity */
  --vol:    #8b5cf6;   /* Ungu – Volume Air */
  --level:  #22c55e;   /* Hijau – Level Air */
  --debit:  #f97316;   /* Orange – Debit Air (coming soon) */
}
```

---

## ⚙️ Konfigurasi Interval Fetch

Edit di `script.js`:
```js
const CONFIG = {
  FETCH_INTERVAL: 8000,  // ganti ke 5000 untuk 5 detik, 10000 untuk 10 detik
};
```

---

## 📱 Dukungan Browser

| Browser | Dukungan |
|---------|----------|
| Chrome 90+ | ✅ |
| Firefox 88+ | ✅ |
| Safari 14+ | ✅ |
| Edge 90+ | ✅ |
| Mobile Chrome | ✅ |
| Mobile Safari | ✅ |

---

## 🛠️ Rencana Pengembangan

- [ ] Tambah parameter **Debit Air** saat sensor siap
- [ ] Export data ke CSV
- [ ] Notifikasi (alert) jika nilai melebihi batas
- [ ] Grafik data historis multi-hari
- [ ] PWA (installable sebagai app)

---

© 2026 **ANDAL** – Dibuat dengan ❤️ menggunakan HTML, CSS, JavaScript, dan Chart.js
