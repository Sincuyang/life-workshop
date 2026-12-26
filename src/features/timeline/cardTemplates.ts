import type { EventInput, TimelineEvent } from "../../types";

export type CardTemplateId = `market:${string}` | "text" | "image" | "mixed" | "multi-image" | "anniversary" | "holiday" | "deadline" | "countdown" | "milestone" | "life" | "memory" | "place" | `published:${string}` | `category:${string}` | `bond:${string}` | `symbol:${string}` | `identity:${string}` | `destination:${string}`;

export interface CardTemplateDefinition {
  id: CardTemplateId;
  group: "basic" | "special";
  name: string;
  hint: string;
  categoryName?:string;
  structure?:string;
  previewImage: string;
  previewEvent: TimelineEvent;
  create: Omit<EventInput, "date" | "category" | "tags" | "files" | "position">;
}

const now = "2026-01-01T00:00:00.000Z";

function preview(id: string, values: Partial<TimelineEvent>): TimelineEvent {
  return { id: `template_${id}`, title: "", description: "", date: "2027-06-18", category: "未分类", tags: [], x: 0, y: 0, width: 320, height: 200, createdAt: now, updatedAt: now, ...values };
}

export const cardTemplates: CardTemplateDefinition[] = [
  { id: "text", group: "basic", name: "纯文字卡片", hint: "大字与智能文字排版", previewImage: "", previewEvent: preview("text", { title: "新记录", contentType: "text", width: 320, height: 200 }), create: { title: "新记录", description: "", contentType: "text", eventType: "normal" } },
  { id: "image", group: "basic", name: "纯图片卡片", hint: "原图比例 · 完整展示", previewImage: "/mock/coast.svg", previewEvent: preview("image", { title: "图片记录", contentType: "image", mockImage: "/mock/coast.svg", width: 340, height: 220 }), create: { title: "图片记录", description: "", contentType: "image", mockImage: "/mock/coast.svg", eventType: "normal" } },
  { id: "mixed", group: "basic", name: "文字 + 图片", hint: "图文并排的实际组合", previewImage: "/mock/garden.svg", previewEvent: preview("mixed", { title: "周末散步", description: "把文字和照片放在同一张卡片里。", contentType: "mixed", mockImage: "/mock/garden.svg", width: 360, height: 220 }), create: { title: "图文记录", description: "在这里补充这段记录的细节。", contentType: "mixed", mockImage: "/mock/garden.svg", eventType: "normal" } },
  { id: "multi-image", group: "basic", name: "多图片卡片", hint: "图片组与相册占位", previewImage: "/mock/morning.svg", previewEvent: preview("multi", { title: "旅行相册", description: "继续添加更多照片。", contentType: "mixed", mockImage: "/mock/morning.svg", cardLayout: "multi-image", width: 360, height: 220 }), create: { title: "多图记录", description: "继续添加更多照片。", contentType: "mixed", mockImage: "/mock/morning.svg", cardLayout: "multi-image", eventType: "normal" } },
  { id: "anniversary", group: "special", name: "纪念日", hint: "周年、陪伴与下次纪念日", previewImage: "", previewEvent: preview("anniversary", { title: "第一次相遇", date: "2020-05-20", eventType: "anniversary", specialConfig: { yearly: true }, width: 390, height: 260 }), create: { title: "新的纪念日", description: "", contentType: "text", eventType: "anniversary", specialConfig: { yearly: true } } },
  { id: "holiday", group: "special", name: "假期", hint: "起止日期与持续时间", previewImage: "/mock/coast.svg", previewEvent: preview("holiday", { title: "夏日假期", date: "2027-07-10", eventType: "holiday", specialConfig: { endDate: "2027-08-20", holidayType: "personal" }, width: 500, height: 280 }), create: { title: "新的假期", description: "", contentType: "text", eventType: "holiday", specialConfig: { endDate: "2027-07-12", holidayType: "personal" } } },
  { id: "deadline", group: "special", name: "DDL 截止事项", hint: "精确倒计时与完成状态", previewImage: "", previewEvent: preview("deadline", { title: "项目交付", date: "2027-05-20", eventType: "deadline", specialConfig: { dueTime: "18:00", reminderMinutes: 60, completed: false }, width: 380, height: 270 }), create: { title: "新的截止事项", description: "", contentType: "text", eventType: "deadline", specialConfig: { dueTime: "18:00", reminderMinutes: 60, completed: false } } },
  { id: "countdown", group: "special", name: "倒计时", hint: "大数字未来目标日", previewImage: "", previewEvent: preview("countdown", { title: "期待的那一天", date: "2027-10-01", eventType: "countdown", specialConfig: { targetTime: "00:00", countdownTheme: "blue", keepAfterArrival: true }, width: 380, height: 270 }), create: { title: "新的倒计时", description: "", contentType: "text", eventType: "countdown", specialConfig: { targetTime: "00:00", countdownTheme: "blue", keepAfterArrival: true } } },
  { id: "milestone", group: "special", name: "人生里程碑", hint: "庄重的重要人生节点", previewImage: "/mock/coast.svg", previewEvent: preview("milestone", { title: "完成一个重要阶段", description: "这是值得长期记住的人生节点。", date: "2027-06-30", eventType: "milestone", specialConfig: { stage: "个人创作" }, width: 480, height: 330 }), create: { title: "新的人生里程碑", description: "记录这个重要节点。", contentType: "mixed", mockImage: "/mock/coast.svg", eventType: "milestone", specialConfig: { stage: "" } } },
  { id:"life", group:"special", name:"人生大事件", hint:"恋爱、结婚、买房、工作与离职", previewImage:"",
    previewEvent:preview("life",{title:"搬进自己的家",eventType:"life",specialConfig:{lifeKind:"house"},width:390,height:250}),
    create:{title:"人生大事件",description:"",contentType:"mixed",eventType:"life",specialConfig:{lifeKind:"custom"}} },
  { id:"place",group:"special",name:"地点明信片",hint:"想去 · 已到访",previewImage:"/mock/coast.svg",
    previewEvent:preview("place",{title:"青岛",eventType:"place",width:390,height:270,specialConfig:{landmark:"栈桥",placeStatus:"想去"}}),
    create:{title:"",description:"",eventType:"place",contentType:"mixed"} },
  { id:"memory", group:"special", name:"重要瞬间", hint:"留住照片与故事", previewImage:"/mock/coast.svg",
    previewEvent:preview("memory",{title:"第一次看海",eventType:"memory",width:380,height:260}),
    create:{title:"重要瞬间",description:"",contentType:"mixed",eventType:"memory"} },
];

export const cardTemplateGroups = {
  basic: "基础内容卡片",
  special: "特殊事件卡片",
} as const;

export function addDaysToDateKey(value: string, days: number) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
