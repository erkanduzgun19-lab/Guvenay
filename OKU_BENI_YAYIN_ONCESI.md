# GÜVENAY PRO V15.6.1 — Güncel İlan Merkezi (Haritasız)

## Yapılan değişiklikler
- Harita paneli ve otomatik harita koordinat taraması devre dışı bırakıldı. Çorum **metin tabanlı lokasyon beyni** korunuyor.
- Her dakika, en eski kontrol edilmişlerden başlayarak 15 ilanın **kaynak detay sayfası** kontrol edilir. 404/410 veya açık kaldırma bildirimi kaldırılan ilan olarak arşivlenir.
- Yanıtta ilan numarası doğrulanmadıkça ilan güncel sonuçlara alınmaz.
- Ağ bağlantı hatası, CAPTCHA veya 503 nedeniyle ilan **silinmez**; ancak doğrulamadan itibaren altı saat dolunca sonuçlarda **gizlenir**.
- Beş dakikada bir kategori taraması çalışır. Derin sayfada boş/hatalı sonuç durumunda sayfa 1'e güvenli dönüş sağlanır; veriler silinmez.
- Mobil/PC eski önbellek ilanları otomatik olarak merkeze geri sokamaz. Merkezdeki doğrulanmış ilan listesi tek kaynak olur.
- Çorum lokasyon beyni, `Çepni veya Ulukavak` gibi çoklu bölge sorgularını destekler; mahalle yazım alternatifleri artırıldı.
- D1 veritabanındaki `listings`, `price_events`, `listing_events` tabloları korunur; yalnızca `listing_presence` tablosu eklenir.

## Gerçekçi sınırlar
**Anında kaldırma garantisi yoktur.** Kaynak site webhook sağlamadığı için periyodik kontrole bağımlıyız. 1.500 ilan / dakikada 15 kontrol teorik olarak en kötü durumda yaklaşık 100 dakika tarama döngüsüdür; kaynak yavaşlığı, engelleme veya ücretsiz kota sınırlaması süreyi uzatabilir. Tarayıcı açıkken merkezi sonuçlar dakikada bir kontrol edilir.

**İlk yayında** mevcut ilanlar doğrulanmamış kabul edilir, bu yüzden sonuçlar ilk etapta çok az veya boş olabilir; doğrulananlar kademeli geri gelir. Amaç bayat ilanları güncel diye göstermemektir. Kaynak site toplu isteği engellerse kapsama yavaşlayabilir; böyle bir durumda V15.5'e dönüş mümkündür.

## Yayınlama (Windows)
1. ZIP'i **Tümünü Ayıkla** ile çıkarın (WinRAR içinden CMD çalıştırmayın).
2. `GUNCELLE.cmd` çalıştırın.
3. Otomatik testler geçtikten sonra **GUNCELLE** yazın.
4. Komut önce `migrations/0002_presence.sql` dosyasını mevcut D1'de çalıştırır; sonra Worker'ı yayınlar.
5. `https://guvenay-akilli-ilan.erkanduzgun19.workers.dev/api/status` açıp `release: 15.6`, `verified`, `pendingVerification`, `lastPresenceRun` alanlarını kontrol edin.

## Güvenlik
`ADMIN_TOKEN` mevcut Cloudflare secret olarak kalır, paket içinde yazılmaz. D1 bağlantısı değişmez. Testler gerçek kaynağa değil örnek HTML/HTTP cevaplarına karşı yapıldı. Cloudflare'da henüz yayınlanmadı.


## V15.6.1 ek düzeltmeleri
- Bir kategorinin taraması hata verdiğinde diğer uygun kategoriler aynı çalıştırma turunda denenebilir.
- Yeni `GET /api/health` yanıtı: doğrulanmış/henüz doğrulanmamış ilan sayıları, kategori tarama hataları ve son doğrulama tarihi.
- Sağlık kontrolü SQL sorgularındaki boş ilişkiler için yeni testler; 19/19 otomatik test.

## CMD kullanmadan sürekli yayın kurulumu
Cloudflare Worker, mevcut D1 `DB`, `ADMIN_TOKEN` ve varlık paketi `ASSETS` bağlarını koruyacak şekilde Cloudflare Workers Builds ile bir Git deposuna bağlanabilir. İlgili depo henüz bağlı değildir. Bu, kullanıcı hesabında tek seferlik yetkili Git bağlantısı gerektirir. Bu paket tek başına Cloudflare'a dosya gönderemez.
- Repo kökü: `v156_release` dizin içeriğidir.
- Build komutu: `npm install && npm test`
- Deploy komutu: `sh scripts/deploy-cloudflare.sh`
- Script şema için yalnızca `0002_presence.sql` (idempotent) çalıştırır, sonra `wrangler deploy` yapar.
- Repo bağlantısı kurulmadan herhangi bir otomatik yayın gerçekleşmez.

**Bu paket Cloudflare canlı sistemine henüz yayınlanmadı. Yerel testler gerçek kaynak erişimini garanti etmez.**
