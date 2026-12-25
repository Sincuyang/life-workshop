param([string]$Url = "http://127.0.0.1:5173/timeline", [string]$EdgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", [switch]$CaptureArtifacts)
$ErrorActionPreference = "Stop"
$port = 9366
$profile = Join-Path ([IO.Path]::GetTempPath()) ("life-workshop-important-modes-" + [Guid]::NewGuid().ToString("N"))
$process = $null; $script:ws = $null; $script:id = 0; $script:events = [Collections.Generic.List[object]]::new(); $passed = 0
function Assert-True { param([bool]$OK,[string]$Message) if(-not $OK){throw "Assertion failed: $Message"};$script:passed++;Write-Host "[PASS] $Message" }
function Cdp {
  param([string]$Method,[hashtable]$Params=@{})
  $script:id++;$rid=$script:id;$json=@{id=$rid;method=$Method;params=$Params}|ConvertTo-Json -Depth 30 -Compress;$bytes=[Text.Encoding]::UTF8.GetBytes($json);$seg=[ArraySegment[byte]]::new($bytes)
  $script:ws.SendAsync($seg,[Net.WebSockets.WebSocketMessageType]::Text,$true,[Threading.CancellationToken]::None).GetAwaiter().GetResult()|Out-Null
  while($true){$ms=[IO.MemoryStream]::new();do{$buf=[byte[]]::new(65536);$r=$script:ws.ReceiveAsync([ArraySegment[byte]]::new($buf),[Threading.CancellationToken]::None).GetAwaiter().GetResult();$ms.Write($buf,0,$r.Count)}while(-not $r.EndOfMessage);$m=([Text.Encoding]::UTF8.GetString($ms.ToArray()))|ConvertFrom-Json -Depth 60;if($m.id -eq $rid){if($m.error){throw "CDP: $($m.error.message)"};return $m.result};if($m.method -in @("Runtime.exceptionThrown","Runtime.consoleAPICalled","Log.entryAdded")){$script:events.Add($m)}}
}
function Eval { param([string]$Code) $r=Cdp "Runtime.evaluate" @{expression=$Code;returnByValue=$true;awaitPromise=$true;userGesture=$true};if($r.exceptionDetails){$d=$r.exceptionDetails.exception.description;if(-not $d){$d=$r.exceptionDetails.text};throw "Browser: $d"};$r.result.value }
function SaveScreenshot { param([string]$Name) $shot=Cdp "Page.captureScreenshot" @{format="png";fromSurface=$true};$path=Join-Path (Split-Path -Parent $PSScriptRoot) "artifacts\$Name";[IO.File]::WriteAllBytes($path,[Convert]::FromBase64String($shot.data));Write-Host "[ARTIFACT] $path" }
try {
  $args=@("--headless=new","--disable-gpu","--no-first-run","--remote-allow-origins=*","--remote-debugging-port=$port","--user-data-dir=$profile","--window-size=1440,960",$Url)
  $process=Start-Process -FilePath $EdgePath -ArgumentList $args -PassThru -WindowStyle Hidden
  $target=$null;for($i=0;$i -lt 50 -and -not $target;$i++){Start-Sleep -Milliseconds 150;try{$targets=Invoke-RestMethod "http://127.0.0.1:$port/json" -TimeoutSec 2;$target=$targets|Where-Object{$_.type -eq "page" -and $_.url -like "$Url*"}|Select-Object -First 1}catch{$target=$null}}
  if(-not $target){throw "Browser target unavailable"};$script:ws=[Net.WebSockets.ClientWebSocket]::new();$script:ws.ConnectAsync([Uri]$target.webSocketDebuggerUrl,[Threading.CancellationToken]::None).GetAwaiter().GetResult()|Out-Null;Cdp "Runtime.enable"|Out-Null;Cdp "Log.enable"|Out-Null;Cdp "Page.bringToFront"|Out-Null

  $default=Eval @'
(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<140&&(document.querySelectorAll("[data-important-card]").length!==9||document.querySelectorAll("[data-event-card]").length!==6);i++)await sleep(60);const rail=document.querySelector('[data-important-layer-toggle="rail"]'),anchored=document.querySelector('[data-important-layer-toggle="anchored"]');return{rail:rail.getAttribute("aria-pressed"),anchored:anchored.getAttribute("aria-pressed"),railLayer:Boolean(document.querySelector("[data-important-layer]")),anchoredLayer:Boolean(document.querySelector("[data-anchored-important-layer]")),count:document.querySelectorAll("[data-important-card]").length}})()
'@
  Assert-True ($default.rail -eq "true" -and $default.anchored -eq "true" -and [bool]$default.railLayer -and [bool]$default.anchoredLayer -and $default.count -eq 9) "默认同时显示顶部关键倒计时和时间轴内同步卡片，两者仍可独立关闭"

  $both=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));await sleep(120);return{rail:document.querySelector('[data-important-layer-toggle="rail"]').getAttribute("aria-pressed"),anchored:document.querySelector('[data-important-layer-toggle="anchored"]').getAttribute("aria-pressed"),railLayer:Boolean(document.querySelector("[data-important-layer]")),anchoredCards:document.querySelectorAll("[data-anchored-important-card]").length,markers:document.querySelectorAll("[data-anchored-marker]").length,railMarkers:document.querySelectorAll("[data-important-marker]").length};
})()
'@
  Assert-True ($both.rail -eq "true" -and $both.anchored -eq "true" -and [bool]$both.railLayer -and $both.anchoredCards -eq 9 -and $both.markers -gt 0 -and $both.railMarkers -eq 0) "两种模式可同时开启：顶部倒计时继续显示，同时九张重要卡片全部悬挂到原时间轴"
  if($CaptureArtifacts){SaveScreenshot "timeline-important-modes.png"}

  $aligned=Eval @'
