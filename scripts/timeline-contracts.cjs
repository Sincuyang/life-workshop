// Contract checks against actual SVG output. No DOM, app startup or user data.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const ts = require("typescript");
const {createElement} = require("react");
const {renderToStaticMarkup} = require("react-dom/server");

function load(file, deps = {}) {
  const fileName = path.resolve(__dirname, "../src/features/timeline", file);
  const {outputText} = ts.transpileModule(fs.readFileSync(fileName, "utf8"), {
    fileName, compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX}
  });
  const result = {};
  new Function("exports", "require", outputText)(result, key => {
    if (key === "react/jsx-runtime") return require(key);
    assert.ok(Object.hasOwn(deps, key), "Unmapped dependency "+key);
    return deps[key];
  });
  return result;
}
const axis = load("coords.ts");
const {CardLinks} = load("CardLinks.tsx", {"./coords":axis});
const {buildAdaptiveScale} = load("adaptiveScale.ts", {"./coords":axis});
const day = "2028-02-29";
const near = (a,b) => assert.ok(Math.abs(a-b)<0.001, a+" != "+b);
let cases = 0;
for (const width of [360,390,767,768,1024,1440]) {
  for (const days of [7,30,91,365]) {
    const camera = axis.yearView(width,640,day,days);
    const {zoom,panX,panY} = camera;
    near(axis.dateToAxisX(day)*zoom+panX,width/2);
    near(axis.AXIS.y*zoom+panY,320);
    const scale = buildAdaptiveScale(zoom,-panX/zoom,(width-panX)/zoom);
    if (days===7) assert.ok(scale.labels.some(l=>l.text==="29日"), "Leap day missing");
    for (const fixed of [true,false]) for (const selected of [true,false]) {
      const scale = zoom*axis.cardVisualScale(zoom,fixed);
      for (const [left,top] of [[12,60],[width/2-12,400],[width-98,309]]) {
        const point = axis.screenToWorld(left+17,top+39,{left:17,top:39},camera);
        const e = {id:"probe",date:day,width:160,height:80,...point};
        const html = renderToStaticMarkup(createElement(CardLinks, {
          events:[e],camera,scale,selectedId:selected?e.id:null,dark:fixed
        }));
        const link = html.match(/<path [^>]*data-event-connector="probe"[^>]*>/g);
        assert.equal(link?.length,1);
        assert.equal(Number(link[0].match(/stroke-width="([^"]+)"/)[1]),selected?3.5:2.25);
        const coords = link[0].match(/ d="([^"]+)"/)[1].match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi).map(Number);
        near(coords[0],width/2); near(coords[1],320);
        const [x,y] = coords.slice(-2);
        const right=left+e.width*scale, bottom=top+e.height*scale;
        assert.ok(x>=left-.001 && x<=right+.001 && y>=top-.001 && y<=bottom+.001);
        near(Math.min(Math.abs(x-left),Math.abs(x-right),Math.abs(y-top),Math.abs(y-bottom)),0);
        cases++;
      }
    }
  }
}
console.log(cases+" SVG connector cases passed (screen coordinates, spans, leap day, edge contact and stroke)");

