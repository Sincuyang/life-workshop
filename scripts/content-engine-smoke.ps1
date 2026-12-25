param([string]$Url = "http://127.0.0.1:5173/templates", [string]$EdgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", [switch]$CaptureArtifacts)
$ErrorActionPreference = "Stop"
$port = 9362
$profile = Join-Path ([IO.Path]::GetTempPath()) ("life-workshop-content-" + [Guid]::NewGuid().ToString("N"))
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

  $templates=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const wait=async(fn,n=120)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};
  const set=(el,v)=>{const proto=el.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,v);el.dispatchEvent(new Event(el.tagName==="SELECT"?"change":"input",{bubbles:true}))};
  const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
  const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
  await wait(()=>document.querySelector('a[href="/templates"]'));document.querySelector('a[href="/templates"]').click();
  await wait(()=>document.querySelectorAll("[data-template-id]").length>=4&&document.querySelectorAll("[data-template-node]").length>5);
  const initial={templates:document.querySelectorAll("[data-template-id]").length,published:document.body.innerText.includes("已发布"),tree:document.querySelectorAll("[data-template-node]").length};
  [...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="新建").click();
  const name=await wait(()=>document.querySelector('input[placeholder="模板名称"]'));
  set(name,"我的自定义体系");name.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));
  await wait(()=>document.querySelectorAll("[data-template-id]").length===5);
  let db=await open();
  let ts=await read(db,"eventTemplates");const created=ts.find(t=>t.name==="我的自定义体系");
  await wait(()=>document.querySelector('[data-template-id="'+created.id+'"]'));
  [...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="添加子级").click();
  await wait(()=>document.querySelectorAll("[data-template-node]").length===2);
  [...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="添加子级").click();
  await wait(()=>document.querySelectorAll("[data-template-node]").length===3);
  const title=document.querySelector("[data-template-inspector] input");title.focus();
  set(title,"最终观察项");title.blur();
  await wait(async()=>{const nodes=await read(db,"templateNodes");return nodes.some(n=>n.templateVersionId===created.draftVersionId&&n.title==="最终观察项")});
  document.querySelector("[data-publish-template]").click();
  await wait(async()=>{const t=(await read(db,"eventTemplates")).find(x=>x.id===created.id);return Boolean(t?.publishedVersionId)});
  const publishedId=(await read(db,"eventTemplates")).find(t=>t.id===created.id).publishedVersionId;
  const oldPublishedRoot=(await read(db,"templateNodes")).find(n=>n.templateVersionId===publishedId&&n.parentId===null).id;
  [...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="创建新草稿").click();
  const draft=await wait(async()=>{const t=(await read(db,"eventTemplates")).find(x=>x.id===created.id);return t.draftVersionId!==t.publishedVersionId?t.draftVersionId:null});
  await wait(()=>document.querySelector("[data-template-node]")?.dataset.templateNode!==oldPublishedRoot&&document.querySelector("[data-template-inspector] input")?.value==="新模块");
  const draftTitle=document.querySelector("[data-template-inspector] input");draftTitle.focus();set(draftTitle,"第二版节点");draftTitle.blur();
  const nodes=await wait(async()=>{const ns=await read(db,"templateNodes");return ns.some(n=>n.templateVersionId===draft&&n.title==="第二版节点")?ns:null});
  const oldRoot=nodes.find(n=>n.templateVersionId===publishedId&&n.parentId===null),newRoot=nodes.find(n=>n.templateVersionId===draft&&n.parentId===null);
  const versions=(await read(db,"templateVersions")).filter(v=>v.templateId===created.id);
  return{initial,createdId:created.id,publishedId,draft,versions:versions.length,oldTitle:oldRoot?.title,newTitle:newRoot?.title,deep:nodes.filter(n=>n.templateVersionId===draft).map(n=>n.parentId).filter(Boolean).length};
})()
'@
  Assert-True ($templates.initial.templates -eq 4 -and $templates.initial.published -and $templates.initial.tree -gt 5) "模板库加载摄影、健身、美食和考试四个可编辑示例模板"
  Assert-True ($templates.versions -eq 2 -and $templates.oldTitle -eq "新模块" -and $templates.newTitle -eq "第二版节点") "发布模板后继续修改会创建独立草稿版本，原发布版本保持不变"
  Assert-True ($templates.deep -ge 2) "模板节点可连续添加子级，形成多级树结构"
  if($CaptureArtifacts){SaveScreenshot "templates-content-engine.png"}

  $event=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=140)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};
  const set=(el,v)=>{const proto=el.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,v);el.dispatchEvent(new Event(el.tagName==="SELECT"?"change":"input",{bubbles:true}))};
  const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
  document.querySelector('a[href="/timeline"]').click();await wait(()=>document.querySelectorAll("[data-event-card]").length>=6);
  [...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="新建事件").click();const dialog=await wait(()=>document.querySelector('[role="dialog"]'));
  set(dialog.querySelector('input[placeholder*="独立旅行"]'),"圣诞主题摄影");set(dialog.querySelector("[data-event-template-select]"),"tpl_photo_v1");
  await wait(()=>dialog.querySelectorAll('input[type="checkbox"]').length>=4);dialog.querySelector("form").requestSubmit();
  await wait(()=>!document.querySelector('[role="dialog"]')&&document.querySelectorAll("[data-event-card]").length>=7);
  const db=await open(),events=await read(db,"events"),event=events.find(e=>e.title==="圣诞主题摄影"),nodes=(await read(db,"eventContentNodes")).filter(n=>n.eventId===event.id),refs=await read(db,"assetRefs");
  return{id:event.id,templateVersionId:event.templateVersionId,nodes:nodes.length,roots:nodes.filter(n=>n.parentId===null).length,top:nodes.find(n=>n.templateNodeId==="tn_photo_tops")?.id,assets:nodes.find(n=>n.templateNodeId==="tn_photo_assets")?.id,allTemplate:nodes.every(n=>n.origin==="template")};
})()
'@
  Assert-True ($event.templateVersionId -eq "tpl_photo_v1" -and $event.nodes -ge 12 -and $event.roots -eq 4 -and [bool]$event.allTemplate) "从已发布模板创建事件时，按根模块选择复制完整内容树并固定模板版本"

  $pinned=Eval @'
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=120)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,v);el.dispatchEvent(new Event("input",{bubbles:true}))};const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
  document.querySelector('a[href="/templates"]').click();await wait(()=>document.querySelector('[data-template-id="tpl_photo"]'));document.querySelector('[data-template-id="tpl_photo"]').click();await wait(()=>[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="创建新草稿"));const oldId=document.querySelector("[data-template-node]")?.dataset.templateNode;[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="创建新草稿").click();
  await wait(()=>document.querySelector("[data-template-node]")?.dataset.templateNode!==oldId&&document.querySelector("[data-template-inspector] input")?.value==="服化道");const title=document.querySelector("[data-template-inspector] input");title.focus();set(title,"服化道 · 新版");title.blur();
  let db=await open();const nodes=await wait(async()=>{const ns=await read(db,"templateNodes");return ns.filter(n=>n.templateVersionId!=="tpl_photo_v1"&&n.title==="服化道 · 新版").length?ns:null});
  const t=(await read(db,"eventTemplates")).find(x=>x.id==="tpl_photo");const ev=(await read(db,"events")).find(e=>e.title==="圣诞主题摄影");const eventNodes=(await read(db,"eventContentNodes")).filter(n=>n.eventId===ev.id);
  return{draftChanged:t.draftVersionId!==t.publishedVersionId,publishedTitle:nodes.find(n=>n.id==="tn_photo_style").title,eventVersion:ev.templateVersionId,eventTitle:eventNodes.find(n=>n.templateNodeId==="tn_photo_style").title};
})()
'@
  Assert-True ($pinned.draftChanged -and $pinned.publishedTitle -eq "服化道" -and $pinned.eventVersion -eq "tpl_photo_v1" -and $pinned.eventTitle -eq "服化道") "模板新草稿和原发布版本隔离，已经创建的事件继续使用原版本与内容快照"

  $contentId=$event.id; $topId=$event.top; $assetNodeId=$event.assets
  $workspace=Eval @"
