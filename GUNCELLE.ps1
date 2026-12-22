$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
function Cmd([string]$exe,[string[]]$params){ & $exe @params; if($LASTEXITCODE -ne 0){ throw "$exe islemi basarisiz oldu (kod $LASTEXITCODE)" } }
try {
 Write-Host 'GUVENAY PRO V15.6 - GUNCEL ILAN DOGRULAMA / HARITASIZ' -ForegroundColor Cyan
 Write-Host 'D1, mevcut ilanlar ve ADMIN_TOKEN korunur; yeni tablo sadece EKLENIR.'
 if(-not (Get-Command npm -ErrorAction SilentlyContinue)){throw 'Node.js kurulu degil.'}
 Cmd 'npm' @('install')
 Cmd 'npm' @('test')
 $yes=(Read-Host 'D1 tablosunu ekleyip V15.6 yayinlamak icin GUNCELLE yazin').Trim()
 if($yes -cne 'GUNCELLE'){Write-Host 'Degisiklik yapilmadi.';exit 0}
 Write-Host 'D1: sadece listing_presence tablosu ve indeksleri olusturuluyor...' -ForegroundColor Yellow
 Cmd 'npx' @('wrangler','d1','execute','guvenay-pro-data','--remote','--file=migrations/0002_presence.sql','--yes')
 Write-Host 'Worker V15.6 yayinlaniyor...' -ForegroundColor Yellow
 Cmd 'npx' @('wrangler','deploy')
 Write-Host 'YAYIN TAMAMLANDI. Kaynak dogrulamalari dakikalik olarak baslayacak.' -ForegroundColor Green
 Write-Host 'Durum: https://guvenay-akilli-ilan.erkanduzgun19.workers.dev/api/status'
 Write-Host 'NOT: İlk ilan dogrulamalari bitene kadar listede az kayit gorunebilir.' -ForegroundColor Yellow
} catch {Write-Host "HATA: $_" -ForegroundColor Red; exit 1}
