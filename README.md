# Property Management by Diamond Team — PWA v2

Sistem listing hartanah untuk Diamond Team. Boleh dipasang (install) di telefon sebagai app. Ia guna **Supabase yang sama** dengan sistem lama (Lubuk Property Listing), jadi akaun team, Reminder, My Notepad, My Client dan Marketing Tracker yang sedia ada kekal.

## Isi kandungan folder

| Fail / folder | Fungsi |
|---|---|
| `app.html` | Halaman utama app. Alamat `/` dihalakan ke sini oleh `vercel.json`, dan link listing (`?share=`) melalui `api/share.js` supaya pratonton WhatsApp/Facebook memaparkan gambar rumah |
| `css/styles.css` | Reka bentuk (font Montserrat + Inter, warna navy & emas logo) |
| `js/config.js` | URL & publishable key Supabase, had stok (1000 / 900 Subsale / 100 Rental) |
| `js/app.js` | Login, menu, Dashboard, Team & Access, halaman pelawat |
| `js/inventory.js` | Property Inventory + Property Inventory Listing |
| `js/calculators.js` | Buyer Eligibility, Buyer Cost Estimator, Owner Cost Calculator |
| `js/work.js` | Marketing Tracker, Reminder, Team Diary, My Notepad, Subsale Report, My Client |
| `manifest.webmanifest`, `service-worker.js`, `icons/` | Supaya boleh install di telefon |
| `vercel.json` | Tetapan cache untuk Vercel |
| `supabase/migrations/20261219_diamond_team_v2.sql` | **Wajib dijalankan sekali** — jadual baharu |
| `supabase/functions/send-due-reminders/` | Pilihan: hantar Reminder ke WhatsApp secara automatik |

## Langkah 1 — Jalankan SQL di Supabase (wajib, sekali sahaja)

Sistem lama simpan **property listing, Subsale Report dan Team Diary dalam browser sahaja** (localStorage). Maksudnya agent lain dan pelawat tidak nampak data yang sama. Versi baharu simpan semuanya dalam Supabase.

1. Buka Supabase → projek anda → **SQL Editor** → **New query**.
2. Salin seluruh isi `supabase/migrations/20261219_diamond_team_v2.sql`, tampal, tekan **Run**.
3. Ia mencipta: `properties`, `subsale_reports`, `team_diary`, `listing_visitor_events`, storage bucket `property-photos`, serta peraturan keselamatan (RLS).
4. Jika belum wujud, ia juga mencipta `team_reminders`, `team_notepad`, `team_clients`, `marketing_tracker_activities`, bucket peribadi `client-documents`, dan lajur `position` dalam `team_profiles`. Jika sudah wujud, ia dibiarkan. Data sedia ada **tidak diubah atau dipadam**.

### Edge Functions (untuk butang Deactivate / Delete dalam Team & Access)

`create-team-member` sudah wujud. Dua function lagi disertakan dalam folder `supabase/functions/`. Jika belum ada di Supabase, deploy dengan:
```bash
supabase functions deploy admin-deactivate-team-member
supabase functions deploy admin-delete-team-member
```
Tanpa function ini, app tetap berfungsi. Cuma butang Deactivate/Delete akan memaparkan mesej ralat.

## Langkah 2 — Kemas kini GitHub → Vercel

1. Dalam repo GitHub anda, ganti fail lama dengan semua fail dalam folder ini (kekalkan struktur folder).
2. Commit & push. Vercel akan deploy secara automatik.
3. Buka laman web, log masuk sebagai Admin. Telefon yang pernah buka versi lama akan dapat versi baharu selepas refresh (service worker baharu `dt-v2.0.1`).

## Langkah 3 — Pindahkan data lama (sekali)

Log masuk sebagai Admin → **Team & Access** → bahagian **Move old data into Supabase** → **Import from this browser**. Buat pada **setiap telefon/komputer** yang pernah guna sistem lama (kerana data lama ada dalam browser masing-masing). Listing dengan alamat sama akan dilangkau. Nota: listing yang diimport akan didaftarkan atas nama akaun yang membuat import.

## Peranan & akses

| Menu | Admin / Senior Manager | Agent | Pelawat (link dikongsi) |
|---|---|---|---|
| Dashboard, Inventory, Inventory Listing, 3 kalkulator | ✓ | ✓ | Hanya Property Inventory (lihat & cari) |
| Marketing Tracker | Semua agent | Rekod sendiri | – |
| Subsale Report | Lihat, padam & export semua | Urus sendiri | – |
| Reminder, Team Diary, My Notepad, My Client | Milik sendiri | Milik sendiri | – |
| Padam listing | Semua listing | Listing sendiri | – |
| Team & Access | ✓ | – (hanya tukar kata laluan) | – |