(async()=>{
  const eventId="$contentId",topId="$topId",assetId="$assetNodeId";const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=160)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};const set=(el,v)=>{const proto=el.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,v);el.dispatchEvent(new Event(el.tagName==="SELECT"?"change":"input",{bubbles:true}))};const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
  document.querySelector('a[href="/timeline"]').click();await wait(()=>document.querySelector('[data-event-card="'+eventId+'"]'));const card=document.querySelector('[data-event-card="'+eventId+'"]'),r=card.getBoundingClientRect();card.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,button:0,pointerId:71,clientX:r.left+20,clientY:r.top+20}));window.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,pointerId:71,clientX:r.left+20,clientY:r.top+20}));await wait(()=>document.querySelector("[data-open-content-workspace]"));document.querySelector("[data-open-content-workspace]").click();await wait(()=>document.querySelector('[data-event-content-workspace="'+eventId+'"]'));
  document.querySelector('[data-event-content-node="'+topId+'"] button').click();await wait(()=>document.querySelector("[data-add-selection]"));set(document.querySelector("[data-add-selection]"),"lib_white_shirt");await sleep(100);document.querySelector("[data-add-selection]").nextElementSibling.click();
  let db=await open();let node=await wait(async()=>{const n=(await read(db,"eventContentNodes")).find(x=>x.id===topId);return n?.selections?.length?n:null});const selection=node.selections[0];
  const row=await wait(()=>document.querySelector('[data-selection-id="'+selection.id+'"]'));const colorLabel=[...row.querySelectorAll("label")].find(l=>l.textContent.includes("颜色")),colorInput=colorLabel.querySelector("input");colorInput.focus();set(colorInput,"米白色");colorInput.blur();
  node=await wait(async()=>{const n=(await read(db,"eventContentNodes")).find(x=>x.id===topId);return n.selections[0].overrides.field_color==="米白色"?n:null});const library=(await read(db,"contentLibraryItems")).find(i=>i.id==="lib_white_shirt");
  const fields=document.querySelector("[data-content-fields]");set(fields.querySelector('input[placeholder="新字段名称"]'),"拍摄备注");await sleep(80);[...fields.querySelectorAll("button")].find(b=>b.textContent.trim()==="字段").click();
  node=await wait(async()=>{const n=(await read(db,"eventContentNodes")).find(x=>x.id===topId);return n.fields.some(f=>f.label==="拍摄备注")?n:null});const custom=node.fields.find(f=>f.label==="拍摄备注");const fieldLabel=await wait(()=>[...document.querySelectorAll("[data-content-fields] label")].find(l=>l.textContent.includes("拍摄备注")));const fieldInput=fieldLabel.querySelector("input");fieldInput.focus();set(fieldInput,"自然光");fieldInput.blur();
  node=await wait(async()=>{const n=(await read(db,"eventContentNodes")).find(x=>x.id===topId);return n.values[custom.id]==="自然光"?n:null});
  const childSelect=document.querySelector('select[aria-label="新增子级类型"]');set(childSelect,"section");await sleep(60);[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="添加子级").click();let nodes=(await read(db,"eventContentNodes")).filter(n=>n.eventId===eventId);const section=await wait(async()=>{nodes=(await read(db,"eventContentNodes")).filter(n=>n.eventId===eventId);return nodes.find(n=>n.parentId===topId&&n.kind==="section"&&n.origin==="custom")});
  set(document.querySelector('select[aria-label="新增子级类型"]'),"text");await sleep(60);[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="添加子级").click();const leaf=await wait(async()=>{nodes=(await read(db,"eventContentNodes")).filter(n=>n.eventId===eventId);return nodes.find(n=>n.parentId===section.id&&n.kind==="text")});const textarea=await wait(()=>document.querySelector("[data-node-primary-value]"));textarea.focus();set(textarea,"第三级文本");textarea.blur();await wait(async()=>{const n=(await read(db,"eventContentNodes")).find(x=>x.id===leaf.id);return n.values.value==="第三级文本"});
  document.querySelector('[data-event-content-node="'+assetId+'"] button').click();await wait(()=>document.querySelector("[data-node-asset-upload]"));const dt=new DataTransfer();dt.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" width="90" height="60"><rect width="90" height="60" fill="%235b83a8"/></svg>'],"look.svg",{type:"image/svg+xml"}));const upload=document.querySelector("[data-node-asset-upload]");upload.files=dt.files;upload.dispatchEvent(new Event("change",{bubbles:true}));
  const uploaded=await wait(async()=>{const refs=(await read(db,"assetRefs")).filter(r=>r.targetType==="contentNode"&&r.targetId===assetId);return refs.length?refs[0]:null});const shown=await wait(()=>document.querySelector('[data-event-content-node="'+assetId+'"]')&&document.querySelector("main img"));
  return{selectionId:selection.id,override:node.selections[0].overrides.field_color,libraryDefault:library.values.field_color,field:custom?.label,sectionId:section.id,leafId:leaf.id,leafValue:(await read(db,"eventContentNodes")).find(n=>n.id===leaf.id).values.value,assetRef:uploaded,shownImage:Boolean(shown)};
})()
"@
  Assert-True ($workspace.override -eq "米白色" -and $workspace.libraryDefault -eq "白色") "事件选择可复用选项后可保存本次个性化覆盖值，不修改内容库默认属性"
  Assert-True ($workspace.field -eq "拍摄备注" -and $workspace.leafValue -eq "第三级文本") "事件节点支持自定义字段并在任意已有节点下继续创建多级子节点"
  Assert-True ($workspace.assetRef.targetType -eq "contentNode" -and $workspace.assetRef.targetId -eq $assetNodeId -and [bool]$workspace.shownImage) "上传素材后建立内容节点级引用，并在节点中显示图片"
  if($CaptureArtifacts){SaveScreenshot "event-content-workspace.png"}

  $drag=Eval @"
