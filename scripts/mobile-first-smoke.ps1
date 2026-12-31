param([string]$Url = "http://127.0.0.1:5173/timeline", [string]$EdgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
$ErrorActionPreference="Stop";$port=9372;$profile=Join-Path ([IO.Path]::GetTempPath()) ("life-workshop-mobile-"+[Guid]::NewGuid().ToString("N"));$process=$null;$script:ws=$null;$script:id=0;$script:events=[Collections.Generic.List[object]]::new();$passed=0
function Assert-True {param([bool]$OK,[string]$Message) if(-not $OK){throw "Assertion failed: $Message"};$script:passed++;Write-Host "[PASS] $Message"}
function Cdp {param([string]$Method,[hashtable]$Params=@{})$script:id++;$rid=$script:id;$json=@{id=$rid;method=$Method;params=$Params}|ConvertTo-Json -Depth 30 -Compress;$bytes=[Text.Encoding]::UTF8.GetBytes($json);$seg=[ArraySegment[byte]]::new($bytes);$script:ws.SendAsync($seg,[Net.WebSockets.WebSocketMessageType]::Text,$true,[Threading.CancellationToken]::None).GetAwaiter().GetResult()|Out-Null;while($true){$ms=[IO.MemoryStream]::new();do{$buf=[byte[]]::new(65536);$r=$script:ws.ReceiveAsync([ArraySegment[byte]]::new($buf),[Threading.CancellationToken]::None).GetAwaiter().GetResult();$ms.Write($buf,0,$r.Count)}while(-not $r.EndOfMessage);$m=([Text.Encoding]::UTF8.GetString($ms.ToArray()))|ConvertFrom-Json -Depth 60;if($m.id -eq $rid){if($m.error){throw "CDP: $($m.error.message)"};return $m.result};if($m.method -in @("Runtime.exceptionThrown","Runtime.consoleAPICalled","Log.entryAdded")){$script:events.Add($m)}}}
function Eval {param([string]$Code)$r=Cdp "Runtime.evaluate" @{expression=$Code;returnByValue=$true;awaitPromise=$true;userGesture=$true};if($r.exceptionDetails){$d=$r.exceptionDetails.exception.description;if(-not $d){$d=$r.exceptionDetails.text};throw "Browser: $d"};$r.result.value}
try {$args=@("--headless=new","--disable-gpu","--no-first-run","--remote-allow-origins=*","--remote-debugging-port=$port","--user-data-dir=$profile","--window-size=390,844","about:blank");$process=Start-Process -FilePath $EdgePath -ArgumentList $args -PassThru -WindowStyle Hidden;$target=$null;for($i=0;$i -lt 50 -and -not $target;$i++){Start-Sleep -Milliseconds 150;try{$targets=Invoke-RestMethod "http://127.0.0.1:$port/json" -TimeoutSec 2;$target=$targets|Where-Object{$_.type -eq "page" -and $_.url -eq "about:blank"}|Select-Object -First 1}catch{$target=$null}};if(-not $target){throw "Browser target unavailable"};$script:ws=[Net.WebSockets.ClientWebSocket]::new();$script:ws.ConnectAsync([Uri]$target.webSocketDebuggerUrl,[Threading.CancellationToken]::None).GetAwaiter().GetResult()|Out-Null;Cdp "Runtime.enable"|Out-Null;Cdp "Log.enable"|Out-Null;Cdp "Page.bringToFront"|Out-Null
  Cdp "Emulation.setTimezoneOverride" @{timezoneId="Asia/Shanghai"} | Out-Null
  Cdp "Emulation.setTouchEmulationEnabled" @{enabled=$true;maxTouchPoints=2} | Out-Null
  Cdp "Emulation.setDeviceMetricsOverride" @{width=390;height=844;deviceScaleFactor=1;mobile=$true} | Out-Null
  Cdp "Page.navigate" @{url=$Url} | Out-Null
  for($i=0;$i -lt 200;$i++){
    if(Eval 'document.readyState === "complete" && !!document.querySelector("[data-mobile-menu]")'){break}
    Start-Sleep -Milliseconds 100
  }
  $base=Eval @'
(async()=>{
  const wait=async(fn,label)=>{
    for(let i=0;i<200;i++){
      const el=fn();
      if(el)return el;
      await new Promise(r=>setTimeout(r,50));
    }
    throw Error("Timeout "+label+" at "+location.pathname);
  };
  const el=selector=>document.querySelector(selector);
  const nav=route=>el('[data-mobile-bottom-item="'+route+'"]');
  const reachable=node=>{
    const r=node.getBoundingClientRect();
    return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&
      r.top>=0&&node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  };
  await wait(()=>el("[data-vertical-timeline]")&&el("[data-vertical-add-event]"),"fresh timeline");
  const items=[...document.querySelectorAll("[data-mobile-bottom-item]")];
  const report={width:innerWidth,vertical:Boolean(el("[data-vertical-timeline]")),
    events:document.querySelectorAll("[data-vertical-event]").length,
    fab:Boolean(el("[data-vertical-add-event]")),bottom:items.map(n=>n.textContent.trim()),
    targets:items.map(n=>n.dataset.mobileBottomItem),reachable:items.every(reachable),visited:[]};
  for(const [route,selector] of [["/","[data-home]"],["/journal","[data-journal]"],
      ["/library","[data-asset-upload]"],["/timeline","[data-vertical-add-event]"]]){
    if(!reachable(nav(route)))throw Error("Inaccessible navigation "+route);
    nav(route).click();
    await wait(()=>location.pathname===route&&nav(route)?.getAttribute("aria-current")==="page"&&el(selector),route);
    report.visited.push(location.pathname);
  }
  const menu=el("[data-mobile-menu]");
  if(!reachable(menu)||nav("workspace"))throw Error("Expected one accessible workspace menu in the header");
  if(items.some(n=>Math.abs(n.getBoundingClientRect().width-innerWidth/4)>1))throw Error("Bottom navigation must use four equal columns");
  menu.click();
  await wait(()=>el("[data-mobile-nav] select")&&el("[data-mobile-close]"),"workspace drawer");
  el("[data-mobile-close]").click();
  await wait(()=>!el("[data-mobile-nav]"),"close drawer");
  report.workspace=location.pathname==="/timeline"&&Boolean(el("[data-vertical-add-event]"));
  return report;
})()
'@
  Assert-True ($base.width -eq 390 -and [bool]$base.vertical -and $base.events -eq 6 -and [bool]$base.fab) "全新手机视口默认进入竖向时间线，显示真实事件流和悬浮添加按钮"
  Assert-True (($base.bottom -join ",") -eq "首页,记录,时间线,资料库" -and ($base.targets -join ",") -eq "/,/journal,/timeline,/library" -and $base.reachable) "手机底部四项名称、顺序和目标正确且未被遮挡"
  Assert-True (($base.visited -join ",") -eq "/,/journal,/library,/timeline" -and $base.workspace) "底栏可切换四个页面，左上角菜单可打开和关闭工作空间抽屉"

  $back=Eval @'
(async()=>{
  const el=s=>document.querySelector(s);
  const wait=async(fn,label)=>{
    for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,50))}
    throw Error("Android back: "+label);
  };
  const back=()=>window.dispatchEvent(new Event("lifeworkshop:back",{cancelable:true}));
  const consume=()=>{if(back())throw Error("Unexpected native exit at "+location.pathname)};
  const cancel=window.confirm;
  const index=history.state.idx;
  el("[data-mobile-menu]").click();
  await wait(()=>el("[data-mobile-nav]"),"drawer");
  consume();
  await wait(()=>!el("[data-mobile-nav]"),"close drawer");
  el("[data-vertical-add-event]").click();
  const form=()=>el('[role="dialog"] form.event-entry-form');
  await wait(form,"editor");
  let asked=0;
  try {
    window.confirm=()=>{asked++;return false};
    consume();
    await new Promise(r=>setTimeout(r,120));
    if(!form()||asked!==1)throw Error("Editor cancellation lost");
    window.confirm=()=>{asked++;return true};
    consume();
    await wait(()=>!form(),"close editor");
  } finally {window.confirm=cancel}
  if(history.state.idx!==index||asked!==2)throw Error("Overlay changed browser history");
  for(const page of ["/library","/journal","/","/timeline"]){
    consume();
    await wait(()=>location.pathname===page&&el('[aria-current="page"][data-mobile-bottom-item="'+page+'"]'),page);
  }
  consume();
  await wait(()=>location.pathname==="/"&&el("[data-home]"),"direct entry fallback");
  if(history.state.idx!==0||!back())throw Error("Only root may return to Android");
  el('[data-mobile-bottom-item="/timeline"]').click();
  await wait(()=>el("[data-vertical-add-event]"),"resume timeline");
  return true;
})()
'@
  Assert-True ([bool]$back) "Android 返回先关抽屉和事件编辑，取消保留，逐页回退，仅首页无历史时交回系统"

  $quick=Eval @'
