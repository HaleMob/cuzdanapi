# Cüzdan — Kişisel harcama ve bakiye takibi

Arayüz GitHub Pages'te çalışır (`index.html`), veriler Google Sheets'te durur (`Code.gs`, Apps Script). ChatGPT Dot da aynı API ile harcama ekleyip özet alabilir.

```
Telefon / PC  ──►  GitHub Pages (index.html)  ──PIN──►  Apps Script (Code.gs)  ──►  Google Sheets
ChatGPT Dot   ─────────────────────────────────anahtar──┘
```

## 1. Google Sheets + Apps Script (yaklaşık 5 dk)

1. Google Drive'da yeni bir **boş e-tablo** oluşturun, adını örneğin `Cüzdan` koyun.
2. **Uzantılar → Apps Script**'i açın. `Code.gs` içindeki her şeyi silip bu repodaki `Code.gs`'yi yapıştırın, kaydedin.
3. Sol menüden **Proje ayarları** (dişli) → *Saat dilimi*: `(GMT+03:00) İstanbul` seçin.
4. Üstteki fonksiyon listesinden **`kurulum`**'u seçip **Çalıştır**'a basın. İlk seferde Google izin ister → hesabınızı seçin → *Gelişmiş* → *Cüzdan'a git (güvenli değil)* → *İzin ver*.
   - 4 sayfa oluşur: **Hesaplar, Kategoriler, İşlemler, Düzenli Ödemeler**, 21 hazır kategori ve bir *Nakit* hesabı.
   - **Yürütme günlüğü**'nde PIN (`1234`) ve Dot anahtarı yazar.
5. **Dağıt → Yeni dağıtım → Tür: Web uygulaması**
   - Açıklama: `Cüzdan API`
   - Yürüten: **Ben**
   - Erişimi olan: **Herkes**  *(PIN ve anahtar olmadan veri okunamaz/yazılamaz)*
   - **Dağıt** → çıkan **Web uygulaması URL'sini** (`https://script.google.com/macros/s/…/exec`) kopyalayın.

> `Code.gs`'yi sonradan güncellerseniz: **Dağıt → Dağıtımları yönet → kalem ✎ → Sürüm: Yeni sürüm → Dağıt.** Böylece URL değişmez.

## 2. GitHub Pages

1. GitHub'da yeni bir repo açın (ör. `cuzdan`). **Gizli (private)** repo da olur ama Pages için ücretsiz planda repo **public** olmalı; kodda kişisel veri yok, verileriniz Sheets'te kalır.
2. `index.html`'i yükleyin (*Add file → Upload files*).
3. **Settings → Pages → Branch: main / root → Save.** Birkaç dakika sonra adres: `https://KULLANICIADI.github.io/cuzdan/`
4. Adresi açın → **Ayarlar** → *Web uygulaması URL'si* ve *PIN* → **Bağlan ve test et**.
5. Telefonda: Safari/Chrome → Paylaş → **Ana Ekrana Ekle**. Uygulama gibi tam ekran açılır.

İlk açılışta (URL girilmeden) uygulama **demo modunda** örnek verilerle çalışır; denemek için idealdir. Bağlandıktan sonra demo verisi kullanılmaz.

## 3. İlk ayarlar

1. **Ayarlar → PIN değiştir** (4-8 rakam).
2. **Hesaplar → Hesap ekle**: banka hesapları, kredi kartları (limit, kesim ve son ödeme günü), birikimler (altın/döviz/fon TL değeri), krediler (taksit tutarı, ödeme günü, kalan taksit sayısı → borcu otomatik hesaplar).
   - Kart ve kredilerde **güncel borcu pozitif** yazın; sistem borç olarak tutar.
3. **Kategoriler**: istediğiniz kadar ekleyin, ikon/renk seçin, adını değiştirin (eski işlemler otomatik güncellenir).
4. **Bütçe & Planlar → Limitleri düzenle**: kategori bazında aylık limit (son 3 ayın ortalaması yanında görünür).
5. **Düzenli ödemeler**: kira, faturalar, abonelikler, maaş. Ayın günü gelince *Yaklaşan ödemeler*'de çıkar, **Öde** ile tek dokunuşla kaydedilir.

