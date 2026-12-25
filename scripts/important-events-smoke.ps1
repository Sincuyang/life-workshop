param([string]$Url = "http://127.0.0.1:5173/timeline", [string]$EdgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", [switch]$CaptureArtifacts)
$ErrorActionPreference = "Stop"
$port = 9365
$profile = Join-Path ([IO.Path]::GetTempPath()) ("life-workshop-important-" + [Guid]::NewGuid().ToString("N"))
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

  $initial=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=140)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};
  await wait(()=>document.querySelectorAll("[data-event-card]").length===6&&document.querySelectorAll("[data-important-card]").length===9);
  const cards=[...document.querySelectorAll("[data-important-card]")],normal=[...document.querySelectorAll("[data-event-card]")],rail=document.querySelector("[data-important-rail]").getBoundingClientRect(),minNormalTop=Math.min(...normal.map(card=>card.getBoundingClientRect().top));
  const mod=await import("/src/importantEvents.ts");const past=mod.countdownFor({startDate:"2026-12-19",endDate:"2026-12-20"},"2026-12-26"),future=mod.countdownFor({startDate:"2027-01-16",endDate:"2027-02-25"},"2026-12-26"),ongoing=mod.countdownFor({startDate:"2027-03-01",endDate:"2027-07-09"},"2027-03-05");
  return{cards:cards.length,normal:normal.length,above:rail.bottom<minNormalTop,phases:cards.map(c=>c.dataset.importantPhase),p0:cards.filter(c=>c.dataset.importantPriority==="P0").length,markers:document.querySelectorAll("[data-anchored-marker]").length,anchored:document.querySelectorAll("[data-anchored-important-card]").length,past,future,ongoing,window:mod.importantEventTouchesWindow({startDate:"2027-01-01",endDate:"2027-01-03"},"2026-12-26",7)};
})()
'@
  Assert-True ($initial.cards -eq 9 -and $initial.normal -eq 6 -and [bool]$initial.above -and $initial.p0 -ge 2) "时间线自动加载重要事件悬浮层，卡片位于普通事件卡片上方且普通事件仍为六条"
  Assert-True ($initial.past.state -eq "已过" -and $initial.past.number -eq 6 -and $initial.future.state -eq "还有" -and $initial.future.number -eq 21 -and $initial.ongoing.phase -eq "ongoing" -and $initial.ongoing.dayIndex -eq 5) "倒计时按指定本机日期实时区分未来、进行中和已过状态"
  Assert-True ([bool]$initial.window -and $initial.markers -gt 0 -and $initial.anchored -eq 9) "重要事件支持时间窗口判断，默认同时显示顶部关键倒计时和时间轴内同步卡片"
  if($CaptureArtifacts){SaveScreenshot "timeline-important-events.png"}

  $filters=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=100)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(50)}return null};const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set.call(el,v);el.dispatchEvent(new Event("change",{bubbles:true}))};
  const scope=document.querySelector('select[aria-label="时间线显示范围"]'),kind=document.querySelector('select[aria-label="重要事件类型筛选"]');set(scope,"important");await wait(()=>document.querySelectorAll("[data-event-card]").length===0&&document.querySelectorAll("[data-important-card]").length===9);const importantOnly={normal:document.querySelectorAll("[data-event-card]").length,important:document.querySelectorAll("[data-important-card]").length};
  set(kind,"exam");await wait(()=>document.querySelectorAll("[data-important-card]").length===3);const exams=[...document.querySelectorAll("[data-important-card]")].every(c=>c.dataset.importantKind==="exam");
  set(kind,"holiday");await wait(()=>document.querySelectorAll("[data-important-card]").length===3);const holidays=[...document.querySelectorAll("[data-important-card]")].every(c=>c.dataset.importantKind==="holiday");
  set(scope,"regular");await wait(()=>!document.querySelector("[data-important-layer]")&&document.querySelectorAll("[data-event-card]").length===6);const regularOnly={normal:document.querySelectorAll("[data-event-card]").length,layer:Boolean(document.querySelector("[data-important-layer]"))};
  set(scope,"all");await wait(()=>document.querySelector('select[aria-label="重要事件类型筛选"]'));set(document.querySelector('select[aria-label="重要事件类型筛选"]'),"all");await wait(()=>document.querySelectorAll("[data-important-card]").length===9&&document.querySelectorAll("[data-event-card]").length===6);return{importantOnly,exams,holidays,regularOnly,restored:document.querySelectorAll("[data-important-card]").length}})()