(async()=>{
  const mod=await import("/src/features/timeline/coords.ts"),layer=document.querySelector("[data-anchored-important-layer]"),vp=document.querySelector("[data-timeline-viewport]"),world=vp.firstElementChild;const measure=id=>{const m=/translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+)\)/.exec(world.style.transform),panX=+m[1],panY=+m[2],zoom=+m[3],vr=vp.getBoundingClientRect(),dot=document.querySelector('[data-anchored-marker="'+id+'"] circle:last-child').getBoundingClientRect(),expectedX=vr.left+panX+mod.dateToAxisX("2026-12-19")*zoom,expectedY=vr.top+panY+mod.AXIS.y*zoom;return{dx:Math.abs(dot.left+dot.width/2-expectedX),dy:Math.abs(dot.top+dot.height/2-expectedY),zoom}};const before=measure("important_kaoyan");document.querySelector('button[title="放大"]').click();await new Promise(r=>setTimeout(r,260));const after=measure("important_kaoyan");return{before,after,changed:after.zoom!==before.zoom,cards:document.querySelectorAll("[data-anchored-important-card]").length};
})()
'@
  Assert-True ($aligned.before.dx -lt 1.2 -and $aligned.before.dy -lt 1.2 -and $aligned.after.dx -lt 1.2 -and $aligned.after.dy -lt 1.2 -and [bool]$aligned.changed) "轴上重要事件的日期节点与原时间轴使用同一时间坐标，缩放后仍准确对齐"

  $zoomedMore=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=100)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(50)}return null};const world=document.querySelector("[data-timeline-viewport]").firstElementChild,before=/scale\(([-\d.]+)\)/.exec(world.style.transform)[1];document.querySelector('button[title="放大"]').click();await wait(()=>/scale\(([-\d.]+)\)/.exec(world.style.transform)[1]!==before);await sleep(120);const cards=[...document.querySelectorAll("[data-anchored-important-card]")],vp=document.querySelector("[data-timeline-viewport]").getBoundingClientRect(),kaoyan=document.querySelector('[data-anchored-important-card="important_kaoyan"]'),rect=kaoyan.getBoundingClientRect(),numbers=cards.map(card=>[...card.querySelectorAll("strong")].at(-1)?.textContent.trim()||"");return{cards:cards.length,numbersPresent:numbers.every(Boolean),kaoyanText:kaoyan.textContent.replace(/\s+/g," "),kaoyanNumber:[...kaoyan.querySelectorAll("strong")].at(-1)?.textContent.trim(),offscreen:kaoyan.dataset.anchorOffscreen,inside:rect.left>=vp.left+11&&rect.top>=vp.top&&rect.right<=vp.right-11&&rect.bottom<=vp.bottom};
})()
'@
  Assert-True ($zoomedMore.cards -ge 8 -and [bool]$zoomedMore.numbersPresent -and $zoomedMore.kaoyanText -match "已过6天" -and $zoomedMore.kaoyanNumber -eq "6" -and [bool]$zoomedMore.inside) "继续放大时可见的倒计时卡片保持数字可见，日期节点与卡片同步缩放"
  if($CaptureArtifacts){SaveScreenshot "timeline-important-zoomed.png"}

  $zoomedDeep=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=100)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(50)}return null};const world=document.querySelector("[data-timeline-viewport]").firstElementChild;for(let i=0;i<6;i++){const before=/scale\(([-\d.]+)\)/.exec(world.style.transform)[1];document.querySelector('button[title="放大"]').click();await wait(()=>/scale\(([-\d.]+)\)/.exec(world.style.transform)[1]!==before);await sleep(80)}const cards=[...document.querySelectorAll("[data-anchored-important-card]")],vp=document.querySelector("[data-timeline-viewport]").getBoundingClientRect(),match=/translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+)\)/.exec(world.style.transform),zoom=+match[3],axisY=vp.top+ +match[2]+720*zoom,svg=document.querySelector('svg[viewBox="0 0 3400 1500"]'),overlay=document.querySelector("[data-timeline-scale-overlay]"),visibleLabels=[...overlay.querySelectorAll("text")].filter(label=>{const r=label.getBoundingClientRect();return r.right>=vp.left&&r.left<=vp.right&&r.bottom>=vp.top&&r.top<=vp.bottom}).map(label=>label.textContent);return{cards:cards.length,mode:document.querySelector("[data-anchored-important-layer]")?.dataset.anchoredMode,numbers:cards.every(card=>Boolean([...card.querySelectorAll("strong")].at(-1)?.textContent.trim())),inside:cards.every(card=>{const r=card.getBoundingClientRect();return r.left>=vp.left+11&&r.top>=vp.top&&r.right<=vp.right-11&&r.bottom<=vp.bottom}),axisY,viewportTop:vp.top,viewportBottom:vp.bottom,scaleMode:svg.dataset.scaleMode,labels:visibleLabels,numericLabels:visibleLabels.filter(text=>/\d/.test(text)).length,zIndex:getComputedStyle(overlay).zIndex};
})()
'@
  Assert-True ($zoomedDeep.cards -ge 1 -and [bool]$zoomedDeep.numbers -and [bool]$zoomedDeep.inside -and $zoomedDeep.axisY -ge $zoomedDeep.viewportTop -and $zoomedDeep.axisY -le $zoomedDeep.viewportBottom -and $zoomedDeep.numericLabels -gt 0 -and [int]$zoomedDeep.zIndex -ge 28) "连续放大后时间轴始终留在视野内，顶层动态年份或日期刻度数字可见，视野内重要卡片数字保持显示"
  if($CaptureArtifacts){SaveScreenshot "timeline-important-zoomed-deep.png"}

  $edited=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=100)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(50)}return null};document.querySelector('[data-anchored-important-card="important_winter"]').click();const dialog=await wait(()=>document.querySelector('[role="dialog"]'));const title=dialog?.querySelector("[data-important-title]")?.value;const railBefore=Boolean(document.querySelector("[data-important-layer]"));document.querySelector('[data-important-layer-toggle="rail"]').click();await wait(()=>!document.querySelector("[data-important-layer]")&&document.querySelector("[data-anchored-important-layer]"));const railOff={rail:document.querySelector('[data-important-layer-toggle="rail"]').getAttribute("aria-pressed"),railLayer:Boolean(document.querySelector("[data-important-layer]")),anchoredLayer:Boolean(document.querySelector("[data-anchored-important-layer]")),cards:document.querySelectorAll("[data-anchored-important-card]").length};return{title,railBefore,railOff};
})()
'@
  Assert-True ($edited.title -eq "2027 寒假" -and [bool]$edited.railBefore -and $edited.railOff.rail -eq "false" -and -not [bool]$edited.railOff.railLayer -and [bool]$edited.railOff.anchoredLayer -and $edited.railOff.cards -eq 9) "点击轴上卡片可打开对应重要事件；关闭顶部倒计时不会关闭或减少轴上卡片"
  Eval @'