(async()=>{
  const eventId="$contentId";const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=100)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const db=await open();const roots=(await read(db,"eventContentNodes")).filter(n=>n.eventId===eventId&&n.parentId===null).sort((a,b)=>a.order-b.order);const source=roots[roots.length-1],target=roots[0],before=source.order;const sourceEl=document.querySelector('[data-event-content-node="'+source.id+'"]'),targetEl=document.querySelector('[data-event-content-node="'+target.id+'"]');sourceEl.dispatchEvent(new DragEvent("dragstart",{bubbles:true}));await sleep(120);const r=targetEl.getBoundingClientRect();targetEl.dispatchEvent(new DragEvent("dragover",{bubbles:true,cancelable:true,clientY:r.bottom}));targetEl.dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,clientY:r.bottom}));sourceEl.dispatchEvent(new DragEvent("dragend",{bubbles:true}));const moved=await wait(async()=>{const n=(await read(db,"eventContentNodes")).find(x=>x.id===source.id);return n.order===1?n:null});return{before,after:moved?.order,first:(await read(db,"eventContentNodes")).find(x=>x.id===target.id).order};
})()
"@
  Assert-True ($drag.before -eq 3 -and $drag.after -eq 1 -and $drag.first -eq 0) "拖动事件内容节点可在同级中重新排序并持久化"

  $reuse=Eval @"