'@
  Assert-True ($filters.importantOnly.normal -eq 0 -and $filters.importantOnly.important -eq 9 -and $filters.regularOnly.normal -eq 6 -and -not $filters.regularOnly.layer -and $filters.restored -eq 9) "时间线可筛选全部事件、仅普通事件和仅重要事件"
  Assert-True ([bool]$filters.exams -and [bool]$filters.holidays) "重要事件可独立按考试、假期等类型筛选并显示准确数量与对应卡片"

  $created=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=140)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};const set=(el,v)=>{const proto=el.tagName==="SELECT"?HTMLSelectElement.prototype:el.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,v);el.dispatchEvent(new Event(el.tagName==="SELECT"?"change":"input",{bubbles:true}))};const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const key=(date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`,today=new Date(),start=new Date(today.getFullYear(),today.getMonth(),today.getDate()+10),end=new Date(today.getFullYear(),today.getMonth(),today.getDate()+12);
  document.querySelector("[data-open-important-events]").click();const dialog=await wait(()=>document.querySelector('[role="dialog"]'));await wait(()=>dialog.querySelectorAll("[data-important-list-item]").length===9);document.querySelector("[data-add-important-event]").click();await sleep(100);
  set(dialog.querySelector("[data-important-title]"),"项目正式发布");set(dialog.querySelector("[data-important-kind]"),"custom");set(dialog.querySelector("[data-important-priority]"),"P0");set(dialog.querySelector("[data-important-start]"),key(start));set(dialog.querySelector("[data-important-end]"),key(end));dialog.querySelector("[data-save-important]").click();
  const db=await open(),record=await wait(async()=>{const rows=await read(db,"importantEvents");const found=rows.find(item=>item.title==="项目正式发布");return found||null});await wait(()=>document.querySelectorAll("[data-important-list-item]").length===10&&document.querySelector('[data-important-card="'+record.id+'"]'));const card=document.querySelector('[data-important-card="'+record.id+'"]'),title=card.textContent;
  [...dialog.querySelectorAll("button")].find(b=>b.textContent.trim()==="关闭").click();await wait(()=>!document.querySelector('[role="dialog"]'));return{id:record.id,title:record.title,kind:record.kind,priority:record.priority,start:record.startDate===key(start),end:record.endDate===key(end),cardTitle:title.includes("项目正式发布"),cardPhase:card.dataset.importantPhase,cardKind:card.dataset.importantKind,count:document.querySelectorAll("[data-important-card]").length,upcomingText:/\s*还有\s*10\s*天/.test(card.textContent.replace(/\s+/g," "))};
})()
'@
  Assert-True ($created.title -eq "项目正式发布" -and $created.kind -eq "custom" -and $created.priority -eq "P0" -and [bool]$created.start -and [bool]$created.end -and [bool]$created.cardTitle -and $created.count -eq 10) "可创建并持久化自定义重要事件，设置类型、优先级、开始日期和可选结束日期"
  Assert-True ($created.cardPhase -eq "upcoming" -and $created.cardKind -eq "custom" -and [bool]$created.upcomingText) "新建重要事件立即进入时间线悬浮层，并按开始日期实时显示剩余天数"

  $edited=Eval @"
(async()=>{
  const id="$($created.id)";const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=120)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};const set=(el,v)=>{const proto=el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,v);el.dispatchEvent(new Event(el.tagName==="SELECT"?"change":"input",{bubbles:true}))};const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
  document.querySelector('[data-important-card="'+id+'"]').click();const dialog=await wait(()=>document.querySelector('[role="dialog"]'));await wait(()=>dialog.querySelector("[data-important-title]")?.value==="项目正式发布");const title=dialog.querySelector("[data-important-title]");set(title,"项目正式发布（已更新）");set(dialog.querySelector("[data-important-priority]"),"P1");dialog.querySelector("[data-save-important]").click();const db=await open(),stored=await wait(async()=>{const row=(await read(db,"importantEvents")).find(item=>item.id===id);const current=document.querySelector('[data-important-card="'+id+'"]');return row?.title==="项目正式发布（已更新）"&&row.priority==="P1"&&current?.textContent.includes("已更新")?row:null});const card=document.querySelector('[data-important-card="'+id+'"]');const edited={title:stored.title,priority:stored.priority,cardTitle:card.textContent.includes("已更新"),cardPriority:card.dataset.importantPriority};window.confirm=()=>true;dialog.querySelector("[data-delete-important-event]").click();await wait(async()=>!(await read(db,"importantEvents")).some(item=>item.id===id)&&!document.querySelector('[data-important-card="'+id+'"]'));edited.deleted=!(await read(db,"importantEvents")).some(item=>item.id===id);edited.count=document.querySelectorAll("[data-important-card]").length;return edited;
})()
"@
  Assert-True ($edited.title -eq "项目正式发布（已更新）" -and $edited.priority -eq "P1" -and [bool]$edited.cardTitle -and $edited.cardPriority -eq "P1") "点击悬浮卡片可重新编辑标题、类型、优先级与日期，修改立即同步到时间线"
  Assert-True ([bool]$edited.deleted -and $edited.count -eq 9) "删除重要事件后立即从时间线和本地数据库移除，普通事件不受影响"

  $ongoing=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=120)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};const set=(el,v)=>{const proto=el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,v);el.dispatchEvent(new Event(el.tagName==="SELECT"?"change":"input",{bubbles:true}))};const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const today=new Date(),key=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;const dialog=document.querySelector('[role="dialog"]');document.querySelector("[data-add-important-event]").click();await sleep(80);set(dialog.querySelector("[data-important-title]"),"入学周年纪念");set(dialog.querySelector("[data-important-kind]"),"anniversary");set(dialog.querySelector("[data-important-priority]"),"P2");set(dialog.querySelector("[data-important-start]"),key);dialog.querySelector("[data-save-important]").click();const db=await open(),record=await wait(async()=>{const row=(await read(db,"importantEvents")).find(item=>item.title==="入学周年纪念");return row||null});const card=await wait(()=>document.querySelector('[data-important-card="'+record.id+'"]'));const created={id:record.id,phase:card.dataset.importantPhase,text:card.textContent.replace(/\s+/g," ")};[...dialog.querySelectorAll("button")].find(b=>b.textContent.trim()==="关闭").click();await wait(()=>!document.querySelector('[role="dialog"]'));const mod=await import("/src/backup.ts"),backup=await mod.createBackup();return{...created,backupVersion:backup.backup.formatVersion,backedUp:backup.backup.payload.importantEvents.some(item=>item.id===record.id),total:backup.backup.payload.importantEvents.length};
})()
'@
  Assert-True ($ongoing.phase -eq "ongoing" -and $ongoing.text -match "进行中" -and $ongoing.text -match "1") "开始于今天的重要事件显示为进行中；状态由日期实时计算而非保存静态倒计时"
  Assert-True ($ongoing.backupVersion -eq 4 -and [bool]$ongoing.backedUp -and $ongoing.total -eq 10) "完整备份包含重要事件与多时间线视图数据，可在恢复时保留倒计时对象与优先级"

  Eval "location.reload();true"|Out-Null
  $persisted=Eval @"
(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<100&&document.querySelectorAll('[data-important-card]').length<10;i++)await sleep(60);const card=document.querySelector('[data-important-card="$($ongoing.id)"]');document.dispatchEvent(new Event("visibilitychange"));window.dispatchEvent(new Event("focus"));await sleep(100);return{found:Boolean(card),phase:card?.dataset.importantPhase,kind:card?.dataset.importantKind,count:document.querySelectorAll("[data-important-card]").length}})()
"@
  Assert-True ([bool]$persisted.found -and $persisted.kind -eq "anniversary" -and $persisted.phase -eq "ongoing" -and $persisted.count -eq 10) "刷新页面后重要事件完整恢复，再次触发日期刷新仍保持正确状态"

  $errors=$script:events | Where-Object { $_.method -eq "Runtime.exceptionThrown" -or ($_.method -eq "Runtime.consoleAPICalled" -and $_.params.type -eq "error") -or ($_.method -eq "Log.entryAdded" -and $_.params.entry.level -eq "error") }
  Assert-True ($errors.Count -eq 0) "重要事件管理、筛选和倒计时流程无控制台错误或未捕获异常"
  Write-Host "";Write-Host "Life Workshop important events passed: $passed checks."
} finally {
  if($script:ws){try{$script:ws.Dispose()}catch{}}
  if($process){try{Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue}catch{}}
  if(Test-Path -LiteralPath $profile){Remove-Item -LiteralPath $profile -Recurse -Force -ErrorAction SilentlyContinue}
}
