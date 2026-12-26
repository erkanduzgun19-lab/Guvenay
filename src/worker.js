import {CATEGORIES,parseCategoryHtml,categoryUrl} from './parser.js';
import {classifyListingDetail} from './presence.js';
const SOURCE='https://www.guvenaygayrimenkul.com.tr';
const CATEGORY_FETCH_TIMEOUT_MS=20000;
const DETAIL_FETCH_TIMEOUT_MS=10000;
const HEADERS={'cache-control':'no-store, no-cache, must-revalidate','content-type':'application/json; charset=utf-8','x-content-type-options':'nosniff'};
const json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:HEADERS});
const err=(m,s=400)=>json({ok:false,error:m},s);
const iso=()=>new Date().toISOString();
const bound=(x,min,max,f)=>Number.isFinite(Number(x))?Math.max(min,Math.min(max,Math.trunc(Number(x)))):f;
const allowed=u=>{try{const x=new URL(u);return x.protocol==='https:'&&x.origin===SOURCE}catch{return false}};
const canonical=x=>({id:String(x.id),category:x.category||'',title:x.title||'',url:x.url||'',status:x.status||'',room:x.room||'',price:x.price==null?null:Math.round(+x.price),m2:x.m2==null?null:+x.m2,location:x.location||'',property_type:x.property_type||'',date:x.date||'',source:'guvenay',lat:x.lat??null,lon:x.lon??null,coord_source:x.coord_source||null,map_status:x.map_status||null});
async function fetchPage(url,{allowGone=false,timeoutMs=DETAIL_FETCH_TIMEOUT_MS}={}){
 if(!allowed(url))throw new Error('İzin verilmeyen URL');
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeoutMs);
 try{
  const r=await fetch(url,{signal:ctrl.signal,redirect:'follow',headers:{Accept:'text/html','Accept-Language':'tr-TR,tr;q=0.9','User-Agent':'Mozilla/5.0 (compatible; GuvenayPortfolioIndexer/1.3)'}});
  // Redirects to unrelated hosts cannot be accepted as authoritative listing data.
  if(r.url&&!allowed(r.url))throw new Error('Kaynak farklı siteye yönlendirdi');
  if((r.status===404||r.status===410)&&allowGone)return {gone:true,status:r.status,url:r.url};
  if(!r.ok)throw new Error('Kaynak HTTP '+r.status);
  const html=await r.text();if(html.length<150)throw new Error('Kaynak sayfası boş');
  return {html,url:r.url,status:r.status,gone:false};
 }catch(e){
  if(ctrl.signal.aborted||e?.name==='AbortError'||/operation was aborted/i.test(String(e?.message||'')))throw new Error('Kaynak zaman aşımı / istek iptali ('+Math.round(timeoutMs/1000)+' sn sınır)');
  throw e;
 }finally{clearTimeout(timer)}
}
async function meta(db,key,val){await db.prepare('INSERT INTO metadata(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key,val).run()}
async function revision(db){await meta(db,'catalog_revision',iso())}
async function ensureState(db){await db.batch(CATEGORIES.map(([category,path])=>db.prepare('INSERT OR IGNORE INTO crawl_state(category,path,next_page,last_attempt) VALUES(?,?,1,?)').bind(category,path,iso())))}
async function upsertListing(db,record,round=1){
 const x=canonical(record);if(!/^\d{4,12}$/.test(x.id)||!allowed(x.url)||!x.title)return false;
 const old=await db.prepare('SELECT price,data,first_seen,changed_at,lat,lon,coord_source,map_status,map_checked_at,active FROM listings WHERE id=?').bind(x.id).first();
 const now=iso(),prev=old?.data?JSON.parse(old.data):null,oldPrice=old?.price??null,newPrice=x.price??null;
 const changed=!!old&&(oldPrice!==newPrice||prev?.title!==x.title||prev?.location!==x.location);
 const merged={...(prev||{}),...x,lat:old?.lat??x.lat,lon:old?.lon??x.lon,coord_source:old?.coord_source??x.coord_source,map_status:old?.map_status??x.map_status,map_checked_at:old?.map_checked_at??null};
 const commands=[];
 if(old&&oldPrice!==newPrice)commands.push(db.prepare('INSERT INTO price_events(listing_id,old_price,new_price,changed_at) VALUES(?,?,?,?)').bind(x.id,oldPrice,newPrice,now));
 if(!old||oldPrice!==newPrice)commands.push(db.prepare('INSERT INTO listing_events(listing_id,event_type,old_price,new_price,occurred_at) VALUES(?,?,?,?,?)').bind(x.id,!old?'new':'price',oldPrice,newPrice,now));
 commands.push(db.prepare(`INSERT INTO listings(id,category,title,url,status,room,price,m2,location,property_type,lat,lon,coord_source,map_status,map_checked_at,active,missing_rounds,seen_round,data,first_seen,last_seen,changed_at)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
 ON CONFLICT(id) DO UPDATE SET category=excluded.category,title=excluded.title,url=excluded.url,status=excluded.status,room=excluded.room,price=excluded.price,m2=excluded.m2,location=excluded.location,property_type=excluded.property_type,data=excluded.data,last_seen=excluded.last_seen,changed_at=excluded.changed_at,missing_rounds=0,seen_round=excluded.seen_round`)
 .bind(x.id,x.category,x.title,x.url,x.status,x.room,x.price,x.m2,x.location,x.property_type,merged.lat,merged.lon,merged.coord_source,merged.map_status,old?.map_checked_at??null,1,0,round,JSON.stringify(merged),old?.first_seen||now,now,changed?now:old?.changed_at||now));
 await db.batch(commands);return true;
}
async function removeListing(db,row){
 const now=iso();await db.batch([
  db.prepare('UPDATE listings SET active=0,changed_at=? WHERE id=? AND active=1').bind(now,row.id),
  db.prepare("INSERT INTO listing_events(listing_id,event_type,old_price,new_price,occurred_at) VALUES(?,'removed',?,?,?)").bind(row.id,row.price??null,null,now)
 ]);await revision(db);
}
async function checkOne(db,row){
 const now=iso();try{
  const response=await fetchPage(row.url,{allowGone:true});
  const verdict=response.gone?{state:'gone',reason:'HTTP '+response.status}:classifyListingDetail(response.html,row.id,response.url);
  if(verdict.state==='gone'){
   if(row.active)await removeListing(db,row);
   await db.prepare(`INSERT INTO listing_presence(listing_id,status,checked_at,reason,http_status) VALUES(?,'gone',?,?,?) ON CONFLICT(listing_id) DO UPDATE SET status='gone',checked_at=excluded.checked_at,reason=excluded.reason,http_status=excluded.http_status`).bind(row.id,now,verdict.reason,response.status).run();
   return {id:row.id,status:'gone'};
  }
  if(verdict.state==='live'){
   const previous=await db.prepare('SELECT data FROM listings WHERE id=?').bind(row.id).first();
   const data=previous?.data?JSON.parse(previous.data):{};
   const commands=[
    db.prepare('UPDATE listings SET active=1,data=?,changed_at=CASE WHEN active=0 THEN ? ELSE changed_at END WHERE id=?').bind(JSON.stringify({...data,verification_status:'live',verified_at:now}),now,row.id),
    db.prepare(`INSERT INTO listing_presence(listing_id,status,checked_at,good_at,reason,http_status) VALUES(?,'live',?,?,?,?) ON CONFLICT(listing_id) DO UPDATE SET status='live',checked_at=excluded.checked_at,good_at=excluded.good_at,reason=excluded.reason,http_status=excluded.http_status`).bind(row.id,now,now,verdict.reason,response.status)
   ];
   if(!row.active)commands.push(db.prepare("INSERT INTO listing_events(listing_id,event_type,old_price,new_price,occurred_at) VALUES(?,'returned',?,?,?)").bind(row.id,row.price??null,row.price??null,now));
   await db.batch(commands);if(!row.active)await revision(db);
   return {id:row.id,status:'live'};
  }
  await db.prepare(`INSERT INTO listing_presence(listing_id,status,checked_at,reason,http_status) VALUES(?,'uncertain',?,?,?) ON CONFLICT(listing_id) DO UPDATE SET checked_at=excluded.checked_at,reason=excluded.reason,http_status=excluded.http_status`).bind(row.id,now,verdict.reason,response.status).run();
  return {id:row.id,status:'uncertain'};
 }catch(e){
  const reason=String(e?.message||e).slice(0,110);
  await db.prepare(`INSERT INTO listing_presence(listing_id,status,checked_at,reason) VALUES(?,'uncertain',?,?) ON CONFLICT(listing_id) DO UPDATE SET checked_at=excluded.checked_at,reason=excluded.reason`).bind(row.id,now,reason).run();
  return {id:row.id,status:'error',reason};
 }
}
async function verifySome(db,limit=15){
 const {results}=await db.prepare(`SELECT l.id,l.url,l.active,l.price FROM listings l LEFT JOIN listing_presence p ON p.listing_id=l.id WHERE l.active=1 ORDER BY CASE WHEN l.id='121780' AND (p.reason IS NULL OR p.reason='İlan numarası doğrulandı') THEN 0 ELSE 1 END,COALESCE(p.checked_at,'') ASC,l.id LIMIT ?`).bind(limit).all();
 const {results:archived}=await db.prepare(`SELECT l.id,l.url,l.active,l.price FROM listings l LEFT JOIN listing_presence p ON p.listing_id=l.id WHERE l.active=0 AND (p.checked_at IS NULL OR p.checked_at<?) ORDER BY COALESCE(p.checked_at,'') ASC LIMIT 1`).bind(new Date(Date.now()-12*3600000).toISOString()).all();
 const checks=[];const rows=[...(results||[]),...(archived||[])];
 for(let i=0;i<rows.length;i+=4)checks.push(...await Promise.all(rows.slice(i,i+4).map(r=>checkOne(db,r))));
 await meta(db,'last_presence_run',iso());return checks;
}
function crawlBackoffMs(reason,page){
 if(/\b429\b|too many requests|rate limit/i.test(reason))return 15*60000;
 if(/zaman aşımı|timeout|aborted/i.test(reason))return 4*60000;
 if(/ayrıştırılamadı|geçerli ilan satırı|boş kategori/i.test(reason))return 8*60000;
 return page>1?5*60000:8*60000;
}
async function crawlOnePage(db,cat,{headOnly=false}={}){
 const page=headOnly?1:Math.max(1,cat.next_page||1),now=iso();
 try{
  const response=await fetchPage(categoryUrl(cat.path,page),{timeoutMs:CATEGORY_FETCH_TIMEOUT_MS});
  const parsed=parseCategoryHtml(response.html,cat.category);
  if(!parsed.items.length)throw new Error('İlan ayrıştırılamadı veya boş kategori');
  if(parsed.expected>36&&parsed.items.length<3)throw new Error('Sayfada yeterli geçerli ilan satırı yok');
  let saved=0;for(const x of parsed.items)if(await upsertListing(db,x,cat.round_number||1))saved++;
  const total=bound(parsed.pages,1,300,1),finished=!headOnly&&page>=total;
  if(headOnly){
   // A head scan discovers new listings without rewinding the deep-pagination cursor.
   await db.prepare('UPDATE crawl_state SET expected_count=? WHERE category=?').bind(parsed.expected||cat.expected_count||0,cat.category).run();
   await meta(db,'head_attempt_'+cat.category,now);
   await meta(db,'head_scan_'+cat.category,now);
   await meta(db,'head_error_'+cat.category,'');
  }else{
   if(finished){
    const seen=await db.prepare('SELECT COUNT(*) n FROM listings WHERE category=? AND seen_round=?').bind(cat.category,cat.round_number||1).first();
    const expected=parsed.expected||cat.expected_count||0;
    if(expected>0&&Number(seen?.n||0)>=expected*.95){
     await db.prepare('UPDATE listings SET missing_rounds=missing_rounds+1 WHERE category=? AND seen_round<? AND active=1').bind(cat.category,cat.round_number||1).run();
     const {results}=await db.prepare('SELECT id,price FROM listings WHERE category=? AND seen_round<? AND missing_rounds>=2 AND active=1 LIMIT 50').bind(cat.category,cat.round_number||1).all();
     for(const x of results||[])await removeListing(db,x);
    }
   }
   await db.prepare('UPDATE crawl_state SET next_page=?,page_count=?,expected_count=?,completed_rounds=completed_rounds+?,round_number=round_number+?,last_attempt=?,last_success=?,last_error=NULL,retry_after=NULL WHERE category=?').bind(finished?1:page+1,total,parsed.expected||cat.expected_count||0,finished?1:0,finished?1:0,now,now,cat.category).run();
  }
  await meta(db,'last_success',now);await revision(db);
  return {category:cat.category,page,saved,next:headOnly?cat.next_page:(finished?1:page+1),complete:finished,headOnly};
 }catch(e){
  const reason=String(e?.message||e).slice(0,180);
  // Reset a stale *structurally invalid* deep cursor, but retry transient network
  // failures at the same page instead of losing hours of pagination progress.
  const invalidPage=/ayrıştırılamadı|geçerli ilan satırı|boş kategori|kaynak sayfası boş/i.test(reason);
  const restart=!headOnly&&page>1&&invalidPage;
  if(headOnly){
   await meta(db,'head_attempt_'+cat.category,now);
   await meta(db,'head_error_'+cat.category,now+' | '+reason);
  }else{
   await db.prepare('UPDATE crawl_state SET next_page=?,last_attempt=?,last_error=?,retry_after=? WHERE category=?').bind(restart?1:page,now,reason,new Date(Date.now()+crawlBackoffMs(reason,page)).toISOString(),cat.category).run();
  }
  return {category:cat.category,page,error:reason,restart,headOnly};
 }
}
export async function scheduledRun(env,{presenceOnly=false,listingOnly=false}={}){
 if(!env.DB)throw new Error('D1 bağlı değil');const db=env.DB;await ensureState(db);
 const pages=[];
 if(!presenceOnly){
  const now=iso();
  // Prioritize the oldest successful DEEP cursor, but run only one sequential
  // deep request per tick to leave time for a fresh first-page scan.
  const cat=await db.prepare("SELECT * FROM crawl_state WHERE retry_after IS NULL OR retry_after<=? ORDER BY COALESCE(last_success,'') ASC,last_attempt ASC LIMIT 1").bind(now).first();
  if(cat)pages.push(await crawlOnePage(db,cat));
  // All six category heads rotate independently of the deep scan. New listings
  // are discoverable even while another category is on page 30 or retrying.
  const head=await db.prepare(`SELECT c.* FROM crawl_state c ORDER BY
   COALESCE((SELECT m.value FROM metadata m WHERE m.key='head_attempt_'||c.category),'') ASC,
   c.category ASC LIMIT 1`).first();
  if(head){
   if(cat&&head.category===cat.category&&Number(cat.next_page||1)===1){
    // A deep page-1 request also counts as a head check. Advance the rotation
    // even when that request fails, preventing one slow category from starving all others.
    const result=pages[0],stamp=iso();
    await meta(db,'head_attempt_'+head.category,stamp);
    if(result?.error)await meta(db,'head_error_'+head.category,stamp+' | '+result.error);
    else {await meta(db,'head_scan_'+head.category,stamp);await meta(db,'head_error_'+head.category,'');}
   }else pages.push(await crawlOnePage(db,head,{headOnly:true}));
  }
 }
 const presence=listingOnly?[]:await verifySome(db,15);
 return {pages,presence};
}
const freshnessHours=6,cutoff=()=>new Date(Date.now()-freshnessHours*3600000).toISOString();
async function status(db){
 const stats=await db.prepare(`SELECT COUNT(*) AS indexed,SUM(CASE WHEN l.active=1 THEN 1 ELSE 0 END) active,SUM(CASE WHEN l.active=1 AND p.status='live' AND p.good_at>=? THEN 1 ELSE 0 END) verified,SUM(CASE WHEN l.active=0 THEN 1 ELSE 0 END) archived FROM listings l LEFT JOIN listing_presence p ON p.listing_id=l.id`).bind(cutoff()).first();
 const {results:categories}=await db.prepare(`SELECT c.category,c.next_page,c.page_count,c.expected_count,c.completed_rounds,c.last_success,c.last_error,c.retry_after,
  (SELECT m.value FROM metadata m WHERE m.key='head_scan_'||c.category) last_head_scan,
  (SELECT m.value FROM metadata m WHERE m.key='head_attempt_'||c.category) last_head_attempt,
  (SELECT m.value FROM metadata m WHERE m.key='head_error_'||c.category) last_head_error
  FROM crawl_state c ORDER BY c.category`).all();
 const get=async k=>(await db.prepare('SELECT value FROM metadata WHERE key=?').bind(k).first())?.value||null;
 return json({ok:true,version:15,release:'15.6.2',mode:'central',count:stats?.verified||0,indexed:stats?.indexed||0,active:stats?.active||0,verified:stats?.verified||0,archived:stats?.archived||0,pendingVerification:Math.max(0,(stats?.active||0)-(stats?.verified||0)),freshnessHours,lastUpdated:await get('last_success'),lastPresenceRun:await get('last_presence_run'),catalogRevision:await get('catalog_revision'),authoritative:categories?.length===CATEGORIES.length&&categories.every(c=>c.completed_rounds>=2),categories:categories||[]});
}
async function healthApi(db){
 const stats=await db.prepare(`SELECT COUNT(*) AS indexed_count,
  SUM(CASE WHEN l.active=1 THEN 1 ELSE 0 END) active,
  SUM(CASE WHEN l.active=1 AND p.status='live' AND p.good_at>=? THEN 1 ELSE 0 END) verified,
  SUM(CASE WHEN l.active=0 THEN 1 ELSE 0 END) archived,
  SUM(CASE WHEN p.status='uncertain' THEN 1 ELSE 0 END) uncertain
  FROM listings l LEFT JOIN listing_presence p ON p.listing_id=l.id`).bind(cutoff()).first();
 const {results:errors}=await db.prepare('SELECT category,next_page,last_success,last_error,retry_after FROM crawl_state WHERE last_error IS NOT NULL ORDER BY category').all();
 const {results:headErrors}=await db.prepare("SELECT substr(key,12) category,value AS detail FROM metadata WHERE key LIKE 'head_error_%' AND value<>'' ORDER BY key").all();
 const last=await db.prepare("SELECT value FROM metadata WHERE key='last_presence_run'").first();
 const {results:unverified}=await db.prepare("SELECT l.id,l.title,l.url,p.status,p.checked_at,p.reason FROM listings l LEFT JOIN listing_presence p ON l.id=p.listing_id WHERE l.active=1 AND (p.status IS NULL OR p.status<>'live' OR p.good_at IS NULL OR p.good_at<?) ORDER BY COALESCE(p.checked_at,'') LIMIT 20").bind(cutoff()).all();
 return json({ok:true,release:'15.6.2',health:!errors?.length&&!headErrors?.length&&Number(stats?.verified)>0?'healthy':'attention',indexed:stats?.indexed_count||0,active:stats?.active||0,verified:stats?.verified||0,archived:stats?.archived||0,uncertain:stats?.uncertain||0,
  pendingVerification:Math.max(0,Number(stats?.active||0)-Number(stats?.verified||0)),
  categoryErrors:errors||[],headErrors:headErrors||[],lastPresenceRun:last?.value||null,unverifiedSample:unverified||[],
  warning:'Kaynak 404/410 veya ilan numarası teyidine dayalı gecikmeli kontrol; anlık kaldırma garantisi yoktur.'});
}
async function listingsApi(db,q){
 const after=String(q.get('after')||'');if(after&&!/^\d{4,12}$/.test(after))return err('Geçersiz sayfa işareti');
 const limit=q.has('limit')?bound(q.get('limit'),1,250,200):200;
 const {results}=await db.prepare(`SELECT l.id,l.data,p.good_at FROM listings l JOIN listing_presence p ON p.listing_id=l.id WHERE l.id>? AND l.active=1 AND p.status='live' AND p.good_at>=? ORDER BY l.id LIMIT ?`).bind(after,cutoff(),limit+1).all();
 const hits=results||[],chunk=hits.slice(0,limit).map(x=>{try{return {...JSON.parse(x.data),inactive:false,verified_at:x.good_at}}catch{return null}}).filter(Boolean);
 return json({ok:true,items:chunk,hasMore:hits.length>limit,next:chunk.length?String(chunk.at(-1).id):after});
}
async function activityApi(db,q){const limit=q.has('limit')?bound(q.get('limit'),1,100,40):40;const {results}=await db.prepare('SELECT e.id,e.listing_id,e.event_type,e.old_price,e.new_price,e.occurred_at,l.title,l.url,l.location FROM listing_events e JOIN listings l ON l.id=e.listing_id ORDER BY e.id DESC LIMIT ?').bind(limit).all();return json({ok:true,items:results||[]})}
export default {
 async fetch(request,env){
  const url=new URL(request.url),p=url.pathname;if(!p.startsWith('/api/'))return env.ASSETS.fetch(request);
  try{
   if(!env.DB)return err('D1 bağlantısı bulunamadı',503);
   if(request.method==='GET'&&p==='/api/status')return status(env.DB);
   if(request.method==='GET'&&p==='/api/health')return healthApi(env.DB);
   if(request.method==='GET'&&p==='/api/listings')return listingsApi(env.DB,url.searchParams);
   if(request.method==='GET'&&p==='/api/activity')return activityApi(env.DB,url.searchParams);
   if(request.method==='GET'&&p==='/api/changes')return listingsApi(env.DB,url.searchParams);
   if(request.method==='GET'&&p==='/api/map/status')return err('Haritalama iptal edildi',410);
   if(request.method==='POST'&&['/api/admin/run','/api/admin/import','/api/admin/verify'].includes(p)){
    if(!env.ADMIN_TOKEN||request.headers.get('authorization')!==`Bearer ${env.ADMIN_TOKEN}`)return err('Yetki gerekli',401);
    if(p==='/api/admin/import'){
     if(Number(request.headers.get('content-length')||0)>1500000)return err('Paket büyük',413);
     const data=await request.json();if(!Array.isArray(data?.listings)||data.listings.length>80)return err('1–80 ilan gerekli');
     let imported=0;for(const x of data.listings)if(x?.category&&await upsertListing(env.DB,x))imported++;
     if(imported)await revision(env.DB);return json({ok:true,imported});
    }
    if(p==='/api/admin/verify')return json({ok:true,presence:await verifySome(env.DB,15)});
    return json({ok:true,run:await scheduledRun(env)});
   }
   return err('API bulunamadı',404);
  }catch(e){console.error('Güvenay Worker',e);return err('API işlemi başarısız: '+String(e?.message||e).slice(0,140),500)}
 },
 async scheduled(event,env,ctx){const listingOnly=String(event?.cron||'').trim()==='*/5 * * * *';ctx.waitUntil(scheduledRun(env,{presenceOnly:!listingOnly,listingOnly}).then(x=>console.log('Güvenay doğrulama',JSON.stringify({pages:x.pages,checked:x.presence.length}))).catch(e=>console.error('Güvenay tarama hatası',e)))}
};