(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));const dialog=document.querySelector('[role="dialog"]');if(dialog){[...dialog.querySelectorAll("button")].find(b=>b.textContent.trim()==="关闭")?.click();for(let i=0;i<40&&document.querySelector('[role="dialog"]');i++)await sleep(50)}return true})()
'@|Out-Null

  Eval "location.reload();true"|Out-Null
  $persisted=Eval @'
(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<140&&document.querySelectorAll("[data-anchored-important-card]").length!==9;i++)await sleep(60);return{rail:document.querySelector('[data-important-layer-toggle="rail"]').getAttribute("aria-pressed"),anchored:document.querySelector('[data-important-layer-toggle="anchored"]').getAttribute("aria-pressed"),railLayer:Boolean(document.querySelector("[data-important-layer]")),anchoredLayer:Boolean(document.querySelector("[data-anchored-important-layer]")),cards:document.querySelectorAll("[data-anchored-important-card]").length}})()
'@
  Assert-True ($persisted.rail -eq "false" -and $persisted.anchored -eq "true" -and -not [bool]$persisted.railLayer -and [bool]$persisted.anchoredLayer -and $persisted.cards -eq 9) "刷新后分别恢复两个模式的开关状态与轴上卡片位置"

  $closed=Eval @'
(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));document.querySelector('[data-important-layer-toggle="anchored"]').click();for(let i=0;i<80&&document.querySelector("[data-anchored-important-layer]");i++)await sleep(50);return{rail:document.querySelector('[data-important-layer-toggle="rail"]').getAttribute("aria-pressed"),anchored:document.querySelector('[data-important-layer-toggle="anchored"]').getAttribute("aria-pressed"),railLayer:Boolean(document.querySelector("[data-important-layer]")),anchoredLayer:Boolean(document.querySelector("[data-anchored-important-layer]"))}})()
'@
  Assert-True ($closed.rail -eq "false" -and $closed.anchored -eq "false" -and -not [bool]$closed.railLayer -and -not [bool]$closed.anchoredLayer) "两个模式都关闭后时间线只保留普通事件与原时间轴"

  Eval "location.reload();true"|Out-Null
  $offPersisted=Eval @'