(async()=>{
  const firstId="$contentId",topId="$topId";const sleep=ms=>new Promise(r=>setTimeout(r,ms));const wait=async(fn,n=160)=>{for(let i=0;i<n;i++){const v=await fn();if(v)return v;await sleep(60)}return null};const set=(el,v)=>{const proto=el.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,v);el.dispatchEvent(new Event(el.tagName==="SELECT"?"change":"input",{bubbles:true}))};const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
  document.querySelector('a[href="/content-library"]').click();await wait(()=>document.querySelector('[data-library-item="lib_white_shirt"]'));document.querySelector('[data-library-item="lib_white_shirt"]').click();await wait(()=>document.querySelector('main input')?.value==="白衬衫");const name=document.querySelector("main input");name.focus();set(name,"白衬衫 · 经典款");await wait(async()=>{const db=await open();return (await read(db,"contentLibraryItems")).find(i=>i.id==="lib_white_shirt").name==="白衬衫 · 经典款"});
  let db=await open();let first=(await read(db,"eventContentNodes")).find(n=>n.id===topId);name.blur();
  document.querySelector('a[href="/timeline"]').click();await wait(()=>document.querySelectorAll("[data-event-card]").length>=7);[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="新建事件").click();const dialog=await wait(()=>document.querySelector('[role="dialog"]'));set(dialog.querySelector('input[placeholder*="独立旅行"]'),"第二次摄影复用");set(dialog.querySelector("[data-event-template-select]"),"tpl_photo_v1");await wait(()=>dialog.querySelectorAll('input[type=checkbox]').length>=4);dialog.querySelector("form").requestSubmit();const second=await wait(async()=>{const db=await open();return (await read(db,"events")).find(e=>e.title==="第二次摄影复用")});await sleep(250);
  const card=document.querySelector('[data-event-card="'+second.id+'"]'),r=card.getBoundingClientRect();card.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,button:0,pointerId:72,clientX:r.left+18,clientY:r.top+18}));window.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,pointerId:72,clientX:r.left+18,clientY:r.top+18}));await wait(()=>document.querySelector("[data-open-content-workspace]"));document.querySelector("[data-open-content-workspace]").click();await wait(()=>document.querySelector('[data-event-content-workspace="'+second.id+'"]'));let nodes=(await read(db,"eventContentNodes")).filter(n=>n.eventId===second.id),top=nodes.find(n=>n.templateNodeId==="tn_photo_tops");document.querySelector('[data-event-content-node="'+top.id+'"] button').click();await wait(()=>document.querySelector("[data-add-selection]"));set(document.querySelector("[data-add-selection]"),"lib_white_shirt");await sleep(80);document.querySelector("[data-add-selection]").nextElementSibling.click();const updated=await wait(async()=>{const n=(await read(db,"eventContentNodes")).find(x=>x.id===top.id);return n?.selections?.length?n:null});const item=(await read(db,"contentLibraryItems")).find(i=>i.id==="lib_white_shirt");
  return{libraryName:item.name,libraryDefault:item.values.field_color,firstLabel:(await read(db,"eventContentNodes")).find(n=>n.id===topId).selections[0].label,firstOverride:(await read(db,"eventContentNodes")).find(n=>n.id===topId).selections[0].overrides.field_color,secondId:updated.selections[0].libraryItemId,secondLabel:updated.selections[0].label,secondOverrides:Object.keys(updated.selections[0].overrides).length};
})()
"@
  Assert-True ($reuse.libraryName -eq "白衬衫 · 经典款" -and $reuse.firstLabel -eq "白衬衫 · 经典款") "修改共享定义会更新所有事件的引用名称，同时保留各事件已有个性化值"
  Assert-True ($reuse.secondId -eq "lib_white_shirt" -and $reuse.secondLabel -eq "白衬衫 · 经典款" -and $reuse.secondOverrides -eq 0 -and $reuse.libraryDefault -eq "白色") "同一内容库选项可被第二个事件重复引用，并继承默认属性而不复制定义"

  $reload=Eval "location.reload(); true"
  $persisted=Eval @"
