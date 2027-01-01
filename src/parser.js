/* Sadece Güvenay Gayrimenkul ilan liste sayfalarını okur; otomatik detay tahmini yapmaz. */
const BASE='https://www.guvenaygayrimenkul.com.tr';
export const CATEGORIES = [
 ['Konut','/kategori/konut/7/'],
 ['İş Yeri','/kategori/is-yeri/5/'],
 ['Arsa - Arazi','/kategori/arsa-arazi/3/'],
 ['Devren İş Yeri','/kategori/devren-is-yeri/60/'],
 ['Kat Karşılığı Arsa','/kategori/kat-karsiligi-arsa/66/'],
 ['Projelerimiz','/kategori/projelerimiz/53/']
];
const decode=s=>String(s||'').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)||32));
const plain=s=>decode(String(s||'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
export const listingId=url=>{const m=String(url||'').match(/\/(\d{4,12})\/?(?:[?#]|$)/);return m?m[1]:null};
export const numberTR=text=>{let s=String(text||'').trim().replace(/\s/g,'').replace(/[^0-9.,]/g,'');if(!s)return null;
 if(/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(s))s=s.replace(/\./g,'').replace(',','.');
 else if(/^\d{1,3}(?:,\d{3})+$/.test(s))s=s.replace(/,/g,'');
 else s=s.replace(',','.');const n=Number(s);return Number.isFinite(n)?n:null};
// V15.1: source can put an image/link in one cell and the actual listing title in a DIFFERENT cell.
// Do not require the anchor's visible text to be the property title.
export function parseCategoryHtml(raw, category){
 const html=String(raw||'');const items=[];const ids=new Set();
 const rows=[...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
 for(const [,row] of rows){
  const cells=[...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>plain(m[1]));
  const links=[...row.matchAll(/\bhref\s*=\s*(?:(["'])(.*?)\1|([^\s>]+))/gi)]
   .map(m=>m[2]||m[3]||'').filter(x=>listingId(x));
  let href=links[0];
  if(!href)continue;
  let url;try{url=new URL(decode(href),BASE).href}catch{continue}
  if(new URL(url).origin!==BASE)continue;
  const id=listingId(url);if(!id||ids.has(id))continue;
  const titleCell=cells.findIndex(c=>c.length>=22 && /güvenay|sat[ıi]l[ıi]k|kiral[ıi]k|çorum/i.test(c))>=0?cells.findIndex(c=>c.length>=22 && /güvenay|sat[ıi]l[ıi]k|kiral[ıi]k|çorum/i.test(c)):cells.findIndex(c=>c.length>=22 && /daire|villa|arsa|dükkan|iş yeri|i[sş] yeri/i.test(c));
  const anchorTitles=[...row.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map(m=>plain(m[1])).filter(x=>x.length>=12);
  const title=(titleCell>=0?cells[titleCell]:anchorTitles[0]||'').trim();
  if(title.length<12)continue;
  const full=cells.join(' '),date=full.match(/\b\d{2}\.\d{2}\.\d{4}\b/)?.[0]||'';
  const room=(full.match(/\b\d{1,2}\s*\+\s*\d{1,2}\b/)?.[0]||'').replace(/\s/g,'');
  let price=null,m2=null;
  const dateIndex=cells.findIndex(c=>/\b\d{2}\.\d{2}\.\d{4}\b/.test(c));
  const ti=titleCell>=0?titleCell:cells.findIndex(c=>c.includes(title));
  if(ti>=0){for(let j=ti+1;j<(dateIndex>=0?dateIndex:cells.length);j++){
    const v=numberTR(cells[j]);if(v===null||!/^\s*[\d.,]+\s*(?:TL|₺)?\s*$/i.test(cells[j]))continue;
    if(m2===null&&v>=10&&v<=100000){m2=v;continue}
    if(v>=500){price=Math.round(v);break}
  }}
  if(price===null){const p=full.match(/\b\d{1,3}(?:\.\d{3})+(?:,\d+)?\b/);if(p)price=Math.round(numberTR(p[0])||0)}
  const loc=dateIndex>=0?cells.slice(dateIndex+1).filter(Boolean).join(' '):'';
  const status=/kiral[ıi]k/i.test(title)?'Kiralık':/sat[ıi]l[ıi]k/i.test(title)?'Satılık':'';
  const kinds=/^(?:daire|villa|müstakil|arsa|tarla|dükkan|ofis|iş yeri|bina|depo|konut|bahçe|ticari)/i;
  const property_type=(ti>0?cells.slice(0,ti).find(c=>kinds.test(c)):null)||category;
  items.push({id,category,title,url,status,room,price,m2,location:loc,property_type,date,source:'guvenay'});ids.add(id);
 }
 const countText=plain(html);
 const expected=numberTR(countText.match(/\b([\d.,]+)\s+ilan\s+bulundu/i)?.[1]||'')||0;
 const pageFromLinks=[...html.matchAll(/(?:[?&](?:amp;)?p=)(\d+)/g)].map(m=>Number(m[1])).filter(n=>n>0&&n<2000);
 // The source uses 12 listings per normal page. A short final page must not
 // be mistaken for a smaller page size (18 listings: 12 + 6, not 3 pages).
 const pageSize=Math.max(12,items.length);
 const estimatedPages=expected?Math.ceil(expected/pageSize):1;
 // Some filter/search links also contain `p=`. A spurious ?p=500 must not
 // force a 500-page crawl when the category reports roughly 50 pages.
 const plausibleMax=expected?Math.max(estimatedPages+4,Math.ceil(estimatedPages*1.3)):300;
 const plausibleLinks=pageFromLinks.filter(page=>page<=plausibleMax);
 const pages=Math.max(1,estimatedPages,...plausibleLinks);
 return {items,expected,pages:Math.min(pages,300),pageSize};
}
// Harita verisi ayrıştırma: gerçek marker ile yalnızca harita merkezini birbirine karıştırma.
// Gerçek pin olmadığı durumda kullanıcıya yanlış tam konum gösterme.
function usablePair(a,b){
 const lat=Number(a),lon=Number(b);
 return Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=39&&lat<=42&&lon>=33&&lon<=37&&Number.isFinite(lat*lon)
  ? {lat,lon}:null;
}
function uniqueCoordinates(points){
 return [...new Map(points.map(v=>[v.lat.toFixed(6)+','+v.lon.toFixed(6),v])).values()];
}
export function parseMapLocation(raw){
 const text=String(raw||'').replace(/\\u0026/g,'&').replace(/&amp;/gi,'&');
 const exact=[],centers=[];
 const add=(a,b,kind,isExact=true,reversed=false)=>{
  const c=usablePair(reversed?b:a,reversed?a:b);
  if(c)(isExact?exact:centers).push({...c,kind});
 };
 const scan=(re,kind,isExact=true,reversed=false)=>{
  for(const m of text.matchAll(re))add(m[1],m[2],kind,isExact,reversed);
 };
 const n='(-?\\d{2}\\.\\d{3,})',sp='\\s*';
 // Explicit property/map marker: Leaflet, Google Maps, data attributes, schema.geo.
 scan(/L\.marker\s*\(\s*\[\s*(-?\d{2}\.\d{3,})\s*,\s*(-?\d{2}\.\d{3,})\s*\]/gi,'leaflet-marker');
 scan(/(?:marker|pin|propertyMarker|listingMarker)[^\n]{0,120}?\b(?:lat|latitude)\s*[:=]\s*["']?(-?\d{2}\.\d{3,})["']?[^\n]{0,100}?\b(?:lng|lon|longitude)\s*[:=]\s*["']?(-?\d{2}\.\d{3,})/gi,'map-marker');
 scan(/<[^>]+\bdata-(?:marker-)?lat(?:itude)?=["'](-?\d{2}\.\d{3,})["'][^>]+\bdata-(?:marker-)?(?:lng|lon|longitude)=["'](-?\d{2}\.\d{3,})/gi,'marker-attributes');
 scan(/<[^>]+\bdata-(?:marker-)?(?:lng|lon|longitude)=["'](-?\d{2}\.\d{3,})["'][^>]+\bdata-(?:marker-)?lat(?:itude)?=["'](-?\d{2}\.\d{3,})/gi,'marker-attributes',true,true);
 scan(/(?:markerLat|marker_lat|pinLat|pin_lat)\s*[:=]\s*["']?(-?\d{2}\.\d{3,})["']?[^\n]{0,130}?(?:markerLng|marker_lon|pinLng|pin_lon)\s*[:=]\s*["']?(-?\d{2}\.\d{3,})/gi,'marker-coordinates');
 scan(/(?:maps\.google\.[^\s"']+|google\.com\/maps[^\s"']*)[?&](?:q|query|ll)=(-?\d{2}\.\d{3,})(?:%2C|,)(-?\d{2}\.\d{3,})/gi,'maps-link');
 scan(/geo[^<]{0,150}?(?:latitude|lat)["']?\s*[:=]\s*["']?(-?\d{2}\.\d{3,})["']?[^<]{0,150}?(?:longitude|lng|lon)["']?\s*[:=]\s*["']?(-?\d{2}\.\d{3,})/gi,'schema-geo');
 // Yandex Maps 2.1: a circle covering a neighborhood is NOT a property pin.
 // The source site publishes `new ymaps.Circle([[lat,lon],300],...)` for 300-meter approximate regions.
 // Only an explicit Placemark (or GeoObject of type Point) can be marked as exact.
 scan(/\b(?:new\s+)?(?:ymaps\.)?Placemark\s*\(\s*\[\s*(-?\d{2}\.\d{3,})\s*,\s*(-?\d{2}\.\d{3,})\s*\]/gi,'yandex-placemark');
 scan(/\b(?:new\s+)?ymaps\.GeoObject\s*\(\s*\{[\s\S]{0,350}?\bgeometry\s*:\s*\{[\s\S]{0,240}?\btype\s*:\s*["']Point["'][\s\S]{0,180}?\bcoordinates\s*:\s*\[\s*(-?\d{2}\.\d{3,})\s*,\s*(-?\d{2}\.\d{3,})\s*\]/gi,'yandex-point');
 // Yandex map center is an approximate area, never an exact pin.
 scan(/\bnew\s+ymaps\.Map\s*\(\s*["'][^"']{1,100}["']\s*,\s*\{[^}]{0,200}?\bcenter\s*:\s*\[\s*(-?\d{2}\.\d{3,})\s*,\s*(-?\d{2}\.\d{3,})\s*\]/gi,'yandex-map-center',false);
 // Capture the explicitly published area radius, typically 300 meters.
 const yandexCircles=[];
 for(const m of text.matchAll(/\bnew\s+ymaps\.Circle\s*\(\s*\[\s*\[\s*(-?\d{2}\.\d{3,})\s*,\s*(-?\d{2}\.\d{3,})\s*\]\s*,\s*(\d{1,5})\s*\]/gi)){
  const c=usablePair(m[1],m[2]),radius=Number(m[3]);
  if(c&&radius>=25&&radius<=10000){centers.push({...c,kind:'yandex-radius-area'});yandexCircles.push({...c,radius_m:radius})}
 }
 // A map's center isn't a confirmed building/location pin.
 scan(/setView\s*\(\s*\[\s*(-?\d{2}\.\d{3,})\s*,\s*(-?\d{2}\.\d{3,})\s*\]/gi,'map-center',false);
 scan(/(?:mapCenter|centerLat|map_lat)["']?\s*[:=]\s*["']?(-?\d{2}\.\d{3,})["']?[^\n]{0,100}?(?:centerLng|map_lng|centerLon)["']?\s*[:=]\s*["']?(-?\d{2}\.\d{3,})/gi,'map-center',false);
 const verified=uniqueCoordinates(exact),approx=uniqueCoordinates(centers);
 if(verified.length===1)return {...verified[0],confidence:'verified'};
 if(verified.length>1)return {ambiguous:true,reason:'birden çok farklı harita pini'};
 if(approx.length===1){const matching=yandexCircles.find(p=>Math.abs(p.lat-approx[0].lat)<0.0000001&&Math.abs(p.lon-approx[0].lon)<0.0000001);return {...approx[0],confidence:'approximate',radius_m:matching?.radius_m||null};}
 if(approx.length>1)return {ambiguous:true,reason:'birden çok farklı harita merkezi'};
 return null;
}
export function parseVerifiedMapPin(raw){const v=parseMapLocation(raw);return v?.confidence==='verified'?{lat:v.lat,lon:v.lon}:null}
export function categoryUrl(path,page){const u=new URL(path,BASE);u.searchParams.set('p',String(page));const m=path.match(/\/(\d+)\/?$/);if(m)u.searchParams.set('id',m[1]);u.searchParams.set('sorting','date-desc');return u.href}
