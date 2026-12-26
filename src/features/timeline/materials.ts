import {bondGroups,designs} from "../../lib/bonds";
import {packs,roles,type Profile,type Role} from "../../lib/profile";
import { cardTemplates, type CardTemplateDefinition, type CardTemplateId } from "./cardTemplates";

const groups = {
  饮食:"🍚吃饭 🍽️吃大餐 🍳早餐 🍱午饭 🥢晚饭 🌙夜宵 🍲火锅 🍜吃面 🍗炸鸡 🍔汉堡 🍕披萨 🍣寿司 🥩牛排 🦞海鲜 🍢烧烤 🥟饺子 🥗沙拉 🍞面包 🎂蛋糕 🍦冰淇淋 🍫巧克力 🧋奶茶 ☕咖啡 🍵喝茶 🍺喝酒 🥤饮料 🍉水果 🛵外卖 👨‍🍳做饭 🏪探店",
  起居:"🛏️睡觉 🌞起床 😴午睡 🪥刷牙 🚿洗澡 🧴护肤 👕换衣 💇理发 🧺洗衣 🧹打扫 🗑️倒垃圾 📦收快递 📮寄快递 🏠回家 🚪出门 🛋️躺平 🌃熬夜 💤补觉 🪴浇花 🔧维修 📋办事 🕐排队 🧳收拾行李",
  社交:"💬聊天 🟢微信 🐧QQ 📞打电话 📹视频通话 ✉️发消息 🤝见面 👋告别 🫂拥抱 👥聚会 🍻聚餐 🎤唱歌 🎁送礼物 💌收礼物 📸合影 💢吵架 🕊️和解 🙋求助 💐感谢",
  学习:"📚学习 🏫上课 📖看书 📝写作业 💻编程 🧪实验 📊做报告 🧠复习 ✍️刷题 📑预习 🎧听课 🗣️练口语 📒笔记 🏛️图书馆 👥讨论 📋签到 ⏰早八 📝考试 📄补考 🔄重修 ✅通过 ❌挂科 📜考证 🎓毕业 🎤答辩 🤖AI学习 🛠️做项目",
  工作:"💼上班 🏠下班 ⏰加班 🚌通勤 🖥️办公 ☕摸鱼 📅开会 📊汇报 📧邮件 🤝谈合作 ✈️出差 💻写代码 🐛修Bug 🚀上线 📝写简历 📮投简历 🎤面试 📋笔试 💌收到Offer 🏢入职 🧑‍💻实习 ✅转正 📈升职 💰加薪 💵发工资 🔄跳槽 🚪辞职 🏖️请假 💡创业",
  运动:"🚶散步 🏃跑步 🚴骑行 🏀打篮球 ⚽足球 🏸羽毛球 🏓乒乓球 🎾网球 🏐排球 🏋️健身 💪力量训练 🧘瑜伽 🏊游泳 🥊拳击 🤸拉伸 ⛰️爬山 🥾徒步 🛹滑板 🎿滑雪 ⛸️滑冰 🧗攀岩 🏅比赛",
  娱乐:"🎮打游戏 📱玩手机 📺看电视 🎬看电影 🍿电影院 📖看小说 🎧听歌 🎹弹琴 🎭演出 🎫演唱会 🎡游乐园 🃏打牌 🀄麻将 🎱台球 🎲桌游 🧩拼图 🌃逛夜市 🎆看烟花",
  交通:"🚲自行车 🛵电动车 🏍️摩托车 🚗开车 🚕打车 🚌公交车 🚇地铁 🚆火车 🚄高铁 ✈️乘飞机 🚢轮船 🚠缆车 🛫出发 🛬到达 ⏳等车 🚦堵车 🅿️停车 ⛽加油 🔋充电 🎫买票 🛣️自驾游",
  旅行:"📍打卡 🗺️旅行 🏨酒店 🏕️露营 🏖️海滩 🌊大海 ⛰️高山 🏔️雪山 🌲森林 🌾草原 🏜️沙漠 🏞️湖泊 🌋火山 🏝️海岛 🏯古城 🏛️博物馆 🛕寺庙 🌉大桥 🗼地标 🌌星空 🌃夜景 🌸花海",
  情感:"💘心动 💌表白 ❤️恋爱 🌹约会 🤝牵手 💋亲吻 💍求婚 💒结婚 📕领证 ✈️蜜月 🏡新家 💔分手 ❤️‍🩹复合 🤰怀孕 👶出生 🍼育儿 👨‍👩‍👧家庭日 🧧团圆 🕯️怀念",
  消费:"💵收入 💸支出 💰存钱 🏦银行 💳办卡 🧾账单 📈投资 📉亏损 🪙理财 🛒购物 📦网购 💻买电脑 📱买手机 👕买衣服 🚗买车 🏠买房 🔑租房 🧧红包 🔄退款 💼兼职",
  健康:"🤒生病 🤧感冒 🌡️发烧 💊吃药 🏥看病 💉打针 🩺体检 🦷牙医 👓配眼镜 🩹受伤 🚑急诊 🛏️住院 ❤️‍🩹康复 🧘冥想 💤休息 ⚖️体重 💧喝水",
  成长:"🏆获奖 🥇第一名 🎖️荣誉 📜证书 💯高分 🚀突破 🎯达成目标 📈进步 💡新想法 🧠新知识 🛠️新技能 🌱成长 💪坚持 🔥挑战 🏁完成 🏔️里程碑 👑高光时刻 ⭐第一次",
  节日:"🎂生日 🧨春节 🏮元宵节 🌿清明节 🛶端午节 🌕中秋节 🇨🇳国庆节 🎆元旦 🎄圣诞节 🌹情人节 💕七夕 🎃万圣节 👩母亲节 👨父亲节 👶儿童节 🎓毕业季 🎉周年纪念 🎊跨年",
  天气:"☀️晴天 ☁️阴天 🌧️下雨 ⛈️雷雨 ❄️下雪 🌪️台风 🌫️大雾 🌈彩虹 🌬️大风 🔥炎热 🥶寒冷 🌸春天 🌻夏天 🍂秋天 ⛄冬天 🌅日出 🌇日落 🌙月亮 🌠流星",
  数字生活:"📱刷视频 🎵抖音 📺B站 📕小红书 ▶️YouTube 🤖ChatGPT 🐋DeepSeek ✨Gemini 🐙GitHub 🌐上网 📹剪视频 🎙️录音 📤发布作品 📈涨粉 💬发动态 📝写文章 🔴直播",
  宠物:"🐱猫咪 🐶狗狗 🐰兔子 🐹仓鼠 🐦鸟类 🐟鱼类 🐾领养 🍖喂食 🦮遛狗 🛁洗澡 🏥宠物医院 💉疫苗",
  兴趣:"📷拍照 🎥拍视频 🎨绘画 🖌️书法 📚阅读 ✍️写作 🎸吉他 🧶手工 🧩模型 🪴园艺 🎣钓鱼 🔭天文 🤖AI创作 💻软件开发 ♟️下棋 📦收藏",
  心情:"😊开心 😂大笑 🥰幸福 😍喜欢 🤩兴奋 😌放松 🥳庆祝 😎自信 🤗温暖 😐平淡 🤔思考 🫠无奈 😴困倦 😮‍💨疲惫 😔失落 😢难过 😭大哭 🥺委屈 😡生气 😰焦虑 😨害怕 😱震惊 😳害羞 🤯崩溃 💔心碎 😵迷茫 🌈治愈 🕊️平静",
  人物:"👤自己 👨爸爸 👩妈妈 👴爷爷 👵奶奶 👦兄弟 👧姐妹 ❤️恋人 🧑‍🤝‍🧑朋友 🎓同学 💼同事 👩‍🏫老师",
  标记:"⭐星星 ✨闪光 🔥火焰 👑皇冠 🎀蝴蝶结 🌹玫瑰 🦋蝴蝶 🍀幸运草 💎钻石 🎈气球 📌图钉 📎回形针 🏷️标签 ❗重点 ❓疑问 ✅完成 ❌取消 ⚠️警告 💡灵感",
};
export const categories=Object.keys(groups);
export const destinations="🗼广州/广州塔 🏙️深圳/平安金融中心 🌆上海/东方明珠 🏯北京/故宫 🌉重庆/洪崖洞 🐼成都/熊猫基地 🌊青岛/栈桥 🏝️三亚/亚龙湾 🏮西安/大唐不夜城 🏞️杭州/西湖 ❄️哈尔滨/冰雪大世界 🌉香港/维多利亚港 🏛️澳门/大三巴 🏔️长白山/天池 🌊九寨沟/五花海 🏔️川西/稻城亚丁 🏜️塔里木/胡杨林 🌾呼伦贝尔/大草原 ⛰️张家界/天门山 🌄黄山/迎客松 🏔️珠穆朗玛峰 🌲阿勒泰 🌊青海湖 🏞️桂林/漓江 🌌西藏/布达拉宫 🗼巴黎/埃菲尔铁塔 🗽纽约/自由女神像 🏯京都/清水寺 🗼东京/东京塔 🌋冰岛 🏔️瑞士 🌌挪威 🏝️马尔代夫 🏜️埃及/金字塔 🏛️罗马/斗兽场 🌉伦敦/塔桥 🌴巴厘岛";
export function material(group:string,glyph:string,name:string,landmark=""):CardTemplateDefinition {
  const place=group==="地点";
  const id:CardTemplateId=place ? "destination:"+name as CardTemplateId : "symbol:"+JSON.stringify([group,glyph,name]) as CardTemplateId;
  const specialConfig=place?{glyph,landmark,placeStatus:"想去"}:{glyph,display:"图文" as const};
  const create={title:name,description:"",contentType:"mixed" as const,eventType:place?"place" as const:"activity" as const,specialConfig};
  return {id,name,hint:group,group:"special",previewImage:"",create,previewEvent:{...cardTemplates[0].previewEvent,...create,id,width:place?390:140,height:place?270:140}};
}
export const symbols=Object.entries({...groups,地点:destinations}).flatMap(([group,series])=>series.split(" ").map(token=>{
  const i=token.search(/[一-龥a-zA-Z]/);
  const [name,landmark]=token.slice(i).split("/");
  return material(group,token.slice(0,i),name,landmark);
}));
export const bondCards=designs.map(([glyph,name]):CardTemplateDefinition=>{
  const id:CardTemplateId=`bond:${name}`;
  const create={title:name,description:"",eventType:"bond" as const,contentType:"mixed" as const,specialConfig:{glyph,bond:name}};
  return {id,name,hint:"情感卡片",group:"special",previewImage:"",create,previewEvent:{...cardTemplates[0].previewEvent,...create,id,width:390,height:260}};
});
export const bondSymbols=Object.entries(bondGroups).flatMap(([group,tokens])=>tokens.split(" ").map(token=>{
  const i=token.search(/[一-龥]/);
  return material(group,token.slice(0,i),token.slice(i));
}));
const index=new Map([...cardTemplates,...symbols,...bondCards,...bondSymbols].map(t=>[t.id,t]));
export function identityTemplate(pack:Role,glyph:string,title:string,fields:Record<string,string>={},description=""):CardTemplateDefinition{
  const id:CardTemplateId=`identity:${JSON.stringify([pack,glyph,title,fields,description])}`;
  const create={title,description,eventType:"identity" as const,contentType:"mixed" as const,specialConfig:{glyph,pack,fields}};
  return {id,name:title,hint:pack,group:"special",previewImage:"",create,previewEvent:{...cardTemplates[0].previewEvent,...create,id,width:380,height:242}};
}
export function packTemplates(role:Role,p:Profile){
  return packs[role].cards.split(" ").map(token=>{
    const i=token.search(/[一-龥a-zA-Z]/);
    const fields:Record<string,string>={};
    if(role==="大学生"&&p.school)fields["学校"]=p.school;
    if(role==="求职者"||role==="实习生"){fields["企业"]=p.company;fields["岗位"]=p.job;}
    if(role==="AI开发者"||role==="自媒体创作者")fields["项目"]=p.project;
    return identityTemplate(role,token.slice(0,i),token.slice(i),fields);
  });
}
export function lookup(id:CardTemplateId) {
  if(id.startsWith("identity:")){
    try{
      const [role,glyph,name,fields,desc]=JSON.parse(id.slice(9));
      if(roles.includes(role)&&typeof name==="string"&&typeof glyph==="string")return identityTemplate(role,glyph,name,fields,desc);
    }catch{return undefined}
  }
  if(index.has(id))return index.get(id);
  if(id.startsWith("symbol:")){
    try {
      const [group,glyph,name]=JSON.parse(id.slice(7));
      if(group==="自定义" && typeof glyph==="string" && typeof name==="string")return material(group,glyph,name);
    } catch {return undefined;}
  }
}

export const defaults="吃饭 睡觉 聊天 微信 吃大餐 散步 学习 上班 打游戏 玩手机 购物 听歌 看电影 跑步 咖啡 拍照 公交车 回家 聚会 约会".split(" ").map(name=>symbols.find(t=>t.name===name)!);
