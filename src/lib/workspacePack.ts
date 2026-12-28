import {db} from "../db";
import {blueprint,type Board} from "./studio";
import {exportMaterialBundle, parseMaterialBundle, planMaterialBundle, type MaterialBundle, type MaterialSource} from "./materialBundle";
import {importRecipeBoard,recipeShelf,saveRecipe,changeRecipe,type CreativeRecipe} from "./creativeRecipes";

const format="life-workshop.workspace-pack";
export const packLimit=24_000_000;
type Item=MaterialBundle["library"][number];
type Linked=Board["cards"][number]&{materialIds?:string[]};
type Row=MaterialSource["contentLibraryItems"][number];
type RecipeData={board:ReturnType<typeof blueprint>;links:Record<string,number[]>};
type Pack={format:typeof format;version:1;materials:MaterialBundle;recipes:RecipeData[]};
function ensure(ok:unknown,message:string):asserts ok {if(!ok)throw Error(message)}
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);

function children(rows:Row[]){
  const index=new Map<string|null,Row[]>();
  for(const row of rows){
    let group=index.get(row.parentId);
    if(!group)index.set(row.parentId,group=[]);
    group.push(row);
  }
  for(const group of index.values())group.sort((a,b)=>a.sortOrder-b.sortOrder);
  return index;
}

// Option numbers are local to this file, in depth-first order. No foreign database keys.
function optionsOf(row:Row,index:Map<string|null,Row[]>,out:string[]){
  if(row.kind==="option")out.push(row.id);
  for(const child of index.get(row.id)??[])optionsOf(child,index,out);
}
function portableBoard(board:Board){
  // Older Studio blueprints may still forward local option IDs. Only links may carry references.
  const cards=board.cards.map(({materialIds,source,destination,fileIds,...card}:Linked)=>card);
  return blueprint({...board,cards});
}
export function exportPack(source:MaterialSource,templates:string[],recipes:CreativeRecipe[]){
  const materials=parseMaterialBundle(exportMaterialBundle(source,templates,true));
  const index=children(source.contentLibraryItems), options:string[]=[];
  for(const row of index.get(null)??[])optionsOf(row,index,options);
  const numbers=new Map(options.map((id,i)=>[id,i]));
  const pack:Pack={format,version:1,materials,recipes:recipes.map(({board})=>{
    const links:RecipeData["links"]=Object.create(null);
    for(const card of board.cards as Linked[]){
      if(card.materialIds?.length)links[card.id]=card.materialIds.map(id=>{
        const number=numbers.get(id);
        ensure(number!==undefined,"「"+board.name+"」含失效素材，请先修复引用或取消勾选此作品模板");
        return number;
      });
    }
    return {board:portableBoard(board),links};
  })};
  const text=JSON.stringify(pack,null,2);
  ensure(new Blob([text]).size<=packLimit,"素材包超过 24 MB，请减少勾选的作品模板");
  return text;
}

function parsePack(text:string){
  ensure(new Blob([text]).size<=packLimit,"单个素材包不能超过 24 MB");
  let data;
  try{data=JSON.parse(text)}catch{throw Error("请使用有效的 JSON 素材包")}
  ensure(object(data)&&data.format===format&&data.version===1&&Array.isArray(data.recipes),"请导入版本 1 的联合素材包");
  const materials=parseMaterialBundle(JSON.stringify(data.materials));
  return {materials,recipes:data.recipes.map((value:unknown)=>{
    ensure(object(value)&&object(value.links)&&object(value.board),"作品模板或引用格式有误");
    const board=importRecipeBoard(JSON.stringify(value.board));
    const links=new Map<string,number[]>();
    const ids=new Set(board.cards.map(c=>c.id));
    for(const [id,list] of Object.entries(value.links)){
      ensure(ids.has(id)&&Array.isArray(list)&&list.every(n=>Number.isSafeInteger(n)&&n>=0)&&new Set(list).size===list.length,"卡片或素材编号无效");
      links.set(id,list);
    }
    return {board,links};
  })};
}

