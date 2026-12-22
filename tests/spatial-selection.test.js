import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=new URL('../public/spatial-selection.js',import.meta.url);
const sandbox={window:{}};
runInNewContext(readFileSync(source,'utf8'),sandbox,{filename:'spatial-selection.js'});
const G=sandbox.window.GuvenaySpatial;
const P={lat:40.55,lng:34.95};
const approximate=(deltaLat=0,radius=300)=>({lat:P.lat+deltaLat,lon:P.lng,map_status:'approx',coord_source:'ilan harita merkezi (yaklaşık)',map_radius_m:radius});
const verified=(deltaLat=0)=>({lat:P.lat+deltaLat,lon:P.lng,map_status:'pin',coord_source:'ilan harita işareti'});
const metersLat=m=>m/110540;
const metersLon=m=>m/(111320*Math.cos(P.lat*Math.PI/180));

test('Daire: gerçek bina pini içindeyse sonuç olur, dışındaysa olmaz',()=>{
 const circle={kind:'circle',center:P,radius:300};
 assert.equal(G.matchListing(circle,verified(metersLat(80))).confidence,'verified');
 assert.equal(G.matchListing(circle,verified(metersLat(650))),null);
});
test('Daire: 300 m yaklaşık bölge çemberle kesişirse, merkezi dışarıda olsa bile sonuç olur',()=>{
 const circle={kind:'circle',center:P,radius:200};
 const a=G.matchListing(circle,approximate(metersLat(430)));
 assert.equal(a.confidence,'approximate');assert.equal(a.overlaps,true);assert.equal(a.radiusMeters,300);
 assert.equal(G.matchListing(circle,approximate(metersLat(620))),null);
});
test('Daire: yaklaşık merkezin çapı bilinmiyorsa dışarıda olan ilan yanlış eklenmez',()=>{
 const circle={kind:'circle',center:P,radius:200};
 assert.equal(G.matchListing(circle,approximate(metersLat(350),0)),null);
 assert.equal(G.matchListing(circle,approximate(metersLat(50),0)).confidence,'approximate');
});
test('Elips: içindeki yaklaşık merkez ve sınırına 300 m yaklaşan ilan görünür',()=>{
 const ellipse={kind:'ellipse',center:P,radiusX:450,radiusY:250};
 assert.equal(G.matchListing(ellipse,approximate(metersLat(70))).confidence,'approximate');
 const overlap={...approximate(0),lon:P.lng+metersLon(620)};
 const match=G.matchListing(ellipse,overlap);
 assert.equal(match?.confidence,'approximate');assert.equal(match?.overlaps,true);
 const outside={...approximate(0),lon:P.lng+metersLon(1000)};
 assert.equal(G.matchListing(ellipse,outside),null);
});
test('Çokgen: yaklaşık çember köşeyle veya kenarla kesişiyorsa içeride sayılır',()=>{
 const d=metersLat(200),l=metersLon(200);
 const polygon={kind:'polygon',points:[[P.lat-d,P.lng-l],[P.lat-d,P.lng+l],[P.lat+d,P.lng+l],[P.lat+d,P.lng-l]]};
 assert.equal(G.matchListing(polygon,verified()).confidence,'verified');
 assert.equal(G.matchListing(polygon,approximate(metersLat(410))).confidence,'approximate');
 assert.equal(G.matchListing(polygon,approximate(metersLat(800))),null);
});
test('Hatalı/konumsuz kayıtlar ve yanlış koordinat kaynağı eşleşmez',()=>{
 const circle={kind:'circle',center:P,radius:300};
 assert.equal(G.matchListing(circle,{lat:null,lon:null,map_status:'approx'}),null);
 assert.equal(G.matchListing(circle,{lat:P.lat,lon:P.lng,map_status:'no-pin'}),null);
 assert.equal(G.matchListing(circle,{lat:P.lat,lon:P.lng,map_status:'pin',coord_source:'uydurma'}),null);
});
test('Harita sayfası hem kartları hem turuncu işaretleri aynı seçim fonksiyonuyla filtreler',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.ok(html.includes('v15Selection&&!v15SelectionMatch(x)'), 'Harita işaretleri');
 assert.ok(html.includes('const match=v15SelectionMatch(r.item)'), 'Arama listesi');
 assert.ok(html.includes('mapSelectionMatch:match'), 'Kartlar');
 assert.ok(html.includes('Yaklaşık ilan bölgesi seçilen alanla kesişiyor'), 'Belirsizlik etiketi');
 assert.ok(html.includes('<script src="/spatial-selection.js"></script>'), 'Aynı kontrol kodu yüklenir');
});
