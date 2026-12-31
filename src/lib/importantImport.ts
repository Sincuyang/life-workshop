import { parseDocument, stringify } from "yaml";
import { importantKindLabels, importantPriorityLabels, localDateKey } from "../importantEvents";
import type { ImportantEventInput } from "../types";

const example = {events:[{title:"提交摄影作品",kind:"deadline",priority:"P0",startDate:"2028-04-30",description:"核对投稿要求"}]};
export function importantPrompt(request:string, format:"JSON"|"YAML") {
  return [
    "请把我的需求整理成人生工坊的重要事项。今天是 "+localDateKey()+"。只输出一份 "+format+"，顶层为 events 数组，最多 100 项。",
    "title 必填。startDate 必填，endDate 可省略，格式 YYYY-MM-DD，范围 2000 至 2100 年，结束日期不得早于开始日期。日期无法确定时先问我，不要猜测。",
    "kind 选用 "+Object.entries(importantKindLabels).map(([k,v])=>k+"（"+v+"）").join("、")+"。priority 选 P0（最重要）、P1（重要）、P2（普通）。description 可选。不要添加其他字段。",
    "以下仅示范格式，不能作为我的事项导入。",
    format==="JSON"?JSON.stringify(example,null,2):stringify(example),
    "我的需求",request.trim()||"【请在这里填写事项与日期】"
  ].join("\n");
}

function object(value:unknown):value is Record<string,unknown> {
  return !!value && typeof value==="object" && !Array.isArray(value);
}
function validDate(value:string) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && value>="2000-01-01" && value<="2100-12-31" &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
}
function item(value:unknown,index:number):ImportantEventInput {
  const where="第 "+(index+1)+" 项";
  if(!object(value)) throw Error(where+"需要填写事项对象。");
  const extra=Object.keys(value).filter(k=>!["title","description","kind","priority","startDate","endDate"].includes(k));
  if(extra.length) throw Error(where+"含不支持的字段 "+extra.join("、"));
  function field(key:string, fallback="") {
    const raw=(value as Record<string,unknown>)[key];
    if(raw===undefined || (raw===null && key==="endDate")) return fallback;
    if(typeof raw!=="string") throw Error(where+"的 "+key+" 应为文本。");
    return raw.trim();
  }
  const title=field("title"),startDate=field("startDate"),endDate=field("endDate");
  if(!title) throw Error(where+"缺少标题 title。");
  if(!validDate(startDate) || (endDate && !validDate(endDate))) throw Error(where+"日期无效，请填写 2000 至 2100 年间的真实日期（YYYY-MM-DD）。");
  if(endDate && endDate<startDate) throw Error(where+"结束日期早于开始日期。");
  const kindText=field("kind","custom"),priorityText=field("priority","P1");
  const kind=(Object.keys(importantKindLabels) as ImportantEventInput["kind"][]).find(k=>k===kindText||importantKindLabels[k]===kindText);
  const priority=(Object.keys(importantPriorityLabels) as ImportantEventInput["priority"][]).find(k=>k===priorityText);
  if(!kind || !priority) throw Error(where+"类型或重要性无效，请对照提示词中的可选值。");
  return {title,startDate,endDate:endDate && endDate!==startDate?endDate:undefined,kind,priority,description:field("description")};
}

export function parseImportant(raw:string) {
  if(raw.length>200000) throw Error("请分批导入，每次最多 20 万字符。");
  const blocks=[...raw.matchAll(/^```(?:json|ya?ml)?[ \t]*\r?\n([\s\S]*?)^```[ \t]*\r?$/gmi)];
  if(blocks.length>1) throw Error("请每次粘贴一个代码块。");
  const text=(blocks[0]?.[1]??raw).trim();
  if(!text) throw Error("请先粘贴 JSON 或 YAML。");
  // Parse either syntax as one document. Never extract individual valid rows from a broken batch.
  const doc=parseDocument(text,{uniqueKeys:true});
  const problem=doc.errors[0]??doc.warnings[0];
  if(problem) throw Error("请检查第 "+(problem.linePos?.[0]?.line??1)+" 行的格式、缩进和重复字段。");
  const data:unknown=doc.toJS({maxAliasCount:0});
  const rows=object(data) && Object.keys(data).length===1 && "events" in data ? data.events : Array.isArray(data)?data:[data];
  if(!Array.isArray(rows)||!rows.length||rows.length>100) throw Error("请提供 1 至 100 条重要事项。");
  return rows.map(item);
}
