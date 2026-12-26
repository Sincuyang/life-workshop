export const packs={
  大学生:{
    dates:"毕业资格审核 毕业论文提交 毕业答辩 大学毕业 期末考试 补考报名 重修考试 选课截止 开学 离校",
    cards:"📚上课 📖自习 📝作业 📋签到 🧪实验 📊实验报告 🎤课程答辩 👥小组作业 📑课程设计 📒学习笔记 🔄重修 📝期末考试 📄期中考试 🖥️上机考试 🔁补考 📊课程成绩 🎓学分记录 🏆奖学金 🏛️图书馆学习 🍚饭堂吃饭 🏠回宿舍 🏢企业参观 🎓毕业答辩 🎓大学毕业"
  },
  计算机专业:{
    dates:"毕业设计开题 毕业设计中期检查 毕业设计提交 软考报名 编程竞赛报名",
    cards:"☕Java 🐍Python ⚙️C语言 ➕C++ 🌐HTML/CSS 🟨JavaScript 🔷TypeScript ⚛️React 🟢Vue 🍃SpringBoot 🐬MySQL 🔴Redis 🐘Hadoop 🐝Hive ⚡Spark 🌊Flink 🐧Linux 🐳Docker ☁️云计算 🤖人工智能 🧠机器学习 📊大数据 🌐计算机网络 🖥️操作系统 🗄️数据库基础 🧩数据结构 🧮算法 ⚙️编译原理 💻写代码 🐛修复Bug 🧠算法刷题 📊SQL练习 🗄️数据库设计 🔧环境配置 🧪单元测试 🌐接口开发 📦项目打包 🚀项目部署 🐙Git提交 📝项目文档"
  },
  求职者:{
    dates:"春季校园招聘 秋季校园招聘 网申截止 企业笔试 企业面试 Offer确认 三方协议签署 入职体检 正式入职",
    cards:"📄修改简历 🔍搜索岗位 📮投递简历 📞HR联系 📝在线笔试 🎤一面 🎤二面 🎤终面 🤝HR面试 ⏳等待结果 💌收到Offer ❌未通过 💰薪资谈判 ✍️签署协议 🏥入职体检 🏢正式入职"
  },
  实习生:{dates:"实习开始 实习报告提交 实习结束",cards:"💼实习 🚌通勤 📋入职培训 📅开会 📊工作汇报 📝实习周报 💰发工资 📦实习结束"},
  AI开发者:{dates:"项目测试 版本发布 域名到期 服务续费",cards:"🤖ChatGPT 🐋DeepSeek ✨Gemini 💻Codex 🛠️Cursor 🔗Agent 📚RAG 🧩MCP 💡项目构思 📋需求分析 🏗️系统架构 📝编写提示词 🎨UI优化 💻功能开发 🐛AI排错 🧪功能测试 🔄模型切换 📊模型对比 💳API消费 📦版本更新 🚀正式发布"},
  自媒体创作者:{dates:"视频发布 数据复盘 收益结算",cards:"💡选题 🔍资料搜集 📝视频文案 📋内容审核 🎙️AI配音 🎬生成视频 ✂️视频剪辑 🎨封面制作 📤发布视频 📊数据复盘 👥粉丝增长 💰收益记录"}
};
export type Role=keyof typeof packs;
export const roles=Object.keys(packs) as Role[];
export type Plan={date?:string;source?:string;done?:boolean;hidden?:boolean;top?:boolean};
export type Profile={roles:Role[];school:string;major:string;start:string;end:string;courses:string;company:string;job:string;project:string;plans:Record<string,Plan>};
export const blank:Profile={roles:[],school:"",major:"",start:"",end:"",courses:"",company:"",job:"",project:"",plans:{}};
export const splitItems=(s:string)=>Array.from(new Set(s.split(/[，,、;；\n]/).map(x=>x.trim()).filter(Boolean)));
export function activeRoles(p:Profile){
  const chosen=p.roles.filter(r=>roles.includes(r));
  if(chosen.includes("大学生")&&/计算机|软件工程|数据科学/.test(p.major)&&!chosen.includes("计算机专业"))chosen.push("计算机专业");
  return chosen;
}
export function milestones(p:Profile,today:string){
  const entries=new Map<string,string>();
  for(const role of activeRoles(p)){
    for(const k of packs[role].dates.split(" ")){
      const title=role==="求职者"&&p.company&&!k.includes("校园")?p.company+" · "+k:k;
      entries.set(title,role);
    }
    if(role==="大学生")for(const course of splitItems(p.courses))entries.set(course+" · 考试",role);
  }
  for(const k of Object.keys(p.plans))if(!entries.has(k))entries.set(k,"已保留");
  return Array.from(entries,([title,role])=>{
    const plan=p.plans[title]??{};
    const days=plan.date?Math.round((Date.parse(plan.date)-Date.parse(today))/86400000):undefined;
    const year=Number(p.end);
    const hint=year&&title==="大学毕业"?"预计 "+year+" 年毕业":year&&title==="春季校园招聘"?"预计 "+year+" 年春季":year&&title==="秋季校园招聘"?"预计 "+(year-1)+" 年秋季":"待确认";
    const status=plan.done?"已完成":days===undefined?hint:days===0?"今天":days>0?"还有 "+days+" 天":"已过 "+(-days)+" 天";
    return {title,role,plan,days,status};
  }).sort((a,b)=>Number(!!b.plan.top)-Number(!!a.plan.top)||Number((a.days??0)<0)-Number((b.days??0)<0)||(a.days??Infinity)-(b.days??Infinity));
}