(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<100&&!document.querySelector('[data-important-layer-toggle="anchored"]');i++)await sleep(60);return{rail:document.querySelector('[data-important-layer-toggle="rail"]').getAttribute("aria-pressed"),anchored:document.querySelector('[data-important-layer-toggle="anchored"]').getAttribute("aria-pressed"),railLayer:Boolean(document.querySelector("[data-important-layer]")),anchoredLayer:Boolean(document.querySelector("[data-anchored-important-layer]")),normal:document.querySelectorAll("[data-event-card]").length}})()
'@
  Assert-True ($offPersisted.rail -eq "false" -and $offPersisted.anchored -eq "false" -and -not [bool]$offPersisted.railLayer -and -not [bool]$offPersisted.anchoredLayer -and $offPersisted.normal -eq 6) "关闭状态同样持久化，隐藏重要层不会删除重要事件数据或普通事件"

  $errors=$script:events | Where-Object { $_.method -eq "Runtime.exceptionThrown" -or ($_.method -eq "Runtime.consoleAPICalled" -and $_.params.type -eq "error") -or ($_.method -eq "Log.entryAdded" -and $_.params.entry.level -eq "error") }
  Assert-True ($errors.Count -eq 0) "双模式切换、锚点对齐和刷新恢复流程无控制台错误或未捕获异常"
  Write-Host "";Write-Host "Life Workshop important layer modes passed: $passed checks."
} finally {
  if($script:ws){try{$script:ws.Dispose()}catch{}}
  if($process){try{Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue}catch{}}
  if(Test-Path -LiteralPath $profile){Remove-Item -LiteralPath $profile -Recurse -Force -ErrorAction SilentlyContinue}
}