## 4. ChatGPT Dot entegrasyonu

1. Uygulamada **Ayarlar → ChatGPT Dot entegrasyonu**:
   - Hesap söylenmezse kullanılacak **varsayılan hesabı** seçin (ör. kredi kartınız).
   - **Dot talimatını oluştur** → **Talimatı kopyala**. (Talimat API adresini, anahtarı, hesap ve kategori listenizi içerir.)
   - **Test kaydı gönder** ile API'nin dışarıdan çalıştığını doğrulayın.
2. ChatGPT → **Dots** → Dot'unuzu açın → avatar → **Behavior / talimatlar** alanına yapıştırın.
3. Artık Dot'a şöyle diyebilirsiniz:
   - "Migros'ta kartla 1.250 lira harcadım"
   - "Dün nakit 180 lira kahve"
   - "Maaş yattı 52 bin, maaş hesabına"
   - "Kart borcuna maaş hesabından 12 bin ödedim" *(transfer)*
   - "Bu ay ne kadar harcadım, market bütçem ne durumda?"

Dot'un eklediği işlemler uygulamada **Dot** etiketiyle görünür. Kategori bulunamazsa *Diğer*'e yazar ve uyarır; bütçe %80'i geçince ya da aşılınca yanıtta bildirir.

**API özeti** (GET veya POST, her istekte `key=` gerekir):

| action | Parametreler | Ne yapar |
|---|---|---|
| `ekle` | `tutar` (zorunlu), `tur` gider/gelir/transfer, `kategori`, `hesap`, `hedef`, `aciklama`, `tarih` (YYYY-AA-GG, `dün`) | İşlem ekler, yeni bakiye + bütçe durumunu döner |
| `ozet` | `ay` (ör. 2026-12) | Bakiyeler, net varlık, ay geliri/gideri, kategoriler, bütçeler, bekleyen ödemeler |
| `son` | `n` | Son işlemler |
| `meta` | — | Hesap ve kategori adları |
| `sil` | `id` | İşlem siler |

Hesap/kategori adları büyük-küçük harf ve Türkçe karakterden bağımsız eşleşir (`bonus` → *Bonus Kart*, `market` → *Market*).

**Alternatif:** Dot'a Google Sheets eklentisini bağladıysanız, doğrudan **İşlemler** sayfasına satır da ekleyebilir (Tarih, Tür, Tutar, Hesap, Kategori, Açıklama). ID boş bırakılabilir; uygulama ilk okumada otomatik atar. `1.250,50` gibi Türkçe tutarlar ve `18.12.2026` tarihleri de okunur.

## Güvenlik notları

- Uygulama PIN ile, Dot API'si ayrı bir anahtarla korunur; 8 hatalı PIN'de 10 dk kilit.
- Anahtar talimat metninde ve URL'de yer alır; sızdığını düşünürseniz **Ayarlar → Anahtarı yenile** ve talimatı Dot'ta güncelleyin.
- Verileriniz yalnızca kendi Google hesabınızdaki e-tabloda durur. **Ayarlar → CSV / JSON** ile yedek alabilirsiniz.

## Nasıl hesaplanır?

- **Bakiye** = açılış bakiyesi + gelirler − giderler ± transferler ± düzeltmeler.
- **Kredi kartı ve kredi** bakiyesi eksidir (borç). Kart harcaması *Gider*, kart borcu ödemesi *Transfer*'dir (banka → kart); böylece harcama iki kez sayılmaz.
- **Kredi taksiti** banka → kredi hesabına transferdir; kalan borç ve kalan taksit otomatik düşer.
- **Birikim** değer değişimi (*Değer güncelle*) düzeltme olarak kaydedilir; gelir/gider istatistiklerine girmez.
- **Net varlık** = tüm varlıklar − tüm borçlar.
