import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';import vm from 'node:vm';
import worker,{scheduledRun} from '../src/worker.js';import {classifyListingDetail} from '../src/presence.js';import {parseCategoryHtml} from '../src/parser.js';
class DB{constructor(){this.raw=new DatabaseSync(':memory:');for(const name of ['0001_schema.sql','0002_presence.sql'])this.raw.exec(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'))}prepare(sql){const stmt=this.raw.prepare(sql);let args=[];return {bind(...v){args=v;return this},first(){return Promise.resolve(stmt.get(...args)||null)},all(){return Promise.resolve({results:stmt.all(...args)})},run(){let r=stmt.run(...args);return Promise.resolve({meta:{changes:r.changes}})}}}async batch(commands){for(const c of commands)await c.run();return []}}
const doc=id=>`<html><h1>Güvenay Çorum Satılık Daire</h1> Çorum Çepni Merkez <b>İlan No</b> ${id} <div>İlan Tarihi 16.12.2026</div><p>Satılık daire fırsatı</p></html>`;
async function insert(db){const env={DB:db,ADMIN_TOKEN:'secret',ASSETS:{fetch:()=>new Response('ok')}};const r=await worker.fetch(new Request('https://test.local/api/admin/import',{method:'POST',headers:{authorization:'Bearer secret','content-type':'application/json'},body:JSON.stringify({listings:[{id:'129070',title:'Çorum Çepni Satılık Daire',url:'https://www.guvenaygayrimenkul.com.tr/guvenay-test/129070/',category:'Konut',price:3500000}]})}),env);assert.equal((await r.json()).imported,1);return env}
const api=async(env,path)=>(await (await worker.fetch(new Request('https://test.local'+path),env)).json());
test('Kesin ilan ID doğrulanır, farklı sayfa reddedilir',()=>{assert.equal(classifyListingDetail(doc('129070'),'129070').state,'live');assert.equal(classifyListingDetail(doc('129071'),'129070').state,'uncertain');assert.equal(classifyListingDetail('<h1>İlan yayından kaldırıldı</h1>','129070').state,'gone')});
test('121780 gerçek olay: İlan numarası olsa bile Bu İlan Yayında Değil uyarısı önce gelir',()=>{
 const html='<html><body><h1>Güvenay - Çorum Ulukavak Adliye Civarı Satılık 3+1 Daire</h1><section>Bu İlan Yayında Değil !</section><p>İlan No: 121780</p><p>Fiyat: 1.985.000 TL</p></body></html>';
 assert.equal(classifyListingDetail(html,'121780').state,'gone');
 assert.equal(classifyListingDetail('<h1>Güvenay Satılık Daire</h1><p>İlan Artık Yayında Değil!</p><b>İlan No 121780</b>','121780').state,'gone');
 assert.equal(classifyListingDetail(doc('121780'),'121780').state,'live');
});
test('İlan yayında değil banneri bulunan 200 yanıt aramadan kaldırılır',async t=>{
 const db=new DB(),env=await insert(db),old=globalThis.fetch;
 globalThis.fetch=async()=>new Response(doc('129070'));
 t.after(()=>globalThis.fetch=old);
 await scheduledRun(env,{presenceOnly:true});
 assert.equal((await api(env,'/api/listings')).items.length,1);
 db.raw.prepare("UPDATE listing_presence SET checked_at='2026-01-01T00:00:00Z' WHERE listing_id='129070'").run();
 globalThis.fetch=async()=>new Response('<html><body><h1>Çorum satılık daire</h1><div>Bu İlan Yayında Değil !</div><p>İlan No 129070</p><p>Bu sayfaya ait fiyat 1.985.000 TL, ilan detayları site içeriği ile listelenmektedir. Çorum Ulukavak merkez mahallesi konum bilgilerinin doğrulanması gereklidir.</p></body></html>');
 await scheduledRun(env,{presenceOnly:true});
 assert.equal(db.raw.prepare("SELECT active FROM listings WHERE id='129070'").get().active,0);
 assert.equal(db.raw.prepare("SELECT status FROM listing_presence WHERE listing_id='129070'").get().status,'gone');
 assert.equal((await api(env,'/api/listings')).items.length,0);
});
test('Doğrulama yoksa API ilanı göstermez, 404 sonrası devreden çıkar',async t=>{const db=new DB(),env=await insert(db),old=globalThis.fetch;globalThis.fetch=async()=>new Response('gone',{status:404});t.after(()=>globalThis.fetch=old);assert.equal((await api(env,'/api/listings')).items.length,0);await scheduledRun(env,{presenceOnly:true});assert.equal(db.raw.prepare("SELECT active FROM listings WHERE id='129070'").get().active,0);assert.equal((await api(env,'/api/listings')).items.length,0);assert.equal((await api(env,'/api/activity')).items[0].event_type,'removed')});
test('Doğru 200 yanıtı sonrası ilan aktif hale gelir',async t=>{const db=new DB(),env=await insert(db),old=globalThis.fetch;globalThis.fetch=async()=>new Response(doc('129070'));t.after(()=>globalThis.fetch=old);await scheduledRun(env,{presenceOnly:true});assert.equal((await api(env,'/api/status')).verified,1);assert.equal((await api(env,'/api/listings')).items[0].id,'129070')});
test('503 kaynak arızası silme sebebi değildir',async t=>{const db=new DB(),env=await insert(db),old=globalThis.fetch;globalThis.fetch=async()=>new Response('Error',{status:503});t.after(()=>globalThis.fetch=old);await scheduledRun(env,{presenceOnly:true});assert.equal(db.raw.prepare("SELECT active FROM listings WHERE id='129070'").get().active,1);assert.equal((await api(env,'/api/listings')).items.length,0)});
test('Arşivden tekrar dönen ilan kontrol edilip yeniden görünür',async t=>{const db=new DB(),env=await insert(db),old=globalThis.fetch;let gone=true;globalThis.fetch=async()=>gone?new Response('',{status:404}):new Response(doc('129070'));t.after(()=>globalThis.fetch=old);await scheduledRun(env,{presenceOnly:true});db.raw.prepare("UPDATE listing_presence SET checked_at='2026-01-01T00:00:00Z' WHERE listing_id='129070'").run();gone=false;await scheduledRun(env,{presenceOnly:true});assert.equal((await api(env,'/api/status')).verified,1)});
test('6 saatlik doğrulama süresi geçince API listelemez',async t=>{const db=new DB(),env=await insert(db),old=globalThis.fetch;globalThis.fetch=async()=>new Response(doc('129070'));t.after(()=>globalThis.fetch=old);await scheduledRun(env,{presenceOnly:true});db.raw.prepare("UPDATE listing_presence SET good_at='2026-01-01T00:00:00Z'").run();assert.equal((await api(env,'/api/listings')).items.length,0)});
test('Harita API kapatıldı ve hatalı domain kabul edilmiyor',async()=>{const db=new DB(),env=await insert(db);assert.equal((await worker.fetch(new Request('https://test.local/api/map/status'),env)).status,410);const r=await worker.fetch(new Request('https://test.local/api/admin/import',{method:'POST',headers:{authorization:'Bearer secret','content-type':'application/json'},body:JSON.stringify({listings:[{id:'99999',title:'Bad',category:'Konut',url:'https://evil.test/99999/'}]})}),env);assert.equal((await r.json()).imported,0)});
test('Geçersiz derin sayfa başa döner ve ilanı silmez',async t=>{const db=new DB(),env=await insert(db),old=globalThis.fetch;db.raw.exec("INSERT INTO crawl_state(category,path,next_page,last_attempt) VALUES('Konut','/kategori/konut/7/',59,'2026-01-01T00:00:00Z')");globalThis.fetch=async()=>new Response('<html><body>60 ilan bulundu</body></html>');t.after(()=>globalThis.fetch=old);let run=await scheduledRun(env,{listingOnly:true});assert.ok(run.pages.some(x=>x.restart));assert.equal(db.raw.prepare("SELECT next_page FROM crawl_state WHERE category='Konut'").get().next_page,1);assert.equal(db.raw.prepare("SELECT active FROM listings WHERE id='129070'").get().active,1)});
test('Tek satırdan yüzlerce hatalı sayfa üretilmez',()=>{const src='<p>600 ilan bulundu</p><table><tr><td>Daire</td><td><a href="/a/129070/">Güvenay Çorum Satılık Daire</a></td><td>150</td><td>3+1</td><td>3.500.000</td><td>10.10.2026</td></tr></table>';const p=parseCategoryHtml(src,'Konut');assert.ok(p.pages<=50)});
test('Çorum lokasyon beyni çoklu semt ve fiyat sorgusunu çözer',()=>{const src=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),a=src.indexOf("(function(global){'use strict';"),b=src.indexOf('})(window);',a);const ctx={window:{},console};vm.runInNewContext(src.slice(a,b+'})(window);'.length),ctx);const core=ctx.window.GuvenaySearchCore;const cfg={region_aliases:{'çepni':['çepni'],'ulukavak':['ulukavak']},location_relation_weights:{}};const xs=[{id:'1',title:'Satılık Daire Çepni',property_type:'Daire',status:'Satılık',location:'Çepni',price:5e6},{id:'2',title:'Satılık Daire Ulukavak',property_type:'Daire',status:'Satılık',location:'Ulukavak',price:4e6},{id:'3',title:'Satılık Daire Kale',property_type:'Daire',status:'Satılık',location:'Kale',price:4e6}];const out=core.search(xs,'çepni veya ulukavak 9 milyona kadar satılık daire',cfg,{nearThreshold:0});assert.equal(out.parsed.anyRegion,true);assert.equal(out.exact.length,2)});
test('Yeni sağlık ekranı doğrulanmamış ilanları ve kategori hatalarını açık gösterir',async()=>{
 const db=new DB(),env=await insert(db);
 db.raw.exec("INSERT INTO crawl_state(category,path,next_page,last_error,last_attempt) VALUES ('Konut','/kategori/konut/7/',4,'Kaynak erişim engeli','2026-12-01T00:00:00Z')");
 const health=await api(env,'/api/health');
 assert.equal(health.ok,true);
 assert.equal(health.verified,0);
 assert.equal(health.pendingVerification,1);
 assert.equal(health.health,'attention');
 assert.equal(health.categoryErrors[0].category,'Konut');
 assert.equal(health.unverifiedSample[0].id,'129070');
});
test('Bir kategori taraması hata verse bile farklı kategoriye devam edilir',async t=>{
 const db=new DB(),env=await insert(db),old=globalThis.fetch;
 globalThis.fetch=async()=>new Response('<html><body>İlan bilgisi bulunamadı</body></html>');
 t.after(()=>globalThis.fetch=old);
 const result=await scheduledRun(env,{listingOnly:true});
 assert.equal(result.pages.length,2);
 assert.notEqual(result.pages[0].category,result.pages[1].category);
 assert.equal(db.raw.prepare("SELECT active FROM listings WHERE id='129070'").get().active,1);
});

const categoryDoc=(id='129071')=>`<html><body>20 ilan bulundu<table><tr><td>Daire</td><td><a href="/guvenay-corum-cepni-satilik-daire/${id}/">Güvenay Çorum Çepni Satılık 3+1 Daire</a></td><td>150</td><td>3+1</td><td>3.500.000</td><td>20.12.2026</td><td>Çorum Merkez Çepni Mah.</td></tr><tr><td>Daire</td><td><a href="/guvenay-corum-ulukavak-satilik-daire/129072/">Güvenay Çorum Ulukavak Satılık Daire</a></td><td>120</td><td>2+1</td><td>2.500.000</td><td>20.12.2026</td><td>Çorum Merkez Ulukavak Mah.</td></tr><tr><td>Daire</td><td><a href="/guvenay-corum-kale-satilik-daire/129073/">Güvenay Çorum Kale Satılık Daire</a></td><td>110</td><td>2+1</td><td>2.400.000</td><td>20.12.2026</td><td>Çorum Merkez Kale Mah.</td></tr></table></body></html>`;

test('İlk sayfa güncel tarama derin imleci sıfırlamadan ilanı kaydeder',async t=>{
 const db=new DB(),env=await insert(db),old=globalThis.fetch;
 db.raw.exec("INSERT INTO crawl_state(category,path,next_page,last_attempt,last_success) VALUES('Konut','/kategori/konut/7/',31,'2026-12-23T00:00:00Z','2026-12-23T00:00:00Z')");
 db.raw.exec("UPDATE crawl_state SET retry_after='2099-01-01T00:00:00Z' WHERE category='Konut'");
 globalThis.fetch=async ()=>new Response(categoryDoc());t.after(()=>globalThis.fetch=old);
 const results=await scheduledRun(env,{listingOnly:true});
 assert.ok(results.pages.some(x=>x.headOnly&&x.page===1));
 assert.equal(db.raw.prepare("SELECT next_page FROM crawl_state WHERE category='Konut'").get().next_page,31);
 assert.ok(db.raw.prepare('SELECT COUNT(*) n FROM listings').get().n>=4);
 assert.equal(db.raw.prepare("SELECT value FROM metadata WHERE key='head_scan_Arsa - Arazi'").get()?.value!==undefined,true);
});

test('İlk sayfa taraması hata alsa da sonraki çalışmada diğer kategori seçilir',async t=>{
 const db=new DB(),env=await insert(db),old=globalThis.fetch;
 globalThis.fetch=async()=>new Response('Source failed',{status:503});t.after(()=>globalThis.fetch=old);
 const one=await scheduledRun(env,{listingOnly:true});
 const two=await scheduledRun(env,{listingOnly:true});
 const first=one.pages.find(x=>x.headOnly)?.category;
 const second=two.pages.find(x=>x.headOnly)?.category;
 assert.ok(first);assert.ok(second);assert.notEqual(first,second);
 assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM listings").get().n,1);
});

test('Derin taramada geçici kaynak hatası imleci başa döndürmez',async t=>{
 const db=new DB(),env=await insert(db),old=globalThis.fetch;
 db.raw.exec("INSERT INTO crawl_state(category,path,next_page,last_attempt) VALUES('Konut','/kategori/konut/7/',25,'2026-01-01T00:00:00Z')");
 globalThis.fetch=async()=>new Response('Busy',{status:503});t.after(()=>globalThis.fetch=old);
 const run=await scheduledRun(env,{listingOnly:true});
 assert.ok(run.pages.some(x=>x.category==='Konut'&&x.page===25&&x.restart===false));
 assert.equal(db.raw.prepare("SELECT next_page FROM crawl_state WHERE category='Konut'").get().next_page,25);
 assert.equal(db.raw.prepare("SELECT active FROM listings WHERE id='129070'").get().active,1);
});

test('Dakikalık doğrulama ve beş dakikalık kategori taraması birbirinden ayrılır',async t=>{
 const db=new DB(),env=await insert(db),old=globalThis.fetch;
 const calls=[];globalThis.fetch=async u=>{calls.push(String(u));return String(u).includes('/kategori/')?new Response(categoryDoc()):new Response(doc('129070'))};t.after(()=>globalThis.fetch=old);
 const ctx={promises:[],waitUntil(p){this.promises.push(p)}};
 await worker.scheduled({cron:'* * * * *'},env,ctx);await Promise.all(ctx.promises);
 assert.ok(calls.some(u=>u.includes('/129070/')));assert.equal(calls.some(u=>u.includes('/kategori/')),false);
 calls.length=0;ctx.promises=[];
 await worker.scheduled({cron:'*/5 * * * *'},env,ctx);await Promise.all(ctx.promises);
 assert.ok(calls.some(u=>u.includes('/kategori/')));assert.equal(calls.some(u=>u.includes('/129070/')),false);
 assert.equal((await api(env,'/api/status')).release,'15.6.2');
});

test('Derin sayfa 1 hatası, ilk sayfa rotasyonunu kilitlemez',async t=>{
 const db=new DB(),env=await insert(db),old=globalThis.fetch;
 globalThis.fetch=async()=>new Response('Ulaşım hatası',{status:503});t.after(()=>globalThis.fetch=old);
 const first=await scheduledRun(env,{listingOnly:true});
 const second=await scheduledRun(env,{listingOnly:true});
 const a=db.raw.prepare("SELECT key,value FROM metadata WHERE key LIKE 'head_attempt_%' ORDER BY key").all();
 assert.ok(first.pages.length>=1);assert.ok(second.pages.length>=1);
 assert.ok(a.length>=2);
});

test('Sağlık API ilk sayfa hata kaydını ve derin hata kaydını ayrı verir',async()=>{
 const db=new DB(),env=await insert(db);
 db.raw.prepare("INSERT INTO metadata(key,value) VALUES('head_error_Konut','2026-12-25 | Kaynak HTTP 503')").run();
 const status=await api(env,'/api/health');
 assert.equal(status.health,'attention');
 assert.equal(status.headErrors.length,1);
 assert.equal(status.headErrors[0].category,'Konut');
});

test('Yabancı filtre bağlantısındaki p=500, gerçek sayfa sayısını 500 yapmaz',()=>{
 const html=categoryDoc().replace('</body>', '<a href="?p=500">Yan menü filtresi</a><a href="?p=7">7</a></body>').replace('20 ilan bulundu','600 ilan bulundu');
 const parsed=parseCategoryHtml(html,'Konut');
 assert.equal(parsed.items.length,3);
 assert.equal(parsed.expected,600);
 assert.equal(parsed.pages,50);
});

// Regression: observed 01.01.2027 in Kat Karşılığı Arsa, 12 + 6 items.
test('Kısa son sayfa kategori sayısını şişirmez',()=>{
 const rows=Array.from({length:6},(_,i)=>`<tr><td>Arsa</td><td><a href="/guvenay-kat-karsiligi-arsa/${95020+i}/">Güvenay Çorum Kat Karşılığı Arsa</a></td><td>500</td><td>01.01.2027</td></tr>`).join('');
 const html=`<p>18 ilan bulundu</p><table>${rows}</table><a href="?p=1&amp;id=66&amp;sorting=date-desc">1</a><a href="?sorting=price-desc&amp;id=66&amp;p=2">Fiyat</a><a href="?p=500">Filtre</a>`;
 const parsed=parseCategoryHtml(html,'Kat Karşılığı Arsa');
 assert.equal(parsed.items.length,6);assert.equal(parsed.expected,18);assert.equal(parsed.pageSize,12);assert.equal(parsed.pages,2);
});
