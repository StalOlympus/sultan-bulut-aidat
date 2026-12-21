# Site Aidat ve Gider Takibi — %100 Ücretsiz Kurulum Rehberi

Bu uygulama **kredi kartı gerektirmeyen** tamamen ücretsiz altyapıyla çalışır:
- **Arayüz:** GitHub Pages
- **Veritabanı & Dekont Görselleri:** Supabase Ücretsiz Plan (500 MB veritabanı + sıkıştırılmış dekont görselleri)
- **Harici AI / API Maliyeti:** Yoktur. Dekont ve banka ekstresi analizi %100 kullanıcının tarayıcısında yerel olarak yapılır.

---

## 1. Hemen Deneme (Demo Modu)

Kurulum yapmadan bilgisayarda denemek için:
```bash
npm install
npm run dev
```
- **Demo Site PIN:** `1234`
- **Demo Yönetici Şifresi:** `yonetici123`

> Demo modunda veriler yalnızca sizin tarayıcınızda saklanır (`localStorage` + `IndexedDB`).

---

## 2. Supabase Ücretsiz Veritabanı Kurulumu (5 Dakika)

1. [supabase.com](https://supabase.com) adresinde ücretsiz hesap açın (kredi kartı istemez).
2. **New Project** diyerek bir proje oluşturun (bölge olarak **Frankfurt / Central EU** seçmeniz hız açısından iyi olur).
3. Sol menüden **SQL Editor** → **New query** bölümüne girin.
4. Bu projedeki `supabase/schema.sql` dosyasının tüm içeriğini yapıştırıp **Run** düğmesine basın.
5. Sol menüden **Project Settings** → **API** bölümünden şu iki değeri kopyalayın:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **anon public key** (`VITE_SUPABASE_ANON_KEY`)

> **Güvenlik Hatırlatması:** Varsayılan Site PIN (`1234`) ve Yönetici Şifresi (`yonetici123`) ile ilk girişi yaptıktan sonra hemen **Yönetici → Ayarlar → Giriş Şifreleri** bölümünden değiştirin!

---

## 3. GitHub Pages ile Ücretsiz Yayınlama (5 Dakika)

1. GitHub'da yeni bir **Public** (veya Pro varsa Private) depo oluşturun ve bu proje dosyalarını `main` branch'ine yükleyin.
2. Depoda **Settings → Secrets and variables → Actions → New repository secret** yolunu izleyin ve şu iki secret'ı ekleyin:
   - `VITE_SUPABASE_URL` → Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` → Supabase anon public key
3. Depoda **Settings → Pages → Build and deployment → Source** kısmını **GitHub Actions** olarak seçin.
4. **Actions** sekmesinde **GitHub Pages Yayınla** iş akışının bitmesini bekleyin.
5. Size verilen linki (ör. `https://kullanici.github.io/site-aidat/`) Site PIN'i ile birlikte WhatsApp site grubunda paylaşabilirsiniz!

---

## 4. Otomatik Uyanık Tutma ve Yedekleme

- `.github/workflows/supabase-keepalive.yml` iş akışı 5 günde bir Supabase'e hafif bir kontrol isteği atarak ücretsiz planın uykuya geçmesini önler.
- Yönetici panelindeki **Ayarlar → Yedekleme & Rapor** bölümünden istediğiniz zaman tek tıkla **Excel (.xlsx)** raporu veya **JSON** yedek alabilirsiniz.
