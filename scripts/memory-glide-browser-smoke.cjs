// Run against a local Vite with AgentBrowserTests/Run.ps1. All fixtures are isolated.
const assert = require("node:assert/strict");
const {browser, until, sleep} = require("./explore-persistence-browser-smoke.cjs");

async function exercise({js, navigate, send, click, shot}) {
  await navigate("/timeline");
  const wait = (exp, label) => until(() => js(exp), label);
  await wait("!!document.querySelector('[data-mobile-enter-showcase]')", "timeline");
  await js(`(async()=>{
    const {useAppStore:store}=await import('/src/store.ts');
    const state=store.getState, one=s=>document.querySelector(s);
    const canvas=document.createElement("canvas"); canvas.width=380; canvas.height=300;
    const c=canvas.getContext('2d');
    c.fillStyle="#acd1da";c.fillRect(0,0,380,300);
    c.fillStyle="#fff7c4";c.beginPath();c.arc(232,85,38,0,2*Math.PI);c.fill();
    for(const [n,color] of ["#609995","#325e69","#23485a"].entries()){
      c.fillStyle=color;c.beginPath();c.moveTo(0,300);
      for(let x=0;x<=380;x++)c.lineTo(x,156+n*50+32*Math.sin(x/65+n));
      c.lineTo(380,300);c.fill();
    }
    const photo=new File([await new Promise(r=>canvas.toBlob(r))],"山湖.png",{type:"image/png"});
    const record=await state().createEvent({title:"山湖散步",category:"生活",date:"2024-08-01",
      occurrenceStatus:"occurred",description:"沿湖走了一圈",tags:[],files:[photo]});
    const events=Array.from({length:8*21},(_,i)=>({...record,id:"glide-"+i,
      date:(2018+Math.floor(i/21))+"-"+String(1+Math.floor(i%21/2)).padStart(2,"0")+"-"+(i%2?"22":"08"),
      title:i%3===0?"林间小路":"山湖散步",stickers:[{glyph:i%3===0?"🌿":"🏕️"}],
      ...(i%3===0?{coverAssetId:undefined,assetIds:[],contentType:"text"}:{})}));
    store.setState({events,importantEvents:[],selectedEventId:null});
    const stage=()=>one(".mw-stage").getBoundingClientRect();
    const xy=()=>{
      const s=stage();
      const cards=[...document.querySelectorAll(".mw-card")].map(node=>node.getBoundingClientRect())
        .filter(b=>b.top>=s.top&&b.bottom<=s.bottom&&b.left<s.right-30&&b.right>s.left+30)
        .sort((a,b)=>a.top-b.top);
      const b=cards.find(b=>b.right>s.left+s.width*.5&&b.left<s.left+s.width*.8)||cards[0];
      if(!b)throw Error("no visible card");
      return {x:Math.min(s.right-18,Math.max(s.left+18,b.left+b.width/2)),y:b.top+b.height/2};
    };
    const pos=()=>+one('[data-showcase-position] input').value;
    const top=()=>parseFloat(one('.mw-scroll').style.top);
    window.test={one,xy,pos,top,stage,state,store,before:JSON.stringify(state().events)};
  })()`);
  await click("[data-mobile-enter-showcase]");
  await wait("!!test.one('[data-memory-layout-select]')","showcase");
  const layout = async (mode,rule) => {
    await js(`(()=>{const e=test.one('[data-memory-layout-select]');e.value="${mode}";
      e.dispatchEvent(new Event("change",{bubbles:true}))})()`);
    await wait(`test.one('.mw')?.dataset.memoryLayout==='${mode}' && !!test.one('.mw-card')`, mode);
    if(await js(`test.one('.mw').dataset.rule!=='${rule}'`))
      await click(".mw-segment button:"+(rule==="even"?"last":"first")+"-child");
    await wait(`test.one('.mw')?.dataset.rule==='${rule}' && !!test.one('.mw-card')`,rule);
    await sleep(220);
  };
  const touch=(type,...points)=>send("Input.dispatchTouchEvent",{type,touchPoints:points});
  async function flick(vertical=false,hold=0,notify=false){
    const p=await js("test.xy()");
    await touch("touchStart",p);
    for(let i=1;i<=5;i++){
      await touch("touchMove",{x:p.x-(vertical?2:20)*i,y:p.y-(vertical?18:1)*i});
    }
    if(hold)await sleep(hold);
    await touch("touchEnd");
    await sleep(45);
    const measure=vertical?"test.top()":"test.pos()";
    if(notify){
      await js("test.store.setState({})");
      await sleep(60);
    }
    const first=await js(measure);
    await sleep(135);
    return await js(measure)-first;
  }
  const caught=async()=>{
    const p=await js("test.xy()");
    await touch("touchStart",p);
    await sleep(45);
    const a=await js("test.pos()");
    await touch("touchEnd");
    await sleep(130);
    assert.equal(await js("test.pos()"),a,"tap brakes the glide");
    assert.equal(await js("!!test.one('[role=dialog]')"),false,"braking must not open a card");
  };
  const results={};
  for(const mode of ["bottom","single","wall"]){
    for(const rule of ["even","strict"]){
      await layout(mode,rule);
      if(mode==="single"&&rule==="even")await shot("single");
      const dx=await flick();
      results[mode+"-"+rule]=dx;
      console.log(mode,rule,"slider change after release",dx);
      await caught();
    }
  }
  await layout("wall","even");
  results.vertical=await flick(true);
  console.log("wall vertical thumb change",results.vertical);
  await sleep(1550);
  assert.ok(Object.values(results).every(v=>v>0),JSON.stringify(results));
  await layout("single","even");
  assert.equal(await flick(false,180),0,"holding still before release");
  const p=await js("test.xy()");
  await touch("touchStart",p);
  await sleep(150);
  const pressed=await js(`(()=>{
    const anchor=test.one('.mw-anchor[data-pressed]');
    const scale=el=>new DOMMatrix(getComputedStyle(el).transform).a;
    return anchor && [scale(anchor),scale(anchor.querySelector('.mw-glyphs'))];
  })()`);
  assert.ok(pressed && pressed[0]<1 && pressed[1]<pressed[0],"card and glyph press: "+pressed);
  await js("test.store.setState({})");
  await sleep(75);
  assert.ok(await js("!!test.one('.mw-anchor[data-pressed]')"),"background notification during press");
  await touch("touchCancel");
  await sleep(350);
  assert.ok(await js("!test.one('[data-pressed]') && [...document.querySelectorAll('.mw-anchor,.mw-glyphs')].every(n=>getComputedStyle(n).transform==='none')"),"cancel clears press");
  await touch("touchStart",p);
  await touch("touchEnd");
  await wait("!!test.one('[role=dialog]')","tap opens card");
  await click("[role=dialog]>button:last-child");
  await sleep(300);
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  assert.equal(await flick(),0,"reduce motion");
  await touch("touchStart",await js("test.xy()"));
  await sleep(150);
  assert.equal(await js("getComputedStyle(test.one('.mw-anchor[data-pressed]')).transform"),"none");
  await touch("touchCancel");
  await send("Emulation.setEmulatedMedia",{features:[]});
  for(const [width,height,mode] of [[844,390,"single"],[820,1024,"wall"],[1180,820,"bottom"]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,mobile:true,deviceScaleFactor:2});
    await layout(mode,"even");
    assert.ok(await flick(false,0,true)>0,mode+" "+width+" glide survives unrelated store notification");
    await caught();
    const z="Number(test.one('input[aria-label=展示缩放]').value)";
    const zoom=await js(z);
    const {x,y}=await js("(()=>{const r=test.stage();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
    const fingers=d=>[{id:0,x:x-d,y},{id:1,x:x+d,y}];
    await touch("touchStart",...fingers(55));
    await touch("touchMove",...fingers(86));
    await touch("touchEnd");
    await sleep(150);
    assert.ok(await js(z)>zoom && !await js("!!test.one('[data-pressed]')"),"pinch clears press");
    console.log("PASS",width,height,mode,"flick, brake, pinch");
  }
  assert.ok(await js("JSON.stringify(test.state().events)===test.before"),"viewing preserves event records");
  console.log("PASS memory glide",results);
}
browser(390,844,true,"glide-"+Date.now(),exercise).catch(error=>{console.error(error);process.exitCode=1;});
