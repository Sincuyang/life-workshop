param([string]$Url = "http://127.0.0.1:5173/timeline", [string]$EdgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", [switch]$CaptureArtifacts)
$ErrorActionPreference = "Stop"
$port = 9367
$profile = Join-Path ([IO.Path]::GetTempPath()) ("life-workshop-zoom-" + [Guid]::NewGuid().ToString("N"))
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

  $toolbar=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=120)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(50)}return null};for(let i=0;i<140&&document.querySelectorAll("[data-event-card]").length!==6;i++)await sleep(50);const vp=document.querySelector("[data-timeline-viewport]"),world=vp.firstElementChild,visibleLine=()=>document.querySelector("[data-timeline-axis-visible]"),snapshot=()=>{const vr=vp.getBoundingClientRect(),m=/translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+)\)/.exec(world.style.transform),zoom=+m[3],axis=vr.top+ +m[2]+720*zoom,labels=[...document.querySelectorAll("[data-timeline-scale-overlay] text")].filter(t=>{const r=t.getBoundingClientRect();return r.right>=vr.left&&r.left<=vr.right&&r.bottom>=vr.top&&r.top<=vr.bottom&&/\d/.test(t.textContent)}).map(t=>t.textContent);return{zoom,axis,top:vr.top,bottom:vr.bottom,labels,mode:document.querySelector('svg[viewBox="0 0 3400 1500"]').dataset.scaleMode,strokePx:Number(visibleLine().getAttribute("stroke-width"))*zoom,zIndex:Number(getComputedStyle(document.querySelector("[data-timeline-scale-overlay]")).zIndex)}};const samples=[];for(let i=0;i<9;i++){const before=snapshot().zoom;document.querySelector('button[title="放大"]').click();await wait(()=>snapshot().zoom!==before);await sleep(60);samples.push(snapshot())}const modes=[...new Set(samples.map(s=>s.mode))];return{samples,modes,last:samples.at(-1)};
})()
'@
  Assert-True ($toolbar.samples.Count -eq 9 -and @($toolbar.samples | Where-Object { $_.labels.Count -lt 1 -or $_.axis -lt ($_.top + 100) -or $_.axis -gt ($_.bottom - 80) -or [Math]::Abs($_.strokePx - 6) -gt 0.2 }).Count -eq 0) "工具栏连续放大九次时，时间轴始终留在视野内，渐变线保持 6 个屏幕像素"
  Assert-True ($toolbar.last.labels.Count -gt 0 -and $toolbar.last.zIndex -ge 28 -and @($toolbar.modes | Where-Object { $_ -in @("year","month","week","day") }).Count -ge 1) "高倍缩放切换到年/月/周/日精度后，顶层刻度数字仍可见且不会被卡片遮挡"
  $appearance=Eval @'
