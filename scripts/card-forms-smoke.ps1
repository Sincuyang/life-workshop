param([string]$Url = "http://127.0.0.1:5173/timeline", [string]$EdgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", [switch]$CaptureArtifacts)
$ErrorActionPreference = "Stop"
$port = 9364
$profile = Join-Path ([IO.Path]::GetTempPath()) ("life-workshop-card-forms-" + [Guid]::NewGuid().ToString("N"))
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
  if(-not $target){throw "Browser target unavailable"};$script:ws=[Net.WebSockets.ClientWebSocket]::new();$script:ws.ConnectAsync([Uri]$target.webSocketDebuggerUrl,[Threading.CancellationToken]::None).GetAwaiter().GetResult()|Out-Null;Cdp "Runtime.enable"|Out-Null;Cdp "Log.enable"|Out-Null

  $created=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=140)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};const set=(el,v)=>{const proto=el.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,v);el.dispatchEvent(new Event(el.tagName==="SELECT"?"change":"input",{bubbles:true}))};
  const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
  await wait(()=>document.querySelectorAll("[data-event-card]").length===6);
  const initial=[...document.querySelectorAll("[data-event-card]")];
  [...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="新建事件").click();const dialog=await wait(()=>document.querySelector('[role="dialog"]'));
  set(dialog.querySelector('input[placeholder*="独立旅行"]'),"2027 考研初试");set(dialog.querySelector("textarea"),"已经完成报名，接下来按阶段完成复习计划。");set(dialog.querySelector('input[type="date"]'),"2027-01-01");dialog.querySelector('[data-card-content-option="text"]').click();
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#5b83a8"/></svg>',dt=new DataTransfer();dt.items.add(new File([svg],"kaoyan.svg",{type:"image/svg+xml"}));const file=dialog.querySelector('input[type="file"]');file.files=dt.files;file.dispatchEvent(new Event("change",{bubbles:true}));
  await wait(()=>dialog.textContent.includes("已选 1 个"));dialog.querySelector("form").requestSubmit();const card=await wait(()=>[...document.querySelectorAll("[data-event-card]")].find(c=>c.textContent.includes("2027 考研初试")));await sleep(220);
  const db=await open(),event=(await read(db,"events")).find(e=>e.title==="2027 考研初试"),refs=(await read(db,"assetRefs")).filter(r=>r.eventId===event.id);
  return{id:event.id,initial:initial.every(c=>c.dataset.cardContentType==="mixed"&&Boolean(c.querySelector("img"))),type:card.dataset.cardContentType,noImage:!card.querySelector("img"),title:card.textContent.includes("2027 考研初试"),description:card.textContent.includes("接下来按阶段完成复习计划"),stored:event.contentType,cover:event.coverAssetId,refs:refs.length};
})()
'@
  Assert-True ($created.initial) "已有图片事件继续按图文混合形式显示，原有时间线数据保持兼容"
  Assert-True ($created.type -eq "text" -and [bool]$created.noImage -and [bool]$created.title -and [bool]$created.description -and $created.stored -eq "text") "可以创建纯文字事件卡片，无需图片也能完整展示标题与文字记录"
  Assert-True ([bool]$created.cover -and $created.refs -ge 1) "纯文字模式不会删除事件附图；图片仍作为资料保存在事件中"
  if($CaptureArtifacts){SaveScreenshot "timeline-text-card.png"}

  $createdId=$created.id
  $forms=Eval @"
(async()=>{
  const eventId="$createdId";const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=120)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const db=await open(),card=()=>document.querySelector('[data-event-card="'+eventId+'"]');
  document.querySelector('[data-content-type-option="image"]').click();await wait(()=>card()?.dataset.cardContentType==="image"&&card().querySelector("img"));const image={type:card().dataset.cardContentType,image:Boolean(card().querySelector("img")),descriptionHidden:!card().textContent.includes("接下来按阶段完成复习计划"),title:card().textContent.includes("2027 考研初试"),stored:(await read(db,"events")).find(e=>e.id===eventId).contentType};
  document.querySelector('[data-content-type-option="mixed"]').click();await wait(()=>card()?.dataset.cardContentType==="mixed"&&card().querySelector("[data-card-copy]"));const mixed={type:card().dataset.cardContentType,image:Boolean(card().querySelector("img")),description:card().textContent.includes("接下来按阶段完成复习计划"),stored:(await read(db,"events")).find(e=>e.id===eventId).contentType};
  document.querySelector('[data-content-type-option="text"]').click();await wait(()=>card()?.dataset.cardContentType==="text"&&!card().querySelector("img"));
  const scheme=document.querySelector('select[aria-label="展示方案"]');scheme.value="preset_ocean";scheme.dispatchEvent(new Event("change",{bubbles:true}));await sleep(180);const independent={type:card().dataset.cardContentType,noImage:!card().querySelector("img"),theme:document.querySelector('svg[viewBox="0 0 3400 1500"]').dataset.presentationTheme};
  scheme.value="preset_rainbow";scheme.dispatchEvent(new Event("change",{bubbles:true}));await sleep(140);return{image,mixed,independent,refs:(await read(db,"assetRefs")).filter(r=>r.eventId===eventId).length};
})()
"@
  Assert-True ($forms.image.type -eq "image" -and [bool]$forms.image.image -and [bool]$forms.image.descriptionHidden -and [bool]$forms.image.title -and $forms.image.stored -eq "image") "同一事件可切换为图片主导卡片，图片铺满并由标题与日期覆盖显示"
  Assert-True ($forms.mixed.type -eq "mixed" -and [bool]$forms.mixed.image -and [bool]$forms.mixed.description -and $forms.mixed.stored -eq "mixed") "同一事件可切换为图文混合卡片，图片与完整文字区域同时展示"
  Assert-True ($forms.independent.type -eq "text" -and [bool]$forms.independent.noImage -and $forms.independent.theme -eq "ocean" -and $forms.refs -ge 1) "展示方案与卡片内容形式相互独立，切换视觉主题不会改变纯文字模式或删除附图"

  Eval "location.reload();true"|Out-Null
  $persisted=Eval @"
(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<100&&document.querySelectorAll("[data-event-card]").length<7;i++)await sleep(60);const card=[...document.querySelectorAll("[data-event-card]")].find(c=>c.textContent.includes("2027 考研初试"));const db=await new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const event=await new Promise((res,rej)=>{const q=db.transaction("events","readonly").objectStore("events").get("$createdId");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});return{found:Boolean(card),type:card?.dataset.cardContentType,noImage:!card?.querySelector("img"),stored:event?.contentType}})()
"@
  Assert-True ([bool]$persisted.found -and $persisted.type -eq "text" -and [bool]$persisted.noImage -and $persisted.stored -eq "text") "刷新后卡片内容形式、文字与隐藏的图片引用完整恢复"

  $errors=$script:events | Where-Object { $_.method -eq "Runtime.exceptionThrown" -or ($_.method -eq "Runtime.consoleAPICalled" -and $_.params.type -eq "error") -or ($_.method -eq "Log.entryAdded" -and $_.params.entry.level -eq "error") }
  Assert-True ($errors.Count -eq 0) "卡片形式交互流程无控制台错误或未捕获异常"
  Write-Host "";Write-Host "Life Workshop card forms passed: $passed checks."
} finally {
  if($script:ws){try{$script:ws.Dispose()}catch{}}
  if($process){try{Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue}catch{}}
  if(Test-Path -LiteralPath $profile){Remove-Item -LiteralPath $profile -Recurse -Force -ErrorAction SilentlyContinue}
}
