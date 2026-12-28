const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const yaml = require("yaml");

function load(path, imports={}) {
  const code=ts.transpile(fs.readFileSync("src/"+path,"utf8"),{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,
  });
  const exported={};
  new Function("exports","require",code)(exported,key=>imports[key]);
  return exported;
}
const studio=load("lib/studio.ts",{yaml});
const ai=load("lib/aiImport.ts",{yaml});
const assistant=load("lib/assistant.ts",{"./studio":studio,"./aiImport":ai});

// Component handler regression with isolated hook state. Parsing, graph checks,
// blueprint round trips and React elements are real. No browser storage or network.
function editor(props) {
  let cursor=0, elements=[];
  const slots=[];
  const hooks={
    useMemo:fn=>fn(),useEffect:()=>{},
    useRef(initial){const index=cursor++;return slots[index]??={current:initial}},
    useState(initial){
      const index=cursor++;
      if(!(index in slots))slots[index]=typeof initial==="function"?initial():initial;
      return [slots[index],next=>{slots[index]=typeof next==="function"?next(slots[index]):next}];
    },
  };
  const {Assistant}=load("pages/Assistant.tsx",{
    react:hooks,"react/jsx-runtime":require("react/jsx-runtime"),
    "../lib/studio":studio,"../lib/assistant":assistant,"../lib/aiImport":ai,
    "../lib/blueprint":load("lib/blueprint.ts",{yaml}),
    "../lib/canvasProfiles":load("lib/canvasProfiles.ts"),
    "../features/timeline/materials":{symbols:[],bondSymbols:[]},
    "../features/timeline/useCatalog":{useCatalog:()=>({items:new Map()})},
  });
  function visit(el){
    if(Array.isArray(el))return el.forEach(visit);
    if(!el?.props)return;
    elements.push(el);
    visit(el.props.children);
  }
  function render(){cursor=0;elements=[];visit(Assistant(props))}
  function find(key){return elements.find(el=>el.props["data-"+key] || el.props["aria-label"]===key || el.props.children===key)}
  function click(key){
    const el=find(key);
    assert(el && !el.props.disabled && el.props.onClick,"expected active control "+key);
    el.props.onClick();
    render();
  }
  function input(key,value){find(key).props.onChange({target:{value}});render()}
  const prompt=()=>elements.find(el=>el.type==="textarea"&&el.props.readOnly).props.value;
  render();
  return {render,find,click,input,prompt};
}

async function run(){
  const root={id:"local-card",title:"私有标题",note:"私有备注",date:"2025-06-14",icon:"🌱",x:44,y:78,size:1,
    source:{type:"event",id:"private-ref"},fields:[{name:"备用",value:"私有字段"}],
    photo:"data:image/png;base64,AA==",itemIds:["private-option"]};
  const board={mode:"人生树",treeTemplate:"目标成长树",name:"私有作品",style:studio.skin(3),
    cards:[root,{id:"child",parent:root.id,title:"私有子节点",icon:"✦",date:"",note:"",x:75,y:170,size:1}],
    wires:[{from:root.id,to:"child"}]};
  const workflows=[
    {id:"route",name:"成长路线",board:{...board,mode:"成长路线",treeTemplate:undefined}},
    {id:"tree",name:"目标成长树",board},
    {id:"custom",name:"私有模板",board:{...board,mode:"自由画布",treeTemplate:undefined}},
  ];
  const previous=JSON.stringify(workflows);
  let applied=0,closed=0,saved,created,blocked=true;
  const ui=editor({original:board,selectedId:root.id,workflows,
    apply(){applied++;return true},close(){closed++},
    saveWorkflow(b){if(blocked)throw Error("保存受阻");saved=b},
    create(b){if(!created && blocked)throw Error("创建失败");created=b},
  });
  assert(ui.find("ai-local-actions"));
  ui.input("创作需求","旧会话私有需求");
  ui.click("assistant-workflow");
  assert.equal(ui.find("assistant-recipe").props.value,"route");
  assert.match(ui.prompt(),/成长路线/);
  ui.input("assistant-recipe","custom");
  assert.match(ui.prompt(),/自由画布/);
  ui.input("assistant-recipe","tree");
  assert.match(ui.prompt(),/"parent":"step-1"/);
  assert.doesNotMatch(ui.prompt(),/私有|local-card|private-ref|private-option|base64|2025-06-14/);
  ui.click("修改当前作品");
  assert.equal(ui.find("创作需求").props.value,"旧会话私有需求");
  ui.click("assistant-workflow");ui.input("assistant-recipe","tree");
  ui.click("填入示例");ui.click("解析并预览");
  assert(ui.find("ai-preview"));
  assert(!ui.find("ai-apply"));
  ui.click("assistant-save-workflow");
  assert(ui.find("ai-import-error"));
  assert.equal(closed,0);
  blocked=false;ui.click("assistant-save-workflow");await Promise.resolve();ui.render();
  assert(ui.find("assistant-save-workflow").props.disabled);
  assert.equal(saved.treeTemplate,"目标成长树");
  assert.equal(saved.cards[0].title,"明确目标");
  assert.equal(saved.cards[1].parent,saved.cards[0].id);
  assert.deepEqual(saved.wires,[{from:"step-1",to:"step-2"}]);
  assert.equal(saved.cards[0].x,root.x);
  assert.deepEqual(saved.cards[0].itemIds,["private-option"]);
  saved.cards[0].title="修改预览的另存结果";
  blocked=true;ui.click("assistant-create-work");
  assert(ui.find("ai-import-error"));
  assert.equal(closed,0);
  blocked=false;ui.click("assistant-create-work");await Promise.resolve();
  assert.equal(created.cards[0].title,"明确目标");
  assert.equal(closed,1);
  assert.equal(applied,0);
  assert.equal(JSON.stringify(workflows),previous);

  const local=editor({original:board,selectedId:root.id,workflows,apply(){applied++;return true},close(){}});
  local.input("AI 回复",'{"cards":[{"id":"local-card","note":"新说明"}]}');
  local.click("解析并预览");local.click("ai-apply");
  assert.equal(applied,1);
  assert.equal(JSON.stringify(workflows),previous);
  let pack;
  const market=editor({install:p=>pack=p,close(){},workflows});
  assert(!market.find("assistant-workflow"));
  market.click("填入示例");market.click("解析并预览");
  assert(market.find("ai-pack-preview"));
  market.click("检查重名并进入安装页");
  assert.equal(pack.name,"大学求职");
  console.log("PASS assistant workflow handlers · privacy, tree and route presets, copies, failed saves, local edits and Market");
}
run().catch(error=>{console.error(error);process.exitCode=1});

