# Güvenay PRO V15.6.2 — Tarama Motoru Güvenilirliği

## Düzeltmeler
- 10 saniyelik sabit kategori bağlantı zaman aşımı 20 saniyeye çıkarıldı; detay doğrulama 10 saniyede kaldı.
- Kategori zaman aşımı artık sağlık raporunda anlaşılır şekilde gösteriliyor; geçici ağ hataları derin tarama sayfa numarasını sıfırlamıyor.
- Ayrıştırılamayan ve geçersiz HTML sayfalarında, hatalı derin sayfa konumunu tekrar 1. sayfaya alacak emniyet kontrolü korunuyor; veri silinmiyor.
- Her beş dakikalık katalog çalışmasında **bir derin sayfa + bir kategori ilk sayfası** denetleniyor. Yeni ilanları yakalama önceliği derin sayfa taramasından bağımsız.
- Altı kategorinin ilk-sayfa taraması dengeli dönüşümlü ilerliyor. Hatalı kategoriler diğer kategorileri kilitlemiyor.
- İlk sayfa taraması, derin sayfa imlecini geri sarmıyor. İlk sayfa başarısız olsa bile yeni kategorilere geçiliyor.
- Aynı dakikaya denk gelen cron'ların gereksiz mükerrer 15 ilan doğrulamasını yapması kaldırıldı: her dakika detay doğrulama, her beş dakikada kategori taraması.
- Filtre bağlantılarında görülebilen geçersiz `p=500` parametreleri artık kategori toplam sayfa hesabını şişiremiyor.
- `/api/status` kategori bazında `expected_count`, `last_head_scan`, `last_head_attempt`, `last_head_error` alanlarını içeriyor.
- `/api/health` içinde `headErrors` ilk sayfa kaynak erişim sorunlarını ayrıca gösteriyor.
- Kaynaktan farklı alan adına yönlendirme gerçekleşirse sonuç geçerli ilan olarak kabul edilmiyor.
- Arayüz sürüm etiketi V15.6.2 olarak düzeltildi; haritalama yine kapalı.

## Kabul testleri
- Eski 19 regresyon testi korunarak yeni 7 test eklendi. Toplam 26 test.
- D1 `listings` ve diğer mevcut tablolar korunur. Yeni migration gerekmez; mevcut idempotent kontrol sürer.

## Sınırlar
- Kaynak sunucu 20 saniyede yanıt vermez veya erişimi engellerse bir kategori yeniden denemeye alınır. Veri doğruluğu açısından başarısız sayfadan ilan tahmin edilmez.
- Dış kaynağın verdiği 404/410 veya açık kaldırma mesajı haricinde anlık silme garantisi yoktur.
- Altı kategorinin tam dolaşımının bitmesi, ilk sayfa taramasının başarılı olması ve katalog tamlığı ayrıca canlıda ölçülmelidir.
- Kaynak yönetim sisteminin salt-okunur dışa aktarma/entegrasyon imkânı varsa, uzun vadede site taramasından daha güvenilir bir çözüm olabilir.
