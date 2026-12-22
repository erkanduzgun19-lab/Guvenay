# V15.6.1 yerel kalite kontrolü

- Node test suite: 19 başarılı, 0 başarısız.
- Worker JavaScript söz dizimi: `node --check src/worker.js` ile doğrulandı.
- Kaynak site erişilemezse kayıt silme yerine kontrolsüz ilan gizleme; ilk doğrulamada geçici az sonuç görülebilir.
- Yeni sağlık uç noktası `/api/health` hata kategorilerini, doğrulanmamış ilanları ve son kontrol tarihini listeler.
- Harita taraması ve görünür harita paneli iptal edildi; Çorum metinsel konum filtresi duruyor.
- En önemli sınır: Web sitesinin webhook bildirimi yokken kaldırılan ilanların saniyelik tespiti garanti edilemez.
- Production deploy: **YAPILMADI** (Cloudflare'a doğrudan deployment yazma kanalı/izinli API erişimi yok).
