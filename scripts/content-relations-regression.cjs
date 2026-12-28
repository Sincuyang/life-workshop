const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function load(name, imports = {}) {
  const api = {};
  const code = ts.transpile(fs.readFileSync("src/lib/" + name + ".ts", "utf8"),
    { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2020 });
  new Function("exports", "require", code)(api, path => imports[path]);
  return api;
}
const { buildRelations, relationNeighborhood, relationKey: key } = load("contentRelations", {
  "./assetUsage":load("assetUsage"),
});

const event = {id:"e", title:"Trip", collectionId:"c", workspaceId:"ws", date:"2025-08-02", coverAssetId:"a"};
const asset = {id:"a", name:"Photo"};
const member = {kind:"asset", id:"a"};
const theme = (id, ...members) => ({id, name:id, members, workspaceId:"ws"});
const input = {
  workspace:{id:"ws",name:"Life"},
  collections:[{id:"c",workspaceId:"ws",name:"A"},{id:"d",workspaceId:"ws",name:"B"},{id:"s",workspaceId:"private",name:"SECRET"}],
  events:[event,{...event,id:"foreign",workspaceId:"private",collectionId:"s",title:"SECRET"},
    {...event,id:"mixed",workspaceId:"private",title:"SECRET"},
    {...event,id:"friend",title:"Walk",coverAssetId:undefined,studioId:"work"}],
  assets:[asset,{id:"b",name:"PDF"},{id:"c",name:"New file"}],
  assetRefs:[{eventId:"e",assetId:"a"},{eventId:"e",assetId:"a"},{eventId:"gone",assetId:"a"},
    {eventId:"foreign",assetId:"a"},{eventId:"e",assetId:"b",targetType:"contentNode",targetId:"field"},
    {eventId:"",assetId:"b",targetType:"libraryItem",targetId:"option"}],
  contentRelations:[{sourceEventId:"friend",targetType:"event",targetId:"e",relationType:"evidence"}],
  importantEvents:[{id:"p",title:"Birthday",startDate:"2025-03-03"}],
  contentLibraryItems:[{id:"option",kind:"option",name:"Cap"}],
  eventContentNodes:[{id:"field",eventId:"e",title:"Photos",selections:[{libraryItemId:"option"}]}],
  presentations:[{id:"show",name:"Ocean",display:{background:{type:"image",imageAssetId:"a"}}}],
  works:[{id:"work",name:"Journal",collectionId:"c",cards:[
    {title:"Trail",source:{type:"event",id:"e"},materialIds:["option"],fileIds:["b","vanished"]},
    {title:"Independent copy",photo:"data:image/png;base64,DUMMY"},
  ]},{id:"work",name:"Portraits",collectionId:"d",cards:[{title:"Photo spread",source:{type:"asset",id:"a"}}]},
  {id:"work",name:"SECRET",collectionId:"s",cards:[{title:"SECRET",source:{type:"asset",id:"a"}}]}],
  themes:[
    theme("journey",{kind:"event",id:"e"},{kind:"plan",id:"p"}),
    {...theme("gallery",member),cover:member},
    {...theme("archived",member),archivedAt:"past"},
    {...theme("removed",member),deletedAt:"past"},
    {...theme("foreign",member),workspaceId:"private",name:"SECRET"},
    theme("refs",{kind:"event",id:"foreign"},{kind:"work",collectionId:"s",id:"work"}),
  ],
};
const original = structuredClone(input);
const graph = buildRelations(input);
const neighbors = center => relationNeighborhood(graph, center);
const lines = center => new Map(neighbors(center).map(item=>[item.node.key,item]));
const photo = lines("asset:a");
assert.equal(neighbors("asset:a").filter(item=>item.node.key==="event:e").length,1);
assert.equal(photo.get("event:e").reasons.length,2);
assert.equal(photo.get("theme:gallery").reasons.length,2);
assert.equal(photo.get("theme:gallery").via.length,0);
assert.equal(photo.get("theme:journey").via[0].key,"event:e");
assert.equal(photo.get("theme:removed").node.status,"recycled");
assert.equal(photo.get("theme:archived").node.status,"archived");
assert.equal(photo.get("event:gone").node.status,"missing");
assert.equal(photo.get("scheme:show").node.title,"Ocean");
assert.equal(photo.has("collection:c"),false);
assert.equal(photo.get(key("work","work","c")).via[0].id,"e");
assert.equal(photo.get(key("work","work","d")).via.length,0);
assert.equal(lines("event:friend").get(key("work","work","c")).node.title,"Journal");
assert.equal(lines("event:friend").get("event:e").direction,"sources");
assert.equal(lines("theme:journey").get("asset:a").direction,"sources");
assert.equal(lines("theme:journey").get("plan:p").node.title,"Birthday");
assert.equal(lines("asset:b").get("option:option").node.title,"Cap");
assert.equal(lines("asset:b").get("event:e").reasons[0],"内容字段 · Photos");
assert.equal(lines(key("work","work","c")).get("asset:vanished").node.status,"missing");
assert.equal(lines("theme:refs").get("event:foreign").node.status,"missing");
assert.ok(!JSON.stringify([...graph.nodes.values()]).includes("SECRET"));
assert.ok(!JSON.stringify([...graph.nodes.values()]).includes("DUMMY"));
assert.deepEqual(neighbors("theme:removed"),[]);
assert.deepEqual(neighbors("asset:c"),[]);
assert.deepEqual(input,original);
const without = buildRelations({...input,events:input.events.slice(1)});
const related = relationNeighborhood(without,"asset:a");
assert.ok(!related.some(item=>item.node.key==="theme:journey"));
assert.equal(related.find(item=>item.node.key==="event:e").node.status,"missing");
assert.equal(relationNeighborhood(buildRelations({...input, assets:[{...asset,name:"Updated"}]}),"event:e")
  .find(item=>item.node.key==="asset:a").node.title,"Updated");
console.log("PASS content relations: original IDs, roles, two-way paths, duplicate works, archived/missing sources, workspace boundaries, live edits and non-mutation");

