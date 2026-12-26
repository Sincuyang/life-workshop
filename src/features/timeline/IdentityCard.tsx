import type { SpecialEventConfig,TimelineEvent } from "../../types";
import { roles,type Role } from "../../lib/profile";
import "./IdentityCard.css";

const styles:Record<Role,[string,string,string]>={
  大学生:["course","CAMPUS","课程 教师 时间 地点 学分 学校"],
  计算机专业:["code","DEV LOG","主题 学习时长 熟练度 代码链接"],
  求职者:["career","CAREER","企业 岗位 进度 联系人 地点"],
  实习生:["career","INTERNSHIP","企业 岗位 部门 工作内容"],
  AI开发者:["build","WORKSHOP","项目 版本 任务 进度 费用"],
  自媒体创作者:["film","STUDIO","项目 选题 平台 数量 成本"]
};
function spec(title:string,c:SpecialEventConfig){
  if(c.pack==="大学生"&&/成绩/.test(title))return ["score","RESULT","课程 总评 平时成绩 期末成绩 学分 学校"];
  if(c.pack==="大学生"&&/考试|补考|答辩/.test(title))return ["exam","ADMISSION","课程 考场 时间 复习进度 学校"];
  return styles[c.pack as Role]??styles.大学生;
}
export function IdentityFields({title,config,onChange}:{title:string;config:SpecialEventConfig;onChange:(s:SpecialEventConfig)=>void}){
  const fields=config.fields??{};
  return <div className="grid grid-cols-2 gap-2">
    <select className="col-span-2 h-10 rounded-lg border bg-background px-2" value={config.pack??"大学生"} onChange={e=>onChange({...config,pack:e.target.value})}>{roles.map(r=><option key={r}>{r}</option>)}</select>
    {spec(title,config)[2].split(" ").map(k=><label key={k} className="grid min-w-0 gap-1 text-xs">{k}<input data-identity-field={k} maxLength={120} className="h-10 min-w-0 rounded-lg border bg-background px-2 text-sm" value={fields[k]??""} onChange={e=>onChange({...config,fields:{...fields,[k]:e.target.value}})}/></label>)}
  </div>;
}
export function IdentityCard({event:e}:{event:TimelineEvent}){
  const config=e.specialConfig??{},fields=config.fields??{};
  const [skin,label,keys]=spec(e.title,config);
  const detail=keys.split(" ").filter(k=>fields[k]?.trim()).map(k=>k+" · "+fields[k]);
  return <article className={"id-post "+skin}>
    <header><span>{config.glyph??"📚"}　{config.pack}</span><b>{label}</b></header>
    <section><strong>{e.title}</strong><p>{detail[0]||e.description||e.date}</p></section>
    <footer><span>{detail[1]||e.mood?.emoji||"✦"}</span><time>{detail.length||e.description?e.date:""}</time></footer>
  </article>;
}
