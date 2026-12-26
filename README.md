# Güvenay Akıllı İlan PRO

Güvenay Gayrimenkul'ün mevcut Cloudflare Workers + D1 tabanlı ilan arama projesinin V15.6.2 kaynak kodu.

**Canlı Worker:** https://guvenay-akilli-ilan.erkanduzgun19.workers.dev/

## Kritik uyarı

Bu depo kaynak koddur. GitHub'a yüklemek tek başına canlı uygulamayı güncellemez. Cloudflare Workers Builds ile **mevcut** `guvenay-akilli-ilan` Worker'ına bağlanmalıdır. **Yeni Worker veya D1 oluşturmayın.** DB kaydı `guvenay-pro-data`, bağlama adı `DB`, statik varlık bağlama adı `ASSETS` ve gizli `ADMIN_TOKEN` aynen korunur.

## Yerel doğrulama

```sh
npm test
node --check src/worker.js
```

## Cloudflare Workers Builds tek seferlik bağlantı

Cloudflare > Workers & Pages > **guvenay-akilli-ilan** > Settings > Builds > Connect > GitHub.

- Repo: `erkanduzgun19-lab/Guvenay`
- Branch: `main`
- Root directory: `/` (tüm dosyalar repo kökünde)
- Build command: `npm install && npm test`
- Deploy command: `sh scripts/deploy-cloudflare.sh`
- Preview auto-deploy: otomatik üretime çıkmaması için ayrı değerlendirin.

Deploy script'i önce idempotent `migrations/0002_presence.sql` tablosunu ekler, sonra `npx wrangler deploy` ile mevcut Worker ve statik dosyaları yayımlar.

**İlk yayına geçmeden önce mutlaka mevcut D1 yedeğini alın; hiçbir veriyi silmeyin.** Mevcut kategorilerin kaynak erişim hataları sürüyorsa doğrulanmış ilan sayısı ilk yayında düşebilir. Sürümün `GET /api/status` ve `GET /api/health` yanıtlarından kontrol edilmesi gerekir. Kaynak siteden otomatik veri alınabilmesi ve gecikmesiz kaldırma için üçüncü taraf kısıtlamaları bulunabilir.

## Güvenlik

Gizli `ADMIN_TOKEN` veya API anahtarı repoya konmaz; Cloudflare Secrets içinde kalır. Kaynak depo mevcut haliyle **public** ise projenin kaynak kodu herkesçe okunabilir; özel yapmak için GitHub repository visibility ayarını kontrol edin.