(async()=>{
  const wait=async(fn,label)=>{
    for(let i=0;i<200;i++){
      const value=fn();
      if(value)return value;
      await new Promise(r=>setTimeout(r,50));
    }
    throw Error("Timeout "+label);
  };
  const el=selector=>document.querySelector(selector);
  el("[data-vertical-add-event]").click();
  const dialog=await wait(()=>el('[role="dialog"] form.event-entry-form'),"quick form");
  const title=dialog.querySelector('input[maxlength="60"]');
  const file=dialog.querySelector('[data-quick-photos]');
  const compact={typeHidden:dialog.querySelector("[data-event-type-selector]")?.offsetParent===null,
    advanced:Boolean(dialog.querySelector("[data-toggle-event-advanced]")),title:Boolean(title),
    date:Boolean(dialog.querySelector('input[type="date"]')),file:Boolean(file)};
  const label="手机快速记录";
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(title,label);
  title.dispatchEvent(new Event("input",{bubbles:true}));
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="#5b83a8"/></svg>';
  const dt=new DataTransfer();
  dt.items.add(new File([svg],"phone.svg",{type:"image/svg+xml"}));
  const canvas=document.createElement("canvas");
  canvas.width=64;canvas.height=48;
  const ctx=canvas.getContext("2d");ctx.fillStyle="#358177";ctx.fillRect(0,0,64,48);
  const png=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
  dt.items.add(new File([png],"phone.png",{type:"image/png"}));
  // The onChange handler clears the input and its live FileList.
  const originals=Array.from(dt.files);
  file.files=dt.files;
  file.dispatchEvent(new Event("change",{bubbles:true}));
  await wait(()=>dialog.querySelector("[data-pending-files]")?.children.length===2,"two pending photos");
  dialog.requestSubmit();
  const card=await wait(()=>[...document.querySelectorAll("[data-vertical-event]")].find(n=>n.textContent.includes(label)),"new vertical event");
  const eventId=card.dataset.verticalEvent;
  const verticalIds=new Set([...document.querySelectorAll("[data-vertical-event]")].map(n=>n.dataset.verticalEvent));
  card.click();
  const inspector=await wait(()=>{
    const panel=el("[data-event-inspector]");
    return panel&&getComputedStyle(panel).position==="fixed"?panel:null;
  },"mobile inspector");
  const inspectorInfo={z:getComputedStyle(inspector).zIndex,bottom:Math.round(inspector.getBoundingClientRect().bottom)};
  function checkDelete(scope) {
    const button=scope.querySelector('[data-delete-record="'+eventId+'"]');
    if(!button)throw Error("Missing delete button");
    const rect=button.getBoundingClientRect();
    if(!button.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))throw Error("Delete button obstructed: "+scope.outerHTML.slice(0,125));
    const confirm=window.confirm;
    let asked=false;
    try {window.confirm=()=>{asked=true;return false};button.click()}finally{window.confirm=confirm}
    if(!asked)throw Error("Missing delete confirmation");
  }
  await new Promise(r=>setTimeout(r,250));
  checkDelete(inspector);
  [...inspector.querySelectorAll("button")].find(b=>b.textContent.trim()==="编辑").click();
  const editor=await wait(()=>el("[data-event-entry]"),"editor");
  await new Promise(r=>setTimeout(r,250));
  checkDelete(editor);
  [...editor.querySelectorAll("button")].find(b=>b.textContent.trim()==="取消").click();
  await wait(()=>!el("[data-event-entry]"),"dismiss event editor");
  inspector.querySelector("[data-close-event-inspector]").click();
  await wait(()=>!el('[data-event-inspector]')||getComputedStyle(el('[data-event-inspector]')).position!=="fixed","close inspector");
  el('[data-mobile-bottom-item="/library"]').click();
  await wait(()=>el('[data-library-event="'+eventId+'"]'),"record appears without reload");
  const photo=await wait(()=>el('[data-asset-id]'),"new photo appears without reload");
  photo.click();
  const review=await wait(()=>el('[data-review-photo]'),"photo review");
  review.click();
  await wait(()=>el("[data-photo-review] input"),"linked event");
  [...el("[data-photo-review]").querySelectorAll("button")].find(b=>b.textContent.trim()==="取消").click();
  await wait(()=>!el("[data-photo-review]"),"close review");
  window.dispatchEvent(new Event("lifeworkshop:back",{cancelable:true}));
  await wait(()=>!el("[data-asset-detail]"),"close asset");
  el('[data-mobile-bottom-item="/timeline"]').click();
  const orientation=await wait(()=>[...document.querySelectorAll("[data-timeline-orientation-control] button")].find(b=>b.textContent.trim()==="横向排列"),"orientation");
  orientation.click();
  const cards=()=>[...document.querySelectorAll("[data-timeline-viewport] [data-event-card]")];
  const viewport=await wait(()=>el("[data-timeline-viewport]"),"horizontal viewport");
  // Zoomed-out views may display the entire event collection in a single stack.
  // Exercise the visible expand action before counting the seven distinct cards.
  const stack=await wait(()=>viewport.querySelector("[data-activity-bubble]")||cards().length===7,"horizontal content");
  if(stack!==true){
    stack.click();
    const expand=await wait(()=>[...document.querySelectorAll("button")].find(b=>b.textContent.includes("展开时间轴上的全部图形")),"expand grouped events");
    expand.click();
  }
  await wait(()=>cards().length===7,"seven horizontal event cards");
  const horizontalIds=new Set(cards().map(n=>n.dataset.eventCard));
  if(verticalIds.size!==7||horizontalIds.size!==7||[...verticalIds].some(id=>!id||!horizontalIds.has(id))){
    throw Error("Event identity changed on rotation: "+JSON.stringify({vertical:[...verticalIds],horizontal:[...horizontalIds]}));
  }
  // Use a new independent IndexedDB connection. Check by ID and compare bytes with the files supplied to the picker.
  const request=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
  const db=await request(indexedDB.open("life-workshop"));
  try {
    const tx=db.transaction(["events","assetRefs","assets","blobs"],"readonly");
    const [rows,links,assets]=await Promise.all([
      request(tx.objectStore("events").getAll()),
      request(tx.objectStore("assetRefs").index("eventId").getAll(eventId)),
      request(tx.objectStore("assets").getAll())
    ]);
    const matching=rows.filter(row=>row.title===label);
    const record=matching.length===1&&matching[0].id===eventId;
    const ids=new Set(links.map(ref=>ref.assetId));
    const blobs=await Promise.all([...ids].map(id=>request(tx.objectStore("blobs").get(id))));
    let verified=0;
    for(const source of originals){
      const matches=assets.filter(a=>a.name===source.name);
      if(matches.length!==1)throw Error("Expected one stored asset for "+source.name);
      const [asset]=matches;
      if(!ids.has(asset.id)||asset.kind!=="image"||asset.type!==source.type||asset.size!==source.size)throw Error("Wrong photo metadata or link "+source.name);
      const stored=blobs.find(row=>row?.id===asset.id)?.blob;
      if(!stored||stored.size!==source.size)throw Error("Missing original "+source.name);
      const expected=new Uint8Array(await source.arrayBuffer()), actual=new Uint8Array(await stored.arrayBuffer());
      if(!actual.every((byte,i)=>byte===expected[i]))throw Error("Changed original "+source.name);
      verified++;
    }
    return {compact,created:Boolean(card),record,ref:links.length===2&&ids.size===2,verified,inspectorInfo,
      horizontal:Boolean(el("[data-timeline-viewport]")),horizontalCards:cards().length};
  } finally { db.close(); }
})()
'@
  Assert-True ([bool]$quick.compact.advanced -and [bool]$quick.compact.typeHidden -and [bool]$quick.compact.title -and [bool]$quick.compact.date -and [bool]$quick.compact.file) "手机添加事件默认使用渐进式快速表单，更多设置按需展开"
  Assert-True ([bool]$quick.created -and [bool]$quick.record -and [bool]$quick.ref -and $quick.inspectorInfo.z -eq "50" -and $quick.inspectorInfo.bottom -eq 844) "快速记录仅创建一条事件并关联两张照片，编辑面板覆盖底部导航"
  Assert-True ($quick.verified -eq 2) "独立连接读取 IndexedDB，核对 PNG、SVG 原件的引用、类型、大小及每个字节"
  Assert-True ([bool]$quick.horizontal -and $quick.horizontalCards -eq 7) "同一事件可随时切换为横向自由画布，数据不复制且继续使用桌面的卡片交互"
  $errors=$script:events|Where-Object{$_.method -eq "Runtime.exceptionThrown" -or ($_.method -eq "Runtime.consoleAPICalled" -and $_.params.type -eq "error") -or ($_.method -eq "Log.entryAdded" -and $_.params.entry.level -eq "error")};Assert-True ($errors.Count -eq 0) "手机底部导航、竖向时间线、快速记录与方向切换流程无控制台错误"
  Write-Host "";Write-Host "Life Workshop mobile-first passed: $passed checks."
} finally {
  if($script:ws){try{$script:ws.Dispose()}catch{}}
  if($process -and !$process.HasExited){Stop-Process -InputObject $process -Force -ErrorAction SilentlyContinue}
  if(Test-Path -LiteralPath $profile){
    $item=Get-Item -LiteralPath $profile
    $tempRoot=(Get-Item -LiteralPath ([IO.Path]::GetTempPath())).FullName.TrimEnd('\','/')
    if($item.Parent.FullName -ne $tempRoot -or $item.Name -notmatch '^life-workshop-mobile-[0-9a-f]{32}$' -or $item.LinkType){
      throw "Unexpected test profile path"
    }
    Remove-Item -LiteralPath $item.FullName -Recurse -Force -ErrorAction SilentlyContinue
  }
}