(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});for(let i=0;i<100&&!document.querySelector("[data-event-content-workspace]");i++)await sleep(60);const db=await open();const nodes=(await read(db,"eventContentNodes")).filter(n=>n.eventId==="$contentId"),top=nodes.find(n=>n.id==="$topId"),refs=(await read(db,"assetRefs")).filter(r=>r.targetType==="contentNode"&&r.targetId==="$assetNodeId");return{workspace:Boolean(document.querySelector("[data-event-content-workspace]")),nodes:nodes.length,override:top.selections[0]?.overrides.field_color,field:top.fields.find(f=>f.label==="拍摄备注")?.label,refs:refs.length}})()
"@
  Assert-True ([bool]$persisted.workspace -and $persisted.nodes -ge 16 -and $persisted.override -eq "米白色" -and $persisted.field -eq "拍摄备注" -and $persisted.refs -eq 1) "刷新事件内容页后，多级节点、个性化覆盖值、自定义字段与节点素材引用全部恢复"

  $backup=Eval @'
(async()=>{
  const mod=await import("/src/backup.ts"),generated=await mod.createBackup(),inspected=await mod.inspectBackupText(generated.text);
  const open=()=>new Promise((res,rej)=>{const q=indexedDB.open("life-workshop");q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const read=async(db,store)=>new Promise((res,rej)=>{const q=db.transaction(store,"readonly").objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
  const db=await open(),tables=["eventTemplates","templateVersions","templateNodes","contentLibraryItems","eventContentNodes","assetRefs"],before={};for(const table of tables)before[table]=(await read(db,table)).length;
  await mod.restoreBackup(inspected,"merge");const after={};for(const table of tables)after[table]=(await read(db,table)).length;
  const oldPayload={...generated.backup.payload};delete oldPayload.eventTemplates;delete oldPayload.templateVersions;delete oldPayload.templateNodes;delete oldPayload.contentLibraryItems;delete oldPayload.eventContentNodes;
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(oldPayload)));const checksum=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");const legacy={...generated.backup,formatVersion:1,checksum,payload:oldPayload};const legacyRead=await mod.inspectBackupText(JSON.stringify(legacy));
  return{version:generated.backup.formatVersion,templates:generated.backup.payload.eventTemplates.length,versions:generated.backup.payload.templateVersions.length,nodes:generated.backup.payload.templateNodes.length,library:generated.backup.payload.contentLibraryItems.length,content:generated.backup.payload.eventContentNodes.length,roundtrip:inspected.payload.contentLibraryItems.length===generated.backup.payload.contentLibraryItems.length,before,after,legacy:legacyRead.payload.eventTemplates.length===0&&legacyRead.payload.eventContentNodes.length===0};
})()
'@
  Assert-True ($backup.version -eq 4 -and $backup.templates -ge 5 -and $backup.library -gt 20 -and $backup.content -gt 10 -and [bool]$backup.roundtrip) "完整备份包含模板、版本、节点、内容库和事件内容树，并可校验读回"
  Assert-True ($backup.after.eventTemplates -eq $backup.before.eventTemplates * 2 -and $backup.after.templateNodes -eq $backup.before.templateNodes * 2 -and $backup.after.contentLibraryItems -eq $backup.before.contentLibraryItems * 2 -and $backup.after.eventContentNodes -eq $backup.before.eventContentNodes * 2 -and $backup.after.assetRefs -gt $backup.before.assetRefs) "追加恢复会完整复制模板体系、内容库与事件内容树，并重映射节点素材引用"
  Assert-True ([bool]$backup.legacy) "备份格式同时识别 v1 旧数据包，并为新增结构提供空集合兼容"

  $errors=$script:events | Where-Object { $_.method -eq "Runtime.exceptionThrown" -or ($_.method -eq "Runtime.consoleAPICalled" -and $_.params.type -eq "error") -or ($_.method -eq "Log.entryAdded" -and $_.params.entry.level -eq "error") }
  Assert-True ($errors.Count -eq 0) "完整交互流程无控制台错误或未捕获异常"
  Write-Host "";Write-Host "Life Workshop content engine passed: $passed checks."
} finally {
  if($script:ws){try{$script:ws.Dispose()}catch{}}
  if($process){try{Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue}catch{}}
  if(Test-Path -LiteralPath $profile){Remove-Item -LiteralPath $profile -Recurse -Force -ErrorAction SilentlyContinue}
}