(async()=>{
  const overlay=document.querySelector("[data-timeline-scale-overlay]"),axis=overlay.querySelector("[data-screen-axis]"),axisY=Number(axis.getAttribute("y1")),labels=[...overlay.querySelectorAll("text")],colors=[...new Set([...overlay.querySelectorAll("[data-axis-color]")].map(stop=>stop.getAttribute("stop-color")))],ticks=[...overlay.querySelectorAll("[data-screen-tick]")];
  const labelsAligned=labels.every(label=>Math.abs(Number(label.getAttribute("y"))-axisY)<64);
  const ticksAligned=ticks.every(tick=>{const y1=Number(tick.getAttribute("y1")),y2=Number(tick.getAttribute("y2"));return Math.abs((y1+y2)/2-axisY)<1});
  const zoom=new DOMMatrix(document.querySelector("[data-timeline-viewport]").firstElementChild.style.transform).a,connectors=[...document.querySelectorAll("[data-event-connector]")].map(path=>Number(path.getAttribute("stroke-width"))*zoom);
  return{cycles:Number(overlay.dataset.screenGradientCycles),colors,colorStopCount:overlay.querySelectorAll("[data-axis-color]").length,axisWidth:Number(axis.getAttribute("stroke-width")),axisLength:Number(axis.getAttribute("x2"))-Number(axis.getAttribute("x1")),axisY,aligned:labelsAligned&&ticksAligned,connectors,connectorMin:Math.min(...connectors),connectorMax:Math.max(...connectors)};
})()
'@
  Assert-True ($appearance.cycles -ge 3 -and $appearance.colors.Count -eq 7 -and $appearance.colorStopCount -eq ($appearance.cycles * 7) -and $appearance.axisWidth -eq 6 -and $appearance.axisLength -ge 860 -and [bool]$appearance.aligned) "放大区间会循环生成多段高饱和彩虹渐变，数字、刻度线都与同一条清晰的时间轴中心对齐"
  Assert-True ($appearance.connectors.Count -eq 6 -and $appearance.connectorMin -ge 0.95 -and $appearance.connectorMax -le 1.85) "高倍缩放到月份和日期后，卡片连接线按缩放实时补偿，普通线保持 1px、选中线不超过 1.8px"
  if($CaptureArtifacts){SaveScreenshot "timeline-zoomed-numbers.png"}

  $wheel=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const vp=document.querySelector("[data-timeline-viewport]"),world=vp.firstElementChild,visibleLine=()=>document.querySelector("[data-timeline-axis-visible]"),snapshot=()=>{const vr=vp.getBoundingClientRect(),matrix=new DOMMatrix(world.style.transform),zoom=matrix.a,axis=vr.top+matrix.f+720*zoom,labels=[...document.querySelectorAll("[data-timeline-scale-overlay] text")].filter(t=>{const r=t.getBoundingClientRect();return r.right>=vr.left&&r.left<=vr.right&&r.bottom>=vr.top&&r.top<=vr.bottom&&/\d/.test(t.textContent)}).map(t=>t.textContent);return{zoom,axis,top:vr.top,bottom:vr.bottom,labels,strokePx:Number(visibleLine().getAttribute("stroke-width"))*zoom}};const samples=[];for(const [x,y,delta] of [[vr=>vr.left+70,vr=>vr.top+35,-1300],[vr=>vr.right-50,vr=>vr.bottom-28,-1300],[vr=>vr.left+130,vr=>vr.top+250,-1100],[vr=>vr.right-100,vr=>vr.bottom-130,-900],[vr=>vr.left+70,vr=>vr.top+35,1800],[vr=>vr.right-50,vr=>vr.bottom-28,1800]]){const vr=vp.getBoundingClientRect();vp.dispatchEvent(new WheelEvent("wheel",{bubbles:true,cancelable:true,clientX:x(vr),clientY:y(vr),deltaY:delta}));await sleep(150);samples.push(snapshot())}return samples;
})()
'@
  Assert-True (@($wheel | Where-Object { $_.labels.Count -lt 1 -or $_.axis -lt ($_.top + 95) -or $_.axis -gt ($_.bottom - 80) -or [Math]::Abs($_.strokePx - 6) -gt 0.2 }).Count -eq 0) "鼠标在画布边缘任意位置滚轮放大或缩小时，时间轴刻度数字不会移出视野，线条粗细保持稳定"

  $pinch=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const vp=document.querySelector("[data-timeline-viewport]"),world=vp.firstElementChild,vr=vp.getBoundingClientRect();vp.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,button:0,pointerId:201,pointerType:"touch",clientX:vr.left+100,clientY:vr.top+30}));vp.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,button:0,pointerId:202,pointerType:"touch",clientX:vr.left+220,clientY:vr.top+30}));window.dispatchEvent(new PointerEvent("pointermove",{bubbles:true,pointerId:202,pointerType:"touch",clientX:vr.left+760,clientY:vr.top+30}));await sleep(180);window.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,pointerId:202,pointerType:"touch",clientX:vr.left+760,clientY:vr.top+30}));const matrix=new DOMMatrix(world.style.transform),zoom=matrix.a,axis=vr.top+matrix.f+720*zoom,labels=[...document.querySelectorAll("[data-timeline-scale-overlay] text")].filter(t=>{const r=t.getBoundingClientRect();return r.right>=vr.left&&r.left<=vr.right&&r.bottom>=vr.top&&r.top<=vr.bottom&&/\d/.test(t.textContent)}).length,strokePx=Number(document.querySelector("[data-timeline-axis-visible]").getAttribute("stroke-width"))*zoom;return{zoom,axis,top:vr.top,bottom:vr.bottom,labels,strokePx};
})()
'@
  Assert-True ($pinch.zoom -gt 0 -and $pinch.labels -gt 0 -and $pinch.axis -ge ($pinch.top + 95) -and $pinch.axis -le ($pinch.bottom - 80) -and [Math]::Abs($pinch.strokePx - 6) -lt 0.2) "触屏双指缩放后时间轴和数字仍保留在可见区域，屏幕固定线宽不随捏合改变"

  $located=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms)),vp=document.querySelector("[data-timeline-viewport]"),world=vp.firstElementChild,coords=await import("/src/features/timeline/coords.ts"),read=()=>{const m=new DOMMatrix(world.style.transform);return{zoom:m.a,panX:m.e,panY:m.f}};const start=read();document.querySelector('button[title="回到今天"]').click();await sleep(130);const middle=read();await sleep(420);const end=read(),vr=vp.getBoundingClientRect(),now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`,range=coords.TIME_RANGE,startMs=new Date(range.startYear,0,1).getTime(),endMs=new Date(range.endYear+1,0,1).getTime(),days=(endMs-startMs)/86400000,worldPerDay=(coords.AXIS.endX-coords.AXIS.startX)/days,visibleDays=vr.width/end.zoom/worldPerDay,todayScreen=end.panX+coords.dateToAxisX(today)*end.zoom;vp.dispatchEvent(new WheelEvent("wheel",{bubbles:true,cancelable:true,clientX:vr.left+vr.width/2,clientY:vr.top+vr.height/2,deltaY:-420}));await sleep(180);const afterWheel=read();return{start,middle,end,width:vr.width,height:vr.height,visibleDays,todayRatio:todayScreen/vr.width,axisRatio:(end.panY+coords.AXIS.y*end.zoom)/vr.height,progressed:JSON.stringify(middle)!==JSON.stringify(start)&&JSON.stringify(middle)!==JSON.stringify(end),continued:afterWheel.zoom>end.zoom,labels:document.querySelectorAll("[data-timeline-scale-overlay] text").length};
})()
'@
  Assert-True ([bool]$located.progressed -and $located.visibleDays -gt 350 -and $located.visibleDays -lt 380 -and [Math]::Abs($located.todayRatio - 0.5) -lt 0.02 -and [Math]::Abs($located.axisRatio - 0.5) -lt 0.02 -and $located.labels -gt 0) "回到今天通过平滑动画将今天定位到时间轴正中央，左右各约半年、合计约一年"
  Assert-True ([bool]$located.continued) "定位完成后仍可继续自由缩放和平移，不限制原有浏览操作"

  $orientation=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const clickOrientation=label=>[...document.querySelectorAll("[data-timeline-orientation-control] button")].find(button=>button.textContent.trim()===label).click(),before=Object.fromEntries([...document.querySelectorAll("[data-event-card]")].map(card=>[card.dataset.eventCard,{x:card.dataset.worldX,y:card.dataset.worldY,date:card.dataset.eventDate}])),cameraBefore=document.querySelector("[data-timeline-viewport]").firstElementChild.style.transform;clickOrientation("竖向排列");for(let i=0;i<100&&!document.querySelector("[data-vertical-timeline]");i++)await sleep(40);const days=[...document.querySelectorAll("[data-vertical-day]")].map(day=>day.dataset.verticalDay),verticalCards=document.querySelectorAll("[data-vertical-event]").length,scroller=document.querySelector("[data-vertical-timeline] .overflow-y-auto");scroller.scrollTop=92;scroller.dispatchEvent(new Event("scroll",{bubbles:true}));await sleep(260);clickOrientation("横向排列");for(let i=0;i<100&&!document.querySelector("[data-timeline-viewport]");i++)await sleep(40);const cameraAfter=document.querySelector("[data-timeline-viewport]").firstElementChild.style.transform,after=Object.fromEntries([...document.querySelectorAll("[data-event-card]")].map(card=>[card.dataset.eventCard,{x:card.dataset.worldX,y:card.dataset.worldY,date:card.dataset.eventDate}])),unchanged=JSON.stringify(before)===JSON.stringify(after);clickOrientation("竖向排列");for(let i=0;i<100&&!document.querySelector("[data-vertical-timeline]");i++)await sleep(40);const restoredScroll=document.querySelector("[data-vertical-timeline] .overflow-y-auto").scrollTop;return{days,descending:days.every((day,index)=>index===0||days[index-1]>day),verticalCards,unchanged,sameCamera:(()=>{const a=new DOMMatrix(cameraBefore),b=new DOMMatrix(cameraAfter);return Math.abs(a.a-b.a)<1e-6&&Math.abs(a.e-b.e)<1e-6&&Math.abs(a.f-b.f)<1e-6})(),restoredScroll,stored:await new Promise(res=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>{const g=q.result.transaction("settings").objectStore("settings").get("timelineOrientation");g.onsuccess=()=>res(g.result?.value)}})};
})()
'@
  Assert-True ($orientation.verticalCards -eq 6 -and [bool]$orientation.descending -and [bool]$orientation.unchanged) "竖向时间线按真实日期倒序显示同一批事件，不修改标题、内容、日期或横向画布坐标"
  Assert-True ([Math]::Abs($orientation.restoredScroll - 92) -lt 2 -and $orientation.stored -eq "vertical") "竖向滚动位置与横向相机分别保存，往返方向切换可恢复竖向浏览位置"

  $errors=$script:events | Where-Object { $_.method -eq "Runtime.exceptionThrown" -or ($_.method -eq "Runtime.consoleAPICalled" -and $_.params.type -eq "error") -or ($_.method -eq "Log.entryAdded" -and $_.params.entry.level -eq "error") }
  Assert-True ($errors.Count -eq 0) "缩放数字、自适应刻度与相机约束流程无控制台错误或未捕获异常"
  Write-Host "";Write-Host "Life Workshop zoom visibility passed: $passed checks."
} finally {
  if($script:ws){try{$script:ws.Dispose()}catch{}}
  if($process){try{Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue}catch{}}
  if(Test-Path -LiteralPath $profile){Remove-Item -LiteralPath $profile -Recurse -Force -ErrorAction SilentlyContinue}
}
