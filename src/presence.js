const plain=raw=>String(raw||'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/\s+/g,' ').trim();
export function classifyListingDetail(html,id,finalUrl=''){
 const text=plain(html),wanted=String(id),lower=text.toLocaleLowerCase('tr-TR');
 if(/(?:ilan (?:yayından kaldırıldı|kaldırılmıştır|bulunamadı|aktif değil)|bu ilana ulaşılamıyor|ilan artık yayında değil)/.test(lower))return {state:'gone',reason:'Kaynak kaldırıldı mesajı'};
 if(text.length<50)return {state:'uncertain',reason:'Eksik detay'};
 const m=text.match(/İlan\s*(?:No|Numarası|Numarasi)\s*[:#\s]*([0-9]{4,12})\b/i);
 if(m?.[1]===wanted)return {state:'live',reason:'İlan numarası doğrulandı'};
 if(m?.[1])return {state:'uncertain',reason:'Başka ilan numarası'};
 if(finalUrl){try{if(!new URL(finalUrl).pathname.includes('/'+wanted+'/'))return {state:'uncertain',reason:'Başka adrese yönlendirildi'}}catch{}}
 return {state:'uncertain',reason:'İlan numarası doğrulanamadı'};
}
