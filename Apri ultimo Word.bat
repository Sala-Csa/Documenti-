@echo off
rem Apre l'ultimo file Word (.docx) arrivato nella cartella Download
powershell -NoProfile -Command "$d=(New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path; $f=Get-ChildItem -LiteralPath $d -Filter *.docx -File -Recurse -Depth 1 | Where-Object { $_.Name -notlike '~$*' } | Sort-Object @{e={[Math]::Max($_.CreationTime.Ticks,$_.LastWriteTime.Ticks)}} -Descending | Select-Object -First 1; if($f){ Invoke-Item -LiteralPath $f.FullName } else { (New-Object -ComObject WScript.Shell).Popup('Nessun file Word nella cartella Download.',0,'Foglio') | Out-Null }"
