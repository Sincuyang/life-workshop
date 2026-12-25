param([string]$Url = "http://127.0.0.1:5173/timeline", [string]$EdgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", [switch]$CaptureArtifacts)
$ErrorActionPreference = "Stop"
$port = 9368
$profile = Join-Path ([IO.Path]::GetTempPath()) ("life-workshop-fixed-cards-" + [Guid]::NewGuid().ToString("N"))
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

  $fixed=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=120)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(50)}return null};for(let i=0;i<140&&document.querySelectorAll("[data-event-card]").length!==6;i++)await sleep(50);const toggle=document.querySelector("[data-fixed-cards-toggle]"),world=document.querySelector("[data-timeline-viewport]").firstElementChild,read=()=>{const m=new DOMMatrix(world.style.transform),vr=document.querySelector("[data-timeline-viewport]").getBoundingClientRect(),axisY=vr.top+m.f+720*m.a;return Object.fromEntries([...document.querySelectorAll("[data-event-card]")].map(card=>{const r=card.getBoundingClientRect();return[card.dataset.eventCard,{x:r.left,y:r.top-axisY,w:r.width,h:r.height}]}))};const initial=read(),zoom0=new DOMMatrix(world.style.transform).a,samples=[];for(let i=0;i<6;i++){const z=new DOMMatrix(world.style.transform).a;document.querySelector('button[title="放大"]').click();await wait(()=>new DOMMatrix(world.style.transform).a!==z);await sleep(100);samples.push(read())}const vr=document.querySelector("[data-timeline-viewport]").getBoundingClientRect(),connector=document.querySelector('[data-event-connector="evt_depart"]').getBoundingClientRect(),selectedInsideAll=samples.every(s=>{const c=s.evt_depart;return c.x>=vr.left&&c.x+c.w<=vr.right}),connectorVisible=connector.right>vr.left&&connector.left<vr.right&&connector.bottom>vr.top&&connector.top<vr.bottom;return{pressed:toggle.getAttribute("aria-pressed"),initial,samples,zoom0,zoom1:new DOMMatrix(world.style.transform).a,selectedInsideAll,connectorVisible};
})()
'@
  $maxSizeDelta=0;$maxVerticalDelta=0;$maxHorizontalMovement=0
  foreach($sample in $fixed.samples){foreach($eventKey in $fixed.initial.PSObject.Properties.Name){$a=$fixed.initial.$eventKey;$b=$sample.$eventKey;$maxSizeDelta=[Math]::Max($maxSizeDelta,[Math]::Abs($a.w-$b.w));$maxSizeDelta=[Math]::Max($maxSizeDelta,[Math]::Abs($a.h-$b.h));$maxVerticalDelta=[Math]::Max($maxVerticalDelta,[Math]::Abs($a.y-$b.y));$maxHorizontalMovement=[Math]::Max($maxHorizontalMovement,[Math]::Abs($a.x-$b.x))}}
  Assert-True ($fixed.pressed -eq "true" -and $fixed.zoom1 -gt $fixed.zoom0 * 10 -and $maxSizeDelta -lt 0.8 -and $maxVerticalDelta -lt 0.8 -and $maxHorizontalMovement -gt 10 -and [bool]$fixed.selectedInsideAll -and [bool]$fixed.connectorVisible) "固定卡片默认开启：连续放大后卡片大小及轴间距不变，左右随所属时间段移动，选中卡片与连接线继续留在视野内"
  if($CaptureArtifacts){SaveScreenshot "timeline-fixed-cards-zoomed.png"}

  $wheel=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const vp=document.querySelector("[data-timeline-viewport]"),world=vp.firstElementChild,read=()=>{const m=new DOMMatrix(world.style.transform),vr=vp.getBoundingClientRect(),axisY=vr.top+m.f+720*m.a;return Object.fromEntries([...document.querySelectorAll("[data-event-card]")].map(card=>{const r=card.getBoundingClientRect();return[card.dataset.eventCard,{x:r.left,y:r.top-axisY,w:r.width,h:r.height}]}))},before=read(),z=new DOMMatrix(world.style.transform).a,vr=vp.getBoundingClientRect();vp.dispatchEvent(new WheelEvent("wheel",{bubbles:true,cancelable:true,clientX:vr.left+vr.width*.7,clientY:vr.top+vr.height*.3,deltaY:-900}));for(let i=0;i<60&&new DOMMatrix(world.style.transform).a===z;i++)await sleep(50);await sleep(260);return{before,after:read(),zoomChanged:new DOMMatrix(world.style.transform).a!==z};
})()
'@
  $wheelSizeDelta=0;$wheelVerticalDelta=0;$wheelHorizontalMovement=0
  foreach($eventKey in $wheel.before.PSObject.Properties.Name){$a=$wheel.before.$eventKey;$b=$wheel.after.$eventKey;$wheelSizeDelta=[Math]::Max($wheelSizeDelta,[Math]::Abs($a.w-$b.w));$wheelSizeDelta=[Math]::Max($wheelSizeDelta,[Math]::Abs($a.h-$b.h));$wheelVerticalDelta=[Math]::Max($wheelVerticalDelta,[Math]::Abs($a.y-$b.y));$wheelHorizontalMovement=[Math]::Max($wheelHorizontalMovement,[Math]::Abs($a.x-$b.x))}
  Assert-True ([bool]$wheel.zoomChanged -and $wheelSizeDelta -lt 0.8 -and $wheelVerticalDelta -lt 0.8 -and $wheelHorizontalMovement -gt 2) "固定模式下使用滚轮缩放，卡片大小及与时间轴的上下间距不变，左右位置跟随时间轴"

  $drag=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const card=document.querySelector('[data-event-card="evt_depart"]'),r=card.getBoundingClientRect();card.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,button:0,pointerId:301,clientX:r.left+30,clientY:r.top+25}));window.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,pointerId:301,clientX:r.left+30,clientY:r.top+25}));await sleep(100);const handle=card.querySelector('button[aria-label="同时调整宽高"]'),hr=handle.getBoundingClientRect(),before=card.getBoundingClientRect();handle.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,button:0,pointerId:302,clientX:hr.left+2,clientY:hr.top+2}));window.dispatchEvent(new PointerEvent("pointermove",{bubbles:true,pointerId:302,clientX:hr.left+32,clientY:hr.top+20}));window.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,pointerId:302,clientX:hr.left+32,clientY:hr.top+20}));await sleep(180);const after=card.getBoundingClientRect();return{ow:before.width,oh:before.height,nw:after.width,nh:after.height};
})()
'@
  Assert-True ([Math]::Abs(($drag.nw - $drag.ow) - 30) -lt 2 -and [Math]::Abs(($drag.nh - $drag.oh) - 18) -lt 2) "固定模式下拖动卡片手柄调整尺寸，屏幕中的宽高变化与指针移动一致"

  $disabled=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const vp=document.querySelector("[data-timeline-viewport]"),world=vp.firstElementChild,toggle=document.querySelector("[data-fixed-cards-toggle]"),read=()=>{const m=new DOMMatrix(world.style.transform),vr=vp.getBoundingClientRect(),axisY=vr.top+m.f+720*m.a;return Object.fromEntries([...document.querySelectorAll("[data-event-card]")].map(card=>{const r=card.getBoundingClientRect();return[card.dataset.eventCard,{x:r.left,y:r.top-axisY,w:r.width,h:r.height}]}))};toggle.click();await sleep(120);const canvasMode=read(),z=new DOMMatrix(world.style.transform).a;document.querySelector('button[title="放大"]').click();for(let i=0;i<80&&new DOMMatrix(world.style.transform).a===z;i++)await sleep(50);await sleep(150);return{pressed:toggle.getAttribute("aria-pressed"),canvasMode,zoomed:read()};
})()
'@
  $disabledDelta=0
  foreach($eventKey in $disabled.canvasMode.PSObject.Properties.Name){$a=$disabled.canvasMode.$eventKey;$b=$disabled.zoomed.$eventKey;foreach($key in @("x","y","w","h")){$disabledDelta=[Math]::Max($disabledDelta,[Math]::Abs($a.$key-$b.$key))}}
  Assert-True ($disabled.pressed -eq "false" -and $disabledDelta -gt 2) "关闭固定卡片开关后恢复原画布模式，卡片会随缩放改变位置或大小"

  Eval "location.reload();true"|Out-Null
  $offReload=Eval @'
