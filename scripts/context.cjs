// Routing, structured project-state queries/claims, structural audit and documentation checks.
const fs=require("node:fs"),path=require("node:path"),cp=require("node:child_process");
const root=path.resolve(__dirname,"..");
process.chdir(root);
const stateTool=require("./project-state.cjs");
const read=p=>fs.readFileSync(p,"utf8").replace(/^\uFEFF/,"").replaceAll("\r","");
const git=(...args)=>cp.execFileSync("git",args,{encoding:"utf8",maxBuffer:16e6});
const topics={
 ui:["DESIGN_SYSTEM INTERACTION","ui"],
 timeline:["INTERACTION ARCHITECTURE","timeline regression"],
 mobile:["DESIGN_SYSTEM INTERACTION","responsive regression"],
 bug:["KNOWN_ISSUES FEATURES","bugfix regression"],
 data:["DATA_MODEL ARCHITECTURE DECISIONS","workflow regression"],
 studio:["FEATURES DATA_MODEL INTERACTION","workflow responsive"],
 test:["TESTING KNOWN_ISSUES","regression"],
 handoff:["CHANGELOG DECISIONS KNOWN_ISSUES","handoff"],
 takeover:["HANDOFF CURRENT_STATE KNOWN_ISSUES","takeover"],
 claim:["CURRENT_STATE HANDOFF","claim"],
 review:["TESTING DECISIONS KNOWN_ISSUES","review-merge"],
 dev:["PRODUCT FEATURES ARCHITECTURE","workflow"]
};
const docs="PRODUCT ARCHITECTURE DESIGN_SYSTEM INTERACTION FEATURES DATA_MODEL DECISIONS KNOWN_ISSUES CHANGELOG CURRENT_STATE TESTING HANDOFF MODULARIZATION_PROPOSAL PARALLEL_DEVELOPMENT".split(" ").map(n=>"docs/"+n+".md");
const skills=[...new Set(Object.values(topics).flatMap(v=>v[1].split(" ")))].map(s=>".agents/skills/lw-"+s+"/SKILL.md");
const mode=process.argv[2]||"dev";
function check(){
 const yaml=require("yaml"),files=["AGENTS.md","README.md",...docs,...skills],issues=[];
 for(const file of files){
 if(!fs.existsSync(file)){issues.push("missing "+file);continue}
 const body=read(file);
 if(!body.trim()||body.includes("\uFFFD"))issues.push("empty/encoding "+file);
 for(const m of body.matchAll(/\]\(([^)\s]+)\)/g)){
 const link=m[1].split("#")[0];if(!link||/^https?:/.test(link))continue;
 const target=path.resolve(path.dirname(file),link);
 if(!target.startsWith(root+path.sep)||!fs.existsSync(target))issues.push(file+" -> "+link);
 }
 if(skills.includes(file)){
 const front=yaml.parse(body.match(/^---\n([\s\S]+?)\n---\n/)?.[1]||"");
 if(front?.name!==path.basename(path.dirname(file))||!front?.description?.trim())issues.push("frontmatter "+file);
 for(const title of ["触发","步骤","约束","验收","禁止"])if(!body.includes("## "+title))issues.push(file+" missing "+title);
 }
 if(file!=="AGENTS.md"&&!read("AGENTS.md").includes("("+file+")"))issues.push("index "+file);
 }
 const db=read("src/db.ts"),version=Math.max(...Array.from(db.matchAll(/this\.version\((\d+)\)/g),m=>+m[1]));
 const backup=read("src/backup.ts").match(/BACKUP_VERSION = (\d+)/)?.[1];
 const legacyRoutes=Array.from(read("src/App.tsx").matchAll(/<Route path="([^"]+)"/g),m=>"/"+m[1]);
 const moduleRoutes=JSON.parse(read("src/modules/registry.json")).modules.map(m=>m.route.startsWith("/")?m.route:"/"+m.route);
 const routes=[...new Set([...moduleRoutes,...legacyRoutes])];
 for(const tag of ["Dexie v"+version,"备份 v"+backup])if(!read("docs/DATA_MODEL.md").includes(tag))issues.push("review "+tag);
 for(const route of routes)if(!read("docs/FEATURES.md").includes("`"+route+"`"))issues.push("route "+route);
 if(!read("AGENTS.md").includes("(docs/project-state.json)"))issues.push("project-state not indexed in AGENTS.md");
 try{for(const issue of stateTool.validateState(stateTool.readState(),{root}))issues.push("project-state: "+issue)}catch(error){issues.push("project-state: "+error.message)}
 if(issues.length){console.error(issues.join("\n"));process.exitCode=1}
 else console.log(files.length+" files, local links, "+skills.length+" skills, "+routes.length+" named routes, schema markers and project-state OK");
}
function audit(){
 const ts=require("typescript");
 const paths=git("ls-files","-co","--exclude-standard","-z").split("\0").filter(p=>p&&fs.existsSync(p)&&/\.(?:tsx?|jsx?|mjs|cjs|css|ps1|java|gradle|sql|toml|xml|html|md|webmanifest|json|properties)$/.test(p));
 const src=paths.filter(p=>p.startsWith("src/")),imports=new Map(),hooks=new Set(),used=new Set();
 let lines=0;
 for(const p of paths){
 const body=read(p);lines+=body.split("\n").length;
 if(p.startsWith("scripts/")&&p.endsWith(".ps1"))for(const m of body.matchAll(/\[(data-[\w-]+)/g))used.add(m[1]);
 if(!p.startsWith("src/"))continue;
 for(const m of body.matchAll(/\bdata-[\w-]+/g))hooks.add(m[0]);
 if(!/\.tsx?$/.test(p))continue;
 const ast=ts.createSourceFile(p,body,ts.ScriptTarget.Latest,true);
 const deps=ast.statements.filter(ts.isImportDeclaration).map(n=>n.moduleSpecifier.text).filter(d=>d.startsWith(".")).map(d=>path.posix.join(path.posix.dirname(p),d));
 imports.set(p,deps);
 if(process.argv.includes("--map"))console.log(p,body.split("\n").length,deps.join(" "));
 }
 const seen=new Set();
 function visit(p){if(seen.has(p))return;seen.add(p);for(const d of imports.get(p)||[]){const f=[d,d+".tsx",d+".ts",d+"/index.ts"].find(v=>src.includes(v));if(f)visit(f)}}
 visit("src/main.tsx");
 console.log({files:paths.length,lines,src:src.length,staticReach:seen.size,review:src.filter(p=>!seen.has(p)),possibleStaleHooks:[...used].filter(s=>!hooks.has(s))});
 console.log("Static imports and literal selectors only. Review dynamic references manually.");
}
if(mode==="check")check();
else if(mode==="audit")audit();
else if(require("./parallel.cjs").commands.has(mode))require("./parallel.cjs").cli(process.argv.slice(2));
else if(["status","tasks","task","features","feature","lookup","intake","message","events"].includes(mode))stateTool.cli(process.argv.slice(2));
else{
 const queue=new Set(["AGENTS.md","docs/CURRENT_STATE.md"]);
 for(const t of process.argv.length>2?process.argv.slice(2):[mode]){
 if(!Object.hasOwn(topics,t)){console.error("Use board, plan, start, check-scope, submit, integrate, recover, resume, park, check, audit, project-state commands (status/sync/tasks/task/features/feature/lookup/intake/claim/worktree/release/heartbeat/progress/message/events/transition/reassign) or "+Object.keys(topics).join(" "));process.exitCode=1;continue}
 const [documents,rules]=topics[t];
 documents.split(" ").forEach(n=>queue.add("docs/"+n+".md"));rules.split(" ").forEach(n=>queue.add(".agents/skills/lw-"+n+"/SKILL.md"));
 }
 console.log("Read in order (paths only)\n"+[...queue].join("\n"));
 console.log(git("status","--short","--branch"));
}
