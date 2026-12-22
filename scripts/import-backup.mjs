// V14 cihaz yedeğindeki Güvenay ilanlarını D1'e güvenli toplu aktarma.
// Yalnızca ADMIN_TOKEN ile erişilen, herkese kapalı endpoint kullanılır.
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline/promises';
import {stdin as input,stdout as output} from 'node:process';
const [backupPath,host]=process.argv.slice(2);
if(!backupPath||!host){console.error('Kullanım: node scripts/import-backup.mjs "yedek.json" "https://guvenay-akilli-ilan....workers.dev"');process.exit(1)}
const origin=new URL(host);
if(origin.protocol!=='https:')throw new Error('HTTPS adresi gerekli');
const data=JSON.parse(readFileSync(backupPath,'utf8'));
if(data.format!=='guvenay-pro-backup'||!Array.isArray(data.listings))throw new Error('Bu dosya Güvenay PRO V14 yedeği değil');
const rl=createInterface({input,output});
const token=await rl.question('Cloudflare ADMIN_TOKEN (ekranda gizlenmez; yalnızca kendi PC cihazınızda çalıştırın): ');
rl.close();
const rawPins=new Map(Array.isArray(data.pins)?data.pins:[]);
const list=data.listings.filter(x=>x&&/^\d{4,12}$/.test(String(x.id||''))&&x.title&&x.url&&x.category).map(x=>{
 const pin=rawPins.get(String(x.id));
 if(pin?.coord_source==='ilan harita işareti'&&Number.isFinite(Number(pin.lat))&&Number.isFinite(Number(pin.lon)))return {...x,...pin};
 return x;
});
let sent=0;
for(let i=0;i<list.length;i+=60){
 const part=list.slice(i,i+60);
 const r=await fetch(new URL('/api/admin/import',origin),{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({listings:part})});
 const result=await r.json();if(!r.ok||!result.ok)throw new Error('Yükleme durdu: '+(result.error||r.status));
 sent+=result.imported;console.log('Yüklendi:',sent,'/',list.length);
}
console.log('Bitti. Import edilen ilan:',sent);