function matches(item:Item,row:Row,index:Map<string|null,Row[]>):boolean{
  // Keep the same equality rules as planMaterialBundle, without exporting the destination.
  const fields=item.fields??[],items=item.children??[],children=index.get(row.id)??[];
  return item.kind===row.kind&&(item.description??"")===row.description&&!!item.archived===row.archived
    &&fields.length===row.fields.length&&fields.every((field,i)=>{
      const current=row.fields[i];
      return field.label===current.label&&field.type===current.type&&field.required===current.required
        &&field.placeholder===current.placeholder&&field.value===row.values[current.id];
    })&&items.length===children.length&&items.every((child,i)=>
      child.name===children[i].name&&matches(child,children[i],index));
}
function mappedOptions(bundle:MaterialBundle,rows:Row[],added:Row[]){
  const index=children([...rows,...added]),roots=new Map<string,Row[]>();
  for(const row of index.get(null)??[]){
    let same=roots.get(row.name);
    if(!same)roots.set(row.name,same=[]);
    same.push(row);
  }
  const used=new Set<string>(),options:string[]=[],targets:(string|null)[]=[];
  const generated=new Set(added.map(row=>row.id));
  function visit(row:Row){
    // New IDs change on each plan. Pin the exact IDs of all reused groups and options at preview.
    targets.push(generated.has(row.id)?null:row.id);
    if(row.kind==="option")options.push(row.id);
    for(const child of index.get(row.id)??[])visit(child);
  }
  for(const item of bundle.library){
    let match:Row|undefined;
    for(let i=1;i<=roots.size;i++){
      const same=roots.get(i===1?item.name:item.name+"（"+i+"）");
      if(!same)break;
      match=same.find(row=>!used.has(row.id)&&matches(item,row,index));
      if(match)break;
    }
    ensure(match,"素材树无法无损对应，已停止导入");
    used.add(match.id);
    visit(match);
  }
  return {options,targets};
}

function recipeKey(board:Board){
  return JSON.stringify([portableBoard({...board,name:""}),board.cards.map((c:Linked)=>c.materialIds??[])]);
}
export function planPack(text:string,source:MaterialSource,local:CreativeRecipe[]){
  const {materials,recipes}=parsePack(text);
  const {add,summary}=planMaterialBundle(materials,source);
  const {options,targets}=mappedOptions(materials,source.contentLibraryItems,add.contentLibraryItems);
  const newCategories=new Set(add.eventCategories.map(c=>c.id));
  for(const {categoryId} of add.eventTemplates)targets.push(categoryId&&!newCategories.has(categoryId)?categoryId:null);
  const existing=local.map(r=>({name:r.board.name,key:recipeKey(r.board)}));
  const insert:Board[]=[],skipped:string[]=[];
  let links=0;
  for(const {board,links:refs} of recipes){
    for(const card of board.cards as Linked[]){
      const list=refs.get(card.id);
      if(list?.length)card.materialIds=list.map(i=>{ensure(options[i],"作品引用了素材包之外的选项");links++;return options[i]});
    }
    const key=recipeKey(board),original=board.name;
    let n=1,name=original;
    while(existing.some(r=>r.name===name)&&!existing.some(r=>r.name===name&&r.key===key))name=original+"（"+(++n)+"）";
    if(existing.some(r=>r.name===name&&r.key===key)){skipped.push(name);continue}
    existing.push({name,key});insert.push({...board,name});
  }
  const count=summary.groups+summary.options+summary.workflows.length+insert.length;
  return {add,insert,summary:{...summary,recipes:insert.map(b=>b.name),skippedRecipes:skipped,links,count,targets}};
}

export async function importPack(text:string,collection:string,expected:ReturnType<typeof planPack>["summary"]){
  ensure(collection&&expected.count,"没有可导入的内容");
  const written:CreativeRecipe[]=[];
  const tables=[db.contentLibraryItems,db.eventCategories,db.eventTemplates,db.templateVersions,db.templateNodes];
  try{
    return await db.transaction("rw",tables,async()=>{
      const [contentLibraryItems,eventCategories,eventTemplates,templateVersions,templateNodes]=await Promise.all([
        db.contentLibraryItems.toArray(),db.eventCategories.toArray(),db.eventTemplates.toArray(),db.templateVersions.toArray(),db.templateNodes.toArray()
      ]);
      const shelf=recipeShelf(collection);
      ensure(!shelf.error,shelf.error);
      const {add,insert,summary}=planPack(text,{contentLibraryItems,eventCategories,eventTemplates,templateVersions,templateNodes},shelf.rows);
      ensure(JSON.stringify(summary)===JSON.stringify(expected),"内容已变化，请重新预览");
      await db.contentLibraryItems.bulkAdd(add.contentLibraryItems);
      await db.eventCategories.bulkAdd(add.eventCategories);
      await db.eventTemplates.bulkAdd(add.eventTemplates);
      await db.templateVersions.bulkAdd(add.templateVersions);
      await db.templateNodes.bulkAdd(add.templateNodes);
      for(const board of insert)written.push({id:saveRecipe(collection,board),board});
      return summary;
    });
  }catch(error){
    let failed=0;
    for(const row of written){
      try{await changeRecipe(collection,row,"delete")}catch{failed++}
    }
    if(failed)throw Error("素材未导入，另有 "+failed+" 份并发变动的作品模板未能回退，请在创作工作流检查");
    throw error;
  }
}