(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<140&&document.querySelectorAll("[data-event-card]").length!==6;i++)await sleep(50);return{ pressed:document.querySelector("[data-fixed-cards-toggle]").getAttribute("aria-pressed"),cards:document.querySelectorAll("[data-event-card]").length }})()
'@
  Assert-True ($offReload.pressed -eq "false" -and $offReload.cards -eq 6) "固定卡片开关状态保存到本地，刷新后继续保持关闭"

  $onReload=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const vp=document.querySelector("[data-timeline-viewport]"),world=vp.firstElementChild,toggle=document.querySelector("[data-fixed-cards-toggle]"),read=()=>{const m=new DOMMatrix(world.style.transform),vr=vp.getBoundingClientRect(),axisY=vr.top+m.f+720*m.a;return Object.fromEntries([...document.querySelectorAll("[data-event-card]")].map(card=>{const r=card.getBoundingClientRect();return[card.dataset.eventCard,{x:r.left,y:r.top-axisY,w:r.width,h:r.height}]}))};toggle.click();await sleep(160);return{pressed:toggle.getAttribute("aria-pressed"),before:read()};
})()
'@
  Eval "location.reload();true"|Out-Null
  $onPersisted=Eval @'
(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<140&&document.querySelectorAll("[data-event-card]").length!==6;i++)await sleep(50);const vp=document.querySelector("[data-timeline-viewport]"),world=vp.firstElementChild,toggle=document.querySelector("[data-fixed-cards-toggle]"),read=()=>{const m=new DOMMatrix(world.style.transform),vr=vp.getBoundingClientRect(),axisY=vr.top+m.f+720*m.a;return Object.fromEntries([...document.querySelectorAll("[data-event-card]")].map(card=>{const r=card.getBoundingClientRect();return[card.dataset.eventCard,{x:r.left,y:r.top-axisY,w:r.width,h:r.height}]}))};return{pressed:toggle.getAttribute("aria-pressed"),after:read()}})()
'@
  $reloadDelta=0
  foreach($eventKey in $onReload.before.PSObject.Properties.Name){$a=$onReload.before.$eventKey;$b=$onPersisted.after.$eventKey;foreach($key in @("x","y","w","h")){$reloadDelta=[Math]::Max($reloadDelta,[Math]::Abs($a.$key-$b.$key))}}
  Assert-True ($onPersisted.pressed -eq "true" -and $reloadDelta -lt 1.2) "重新开启并刷新后恢复固定卡片默认模式，缩放后的卡片位置与大小继续保留"

  $created=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=140)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(50)}return null};const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,v);el.dispatchEvent(new Event("input",{bubbles:true}))},coords=await import("/src/features/timeline/coords.ts"),tints=await import("/src/features/timeline/cardTints.ts");[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="新建事件").click();const dialog=await wait(()=>document.querySelector('[role="dialog"]'));await sleep(120);const date=dialog.querySelector('input[type="date"]').value;set(dialog.querySelector('input[placeholder*="独立旅行"]'),"高倍缩放新增验证");dialog.querySelector("form").requestSubmit();const card=await wait(()=>[...document.querySelectorAll("[data-event-card]")].find(c=>c.textContent.includes("高倍缩放新增验证")));await sleep(180);const vp=document.querySelector("[data-timeline-viewport]"),vr=vp.getBoundingClientRect(),m=new DOMMatrix(vp.firstElementChild.style.transform),axisY=vr.top+m.f+720*m.a,nodeX=vr.left+m.e+coords.dateToAxisX(date)*m.a,r=card.getBoundingClientRect(),above=r.bottom<=axisY,db=await new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)}),record=await new Promise((res,rej)=>{const q=db.transaction("events").objectStore("events").get(card.dataset.eventCard);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)}),background=getComputedStyle(card).backgroundColor,channels=(background.match(/\d+/g)||[]).slice(0,3).map(Number),colorful=Math.max(...channels)-Math.min(...channels)>=8&&Math.min(...channels)>=170;return{date,id:record.id,tint:record.cardTint,tintValid:tints.cardTintPalette.includes(record.cardTint),background,colorful,gap:above?axisY-r.bottom:r.top-axisY,centerDelta:Math.abs(r.left+r.width/2-nodeX),inside:r.left>=vr.left&&r.right<=vr.right&&r.top>=vr.top&&r.bottom<=vr.bottom,above,width:r.width,height:r.height};
})()
'@
  Assert-True ($created.gap -ge 25 -and $created.gap -le 31 -and $created.centerDelta -lt 1.5 -and [bool]$created.inside) "高倍缩放时新增事件会贴近当前时间轴和对应日期节点，不再使用旧世界坐标飞到远处"
  Assert-True ([bool]$created.tintValid -and $created.background -ne "rgb(255, 255, 255)") "每张新增卡片从随机浅色彩色色板获得独立底色，同时保持文字可读"

  Eval "location.reload();true"|Out-Null
  $colorPersisted=Eval @"
(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<140&&!document.querySelector('[data-event-card="$($created.id)"]');i++)await sleep(50);const card=document.querySelector('[data-event-card="$($created.id)"]');return{found:Boolean(card),background:card?getComputedStyle(card).backgroundColor:""}})()
"@
  Assert-True ([bool]$colorPersisted.found -and $colorPersisted.background -eq $created.background) "新增卡片的随机浅色背景保存到事件数据，刷新后颜色保持一致"

  $errors=$script:events | Where-Object { $_.method -eq "Runtime.exceptionThrown" -or ($_.method -eq "Runtime.consoleAPICalled" -and $_.params.type -eq "error") -or ($_.method -eq "Log.entryAdded" -and $_.params.entry.level -eq "error") }
  Assert-True ($errors.Count -eq 0) "固定卡片缩放、拖拽、尺寸调整、模式切换与刷新恢复无控制台错误"
  Write-Host "";Write-Host "Life Workshop fixed cards passed: $passed checks."
} finally {
  if($script:ws){try{$script:ws.Dispose()}catch{}}
  if($process){try{Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue}catch{}}
  if(Test-Path -LiteralPath $profile){Remove-Item -LiteralPath $profile -Recurse -Force -ErrorAction SilentlyContinue}
}
