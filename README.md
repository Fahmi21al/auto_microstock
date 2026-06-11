<div align="center">
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-B73BFE?style=for-the-badge&logo=vite&logoColor=FFD62E" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind" />
</div>

<h1 align="center">🚀 Auto Microstock (Microstock Tools)</h1>

<p align="center">
  <strong>Alat Komprehensif untuk Manajemen dan Optimasi Aset Microstock dengan Integrasi AI</strong>
</p>

## 📋 Daftar Isi
- [Tentang Proyek](#-tentang-proyek)
- [Fitur Utama](#-fitur-utama)
- [Arsitektur Sistem](#-arsitektur-sistem)
- [Tech Stack](#-tech-stack)
- [Instalasi & Setup](#-instalasi--setup)
- [Panduan Penggunaan](#-panduan-penggunaan)

## 🌟 Tentang Proyek
**Auto Microstock** adalah sebuah platform berbasis web yang dirancang untuk mempermudah kreator di platform microstock (seperti Freepik, Shutterstock, dll). Aplikasi ini dilengkapi dengan berbagai alat untuk mengotomatisasi pembuatan metadata, merancang prompt, mengontrol kualitas file EPS, serta integrasi langsung ke platform Freepik. Menggunakan tenaga AI mutakhir seperti **Google Gemini, Mistral AI, dan Groq**, Auto Microstock menjadi solusi all-in-one untuk produktivitas desainer.

## ✨ Fitur Utama
1. **🤖 AI Metadata Generator**
   Menghasilkan judul, deskripsi, dan kata kunci (keywords) yang dioptimasi untuk SEO microstock menggunakan AI berdasarkan input visual atau deskripsi teks.
2. **🏗️ Prompt Architect**
   Modul khusus untuk merancang prompt gambar atau aset dengan kualitas tinggi yang disesuaikan untuk berbagai kebutuhan microstock.
3. **✅ EPS Quality Control (QC)**
   Pengecekan file EPS (parser dan validasi kualitas) untuk memastikan file bebas error, kompatibel dengan standar microstock (seperti batas ukuran artboard, font yang tidak diconvert, dll).
4. **🔗 Freepik Tools Integration**
   Kumpulan alat untuk berinteraksi langsung atau menganalisa data dari Freepik secara efisien.
5. **⚙️ Settings & API Key Manager**
   Manajemen API Key yang aman untuk model AI eksternal dan sesi pengguna langsung dari antarmuka web.

## 🏗️ Arsitektur Sistem
Sistem ini menggunakan arsitektur **Client-Side Rendering (CSR)** yang cepat dan reaktif, di mana hampir seluruh logika diproses di sisi klien untuk mengurangi latensi.

```mermaid
graph TD
    A[User Interface / React] --> B(Routing: React Router)
    B --> C{Pages}
    C --> D[Dashboard]
    C --> E[Metadata Generator]
    C --> F[Prompt Architect]
    C --> G[EPS Quality Control]
    C --> H[Freepik Tools]
    C --> I[Settings]

    E -.-> J[AI Services]
    F -.-> J
    
    J --> K[Google Gemini API]
    J --> L[Mistral AI API]
    J --> M[Groq API]

    G -.-> N[EPS Parser Service]
    H -.-> O[Freepik Service]
    
    P[Context Providers] --> A
    P --> Q(Theme Context)
    P --> R(API Key Context)
    P --> S(Metadata Context)
```

**Struktur Direktori:**
- `src/components/` - Komponen UI yang dapat digunakan kembali (reusable).
- `src/context/` - Global state management (Theme, API Keys, Metadata).
- `src/pages/` - Halaman utama untuk setiap fitur.
- `src/services/` - Logika bisnis seperti pemrosesan EPS, export, dan manajemen sesi.
- `src/services/ai/` - Modul integrasi ke penyedia API AI.

## 🛠️ Tech Stack
- **Frontend Framework:** React 19 + TypeScript
- **Build Tool:** Vite 6
- **Styling:** Tailwind CSS 4
- **Icons:** Lucide React
- **Animations:** Motion (Framer Motion)
- **AI Integrations:** `@google/genai`, `@mistralai/mistralai`, `groq-sdk`
- **Utilities:** `jszip` (Export), `papaparse` (CSV), `canvas-confetti`

## 🚀 Instalasi & Setup

Ikuti langkah-langkah di bawah ini untuk menjalankan proyek ini di mesin lokal Anda:

### Prasyarat
- **Node.js** (versi 18.x atau lebih baru disarankan)
- **npm**, **yarn**, atau **pnpm**

### Langkah-langkah
1. **Clone repository ini:**
   ```bash
   git clone https://github.com/Fahmi21al/auto_microstock.git
   cd auto_microstock
   ```

2. **Instal dependensi:**
   ```bash
   npm install
   ```

3. **Konfigurasi Environment:**
   - Salin file `.env.example` menjadi `.env`.
   - Isi API Key yang diperlukan (Gemini, Mistral, dll) jika Anda ingin mengkonfigurasinya secara default, atau atur langsung melalui halaman **Settings** di aplikasi.

4. **Jalankan Development Server:**
   ```bash
   npm run dev
   ```
   Aplikasi akan berjalan di `http://localhost:3000`.

5. **Build untuk Produksi:**
   ```bash
   npm run build
   ```

## 💡 Panduan Penggunaan
1. Buka aplikasi di browser Anda.
2. Masuk ke halaman **Settings** untuk memasukkan API Keys AI yang akan digunakan.
3. Gunakan **Metadata Generator** untuk mulai membuat judul dan kata kunci.
4. Unggah aset EPS Anda di **EPS Quality Control** untuk memvalidasi sebelum mengunggahnya ke platform microstock.

---
*Dibuat untuk mempermudah produktivitas dan efisiensi kreator Microstock.* 🚀
