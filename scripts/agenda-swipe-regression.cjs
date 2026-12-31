// Exercise the real row handlers with isolated hook state, no browser or database.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const source = fs.readFileSync("src/components/AgendaSwipe.tsx", "utf8");
const code = ts.transpileModule(source, {
  fileName: "AgendaSwipe.tsx",
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const calls = [], prompts = [];
let accept = false;
const store = {
  deleteEvent: async id => calls.push(["event",id]),
  deleteImportantEvent: async id => calls.push(["important",id]),
};
function row(props) {
  let i = 0;
  const slots = [];
  const deps = {
    react: {
      useEffect() {},
      useRef(value) { return slots[i++] ??= { current:value }; },
      useState(initial) {
        const index=i++;
        return [slots[index] ??= initial, next => { slots[index]=next; }];
      },
    },
    "../store": { useAppStore:{getState:()=>store} },
    "react/jsx-runtime": require("react/jsx-runtime"),
    "lucide-react": require("lucide-react"),
    "./AgendaSwipe.css": {},
  };
  const out = {};
  new Function("exports","require","window",code)(out,name=>deps[name],{
    confirm(text) { prompts.push(text); return accept; },
    alert(text) { throw Error(text); },
  });
  function render() {
    i=0;
    const root=out.AgendaSwipe(props).props;
    const [front,action]=root.children;
    return {front:front.props, action:action?.props, open:root["data-open"]};
  }
  function swipe(dx,dy=0,cancel=false) {
    const {front} = render();
    let captured=false, blocked=false;
    const event={pointerId:7,button:0,isPrimary:true,currentTarget:{setPointerCapture(){captured=true;}}};
    front.onPointerDown({...event,clientX:150,clientY:44});
    const moved={...event,clientX:150+dx,clientY:44+dy};
    front.onPointerMove(moved);
    if (cancel) front.onPointerCancel({...moved,type:"pointercancel"});
    else front.onPointerUp({...moved,type:"pointerup"});
    render().front.onClickCapture({detail:1,preventDefault(){blocked=true;},stopPropagation(){},target:{closest:()=>null}});
    return {captured,blocked,open:render().open};
  }
  return { render, swipe };
}

const event={id:"shared",date:"2022-09-01",title:"入学",eventType:"anniversary",specialConfig:{yearly:true}};
const reminder={id:"shared",startDate:"2027-09-01",title:"开学",builtIn:true};
const local=row({event});
assert.deepEqual(local.swipe(-2,3),{captured:false,blocked:false,open:false});
assert.deepEqual(local.swipe(-28,62),{captured:false,blocked:true,open:false});
assert.equal(local.swipe(-25).open,false);
assert.equal(local.swipe(-100,0,true).open,false);
assert.deepEqual(local.swipe(-100,4),{captured:true,blocked:true,open:true});
assert.equal(local.swipe(80).open,false);
assert.equal(local.swipe(-108).open,true);
assert.equal(prompts.length,0,"sliding never confirms or deletes");
local.render().action.onClick();
assert.match(prompts.at(-1),/2022-09-01.*\n.*原始纪念日.*\n.*照片和附件原件保留/);
assert.deepEqual(calls,[],"cancelled");
assert.equal(local.render().open,false);
accept=true;
local.swipe(-108);
local.render().action.onClick();
assert.deepEqual(calls,[["event","shared"]]);
const globalRow=row({reminder});
globalRow.swipe(-88);
globalRow.render().action.onClick();
assert.match(prompts.at(-1),/全局重要事项/);
assert.deepEqual(calls,[["event","shared"],["important","shared"]]);
for(const args of [{},{event,reminder},{event,disabled:true}]) {
  const locked=row(args);
  assert.equal(locked.swipe(-108).open,false);
  assert.equal(locked.render().action,undefined);
}
console.log("Agenda gestures, cancellation, ID isolation, annual reminders, confirmation and multi-select guards passed");
