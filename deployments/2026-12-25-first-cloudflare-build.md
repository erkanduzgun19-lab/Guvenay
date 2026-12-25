# Güvenay PRO V15.6.1 — İlk Cloudflare Builds dağıtımı

GitHub `main` dalından, mevcut `guvenay-akilli-ilan` Cloudflare Worker'ına ilk otomatik yayını tetiklemek amacıyla oluşturulmuştur.

- Mevcut Cloudflare Worker adı: `guvenay-akilli-ilan`
- Mevcut D1 bağlantısı: `DB` → `guvenay-pro-data`
- Build: `npm install && npm test`
- Deploy: `sh scripts/deploy-cloudflare.sh`
- Veritabanı: yalnızca `migrations/0002_presence.sql` ile `CREATE TABLE IF NOT EXISTS` / indeksler; silme ve resetleme yapılmaz.
- Sürüm: V15.6.1
- Tarih: 2026-12-25

Bu dosya üretimde sunulan kodu değiştirmez; Cloudflare GitHub entegrasyonunun ilk build'ini başlatır.