- Pendaftaran: pilih **Position**. *Senior Manager* diberi peranan **Admin** dalam sistem; yang lain diberi peranan **Agent**. Ini guna Edge Function `create-team-member` yang sedia ada. Kata laluan awal minimum 12 aksara, dan ahli wajib tukar kata laluan semasa log masuk pertama.
- Semua pengguna boleh tukar kata laluan bila-bila masa: klik avatar (atas kanan) → **Change Password**.
- **Perubahan dari versi lama:** Marketing Tracker tidak lagi perlu "akses" khas daripada Admin. Setiap agent nampak rekod sendiri, Admin nampak semua.

## Privasi pemilik listing

| Siapa | Nampak semua listing? | Nama yang dipaparkan pada listing | Tahu pemilik asal? |
|---|---|---|---|
| Admin / Senior Manager | Ya | Pemilik asal (nama & WhatsApp) | **Ya** |
| Agent | Ya | Nama agent itu sendiri (dia yang akan share) | Tidak — hanya tahu listing mana miliknya ("My listing") |
| Visitor (link dikongsi) | Ya, semua listing | Nama & nombor agent yang share link | Tidak |

Ini dikuatkuasakan di **pangkalan data**, bukan setakat disorok dari skrin. Agent dan visitor tidak menerima `user_id`, nama atau nombor pemilik langsung, termasuk dalam kemas kini live. Path gambar juga tidak lagi mengandungi ID pemilik. Pemilik listing ditetapkan secara automatik oleh server daripada akaun yang log masuk, dan tidak boleh ditukar atau dipalsukan.

## Link pelawat

Butang **Share Inventory Link** (Property Inventory / Dashboard) menjana link seperti
`https://domain-anda/?wa=60123456789&by=NAMA%20AGENT`.
Visitor **hanya** boleh lihat dan cari Property Inventory. Menu dan page lain (Dashboard, kalkulator, Reminder, dan lain-lain) tidak dimuatkan langsung tanpa login. Tanpa link perkongsian, visitor hanya nampak page Team Sign In. Butang WhatsApp, pertanyaan dan brosur PDF guna nama & nombor agent yang share link.

## Reminder ke WhatsApp

**Tanpa sebarang tetapan:** apabila reminder sampai masa, pop-up muncul di Dashboard pemilik akaun dengan butang WhatsApp yang telah siap mesej (satu tekan untuk hantar). Notifikasi telefon juga boleh diaktifkan di halaman Reminder.

**Hantar automatik sepenuhnya (pilihan)** perlukan **WhatsApp Business Cloud API (Meta)**, kerana WhatsApp tidak benarkan laman web menghantar mesej sendiri:

1. Daftar WhatsApp Business Platform di Meta Business Manager. Dapatkan *Phone Number ID* dan *permanent access token*.
2. Cipta message template bernama `dt_reminder` (bahasa Melayu, `ms`) dengan 4 pemboleh ubah, contohnya:
   `Assalamualaikum {{1}}, ini peringatan {{2}} untuk {{3}} pada {{4}}. Terima kasih — Diamond Team`
   Tunggu sehingga Meta luluskan template ini.
3. Deploy function:
   ```bash
   supabase functions deploy send-due-reminders --no-verify-jwt
   supabase secrets set WHATSAPP_TOKEN=... WHATSAPP_PHONE_NUMBER_ID=... CRON_SECRET=<rentetan-rawak-panjang>
   ```
4. Jadualkan setiap 15 minit (SQL Editor; aktifkan extension `pg_cron` dan `pg_net` dahulu):
   ```sql
   select cron.schedule('dt-send-reminders', '*/15 * * * *', $$
     select net.http_post(
       url := 'https://vwwqcwnxqkqjdcvikyrt.supabase.co/functions/v1/send-due-reminders',
       headers := '{"Content-Type":"application/json","x-cron-secret":"<CRON_SECRET yang sama>"}'::jsonb,
       body := '{}'::jsonb);
   $$);
   ```
Jadual masa sama seperti dalam app: Viewing/Meeting 1 hari & 3 jam sebelum; sewa bulanan ikut "lead days"; tenancy 2 bulan, 1 bulan & 1 minggu sebelum tamat. Setiap peringatan hanya dihantar sekali.

## Nota

- Formula kalkulator sama seperti sistem lama (6.5% kadar legal, pembahagian 60/40, formula cashback). **Legal Fees** ditambah di bawah *Additional Cost / Outstanding Bills* dalam Owner Cost Calculator.
- PDF Buyer Eligibility, Buyer Cost Estimator, Owner Cost Calculator dan Brosur sentiasa muat **1 muka surat A4**.
- Gambar listing: minimum 3, maksimum 10 keping, foto pendua dikesan secara automatik, pemilik boleh pilih **cover photo**.
- Tajuk, lokasi dan alamat listing ditukar ke HURUF BESAR semasa disimpan (seperti sistem lama).
