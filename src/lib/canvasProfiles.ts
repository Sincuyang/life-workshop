export type CanvasScopeStrategy = "subtree" | "selection";

export interface CanvasAction {
  id: string;
  label: string;
  idea: string;
  instruction: string;
  nodeOnly?: boolean;
}

export interface CanvasCapabilities {
  focus?: "subtree" | "section" | "region" | "center";
  collapse?: boolean;
  dated?: boolean;
  semanticZoom: boolean;
}

export interface CanvasProfile {
  capabilities: CanvasCapabilities;
  mode: string;
  kind: string;
  summary: string;
  scope: CanvasScopeStrategy;
  promptRules: string[];
  example: unknown;
  actions: readonly CanvasAction[];
}

const improve: CanvasAction = { id: "improve-node", label: "AI 完善当前节点", idea: "请完善选中节点的标题、说明或日期，让它更清晰具体", instruction: "只修改选中节点自身已有的可改字段，保持 id 不变；不要新增、删除或移动其他节点。" };
const note: CanvasAction = { id: "supplement-note", label: "AI 补充节点说明", idea: "请为选中节点补充简洁、有用的说明", instruction: "只返回选中节点自身需要更新的 note 等字段；不要改动其他节点的位置或内容。" };
const treeActions: readonly CanvasAction[] = [
  { id: "expand-branch", label: "AI 扩展分支", idea: "请为选中节点扩展 2–4 个有启发的子分支", instruction: "只为选中节点新增直接子节点，新增节点的 parent 必须是选中节点 id；不要重写整棵树或改动无关节点。", nodeOnly: true },
  improve,
  { id: "breakdown-goal", label: "AI 拆解目标", idea: "请把选中节点的目标拆解成 3–6 个可执行的小步骤", instruction: "在选中节点下新增可执行子节点，parent 指向选中节点；优先只返回新增和必要的选中节点修改。", nodeOnly: true },
  { id: "learning-route", label: "AI 生成学习路线", idea: "请为选中节点生成循序渐进的学习路线", instruction: "新增的学习阶段或知识点必须归属于选中节点的子树，parent 链清晰；不要删除未授权节点。", nodeOnly: true },
  { id: "optimize-structure", label: "AI 优化分支结构", idea: "请梳理选中节点下的分支层级，改善归类并避免重复", instruction: "只调整选中节点或其子树；优先修改现有节点的 parent、标题或说明，保留节点 id。默认不删除；只有需求明确写“删除/移除”时才在 remove 中列出精确 id。", nodeOnly: true },
  note,
];

const profiles: Record<string, CanvasProfile> = {
  "人生树": {
    mode: "人生树", kind: "hierarchy", capabilities: {focus:"subtree",collapse:true,semanticZoom:true}, summary: "父子层级与子树", scope: "subtree",
    promptRules: ["只有一个根节点，其他节点的 parent 必须指向已有编号，禁止 parent 自环或循环。", "新增节点应通过 parent 归属于既有树；未涉及的原节点保持 id、parent、x/y、branch、字段和位置。"],
    example: { name: "成长树", cards: [{ id: "a", title: "我的起点", icon: "🌱" }, { id: "b", parent: "a", title: "学习", icon: "📚" }, { id: "c", parent: "b", title: "数据库", icon: "💾" }] },
    actions: treeActions,
  },
  "时间轴": {
    mode: "时间轴", kind: "timeline", capabilities: {focus:"section",dated:true,semanticZoom:true}, summary: "按日期排列的时间事件", scope: "selection",
    promptRules: ["date 可省略；有日期时必须是有效的 YYYY-MM-DD，不要编造无法确定的日期。", "这是时间事件画布，不要求 parent、唯一根或树形层级；不要为了套用树结构而强行建立父子关系。", "保留原有事件日期、顺序、引用和位置；新增相关事件应填写合理日期。"],
    example: { name: "我的时间轴", cards: [{ id: "a", title: "开始", date: "2026-01-01", icon: "🚩" }, { id: "b", title: "下一步", date: "2026-02-01", icon: "⭐" }] },
    actions: [improve, note, { id: "timeline-related", label: "AI 补充相关事件", idea: "围绕选中事件的时间，补充前后相关的事件", instruction: "只新增与选中事件时间或主题相关的事件卡片；有日期时使用 YYYY-MM-DD。不要改动其他既有事件；不要求 parent。", nodeOnly: true }],
  },
  "旅程轴": {
    mode: "旅程轴", kind: "journey", capabilities: {focus:"section",semanticZoom:true}, summary: "按顺序连接的旅程站点", scope: "selection",
    promptRules: ["用 cards 的先后顺序表达旅程站点顺序，不要求 parent 或唯一根。", "新增站点应围绕选中站点前后展开；date 可为空或有效 YYYY-MM-DD。"],
    example: { name: "我的旅程", cards: [{ id: "a", title: "出发", date: "2026-05-01", icon: "🚉" }, { id: "b", title: "下一站", date: "2026-05-03", icon: "🏞️" }] },
    actions: [improve, note, { id: "sequence-more", label: "AI 续写相关站点", idea: "请围绕选中站点补充前后相关的旅程节点", instruction: "用 cards 顺序表达行程；只新增与选中站点相关的节点，不要重排或删除其他原站点，不要求 parent。", nodeOnly: true }],
  },
  "自由画布": {
    mode: "自由画布", kind: "free", capabilities: {focus:"region",semanticZoom:true}, summary: "无固定结构约束的自由空间", scope: "selection",
    promptRules: ["自由画布不要求 parent、唯一根、时间或顺序；不要强行套用树形层级。", "节点可自由摆放；新增未给 x/y 时由软件放置，保留既有节点坐标与关系。"],
    example: { name: "我的自由画布", cards: [{ id: "a", title: "一个想法", icon: "💡", note: "可以自由摆放" }, { id: "b", title: "另一条线索", icon: "🧵" }] },
    actions: [improve, note, { id: "spatial-related", label: "AI 添加相关卡片", idea: "请围绕选中卡片补充相关的新卡片", instruction: "只新增与选中卡片相关的内容节点；不要求 parent 或唯一根，不要重排或删除其他既有节点。", nodeOnly: true }],
  },
  "星系图": {
    mode: "星系图", kind: "radial", capabilities: {focus:"center",semanticZoom:true}, summary: "以中心向外展开的星图", scope: "selection",
    promptRules: ["这是星系/放射结构，不要求 parent、唯一根或树形层级；cards 的顺序和位置用于放射展示。", "补充内容时围绕选中节点新增相关主题节点，不要重排其他既有节点。"],
    example: { name: "我的星系", cards: [{ id: "a", title: "核心主题", icon: "🌌" }, { id: "b", title: "相关星点", icon: "✨", note: "可选说明" }] },
    actions: [improve, note, { id: "radial-related", label: "AI 添加相关星点", idea: "请围绕选中节点补充相关星点主题", instruction: "只新增与选中节点相关的卡片；不要求 parent 或唯一根，不要重排或删除其他原节点。", nodeOnly: true }],
  },
  "故事册": {
    mode: "故事册", kind: "story", capabilities: {focus:"section",semanticZoom:true}, summary: "按页面顺序讲述的故事", scope: "selection",
    promptRules: ["cards 的顺序代表页面顺序；不要求 parent 或唯一根。", "新增页面应围绕选中页面展开，title/note 可直接作为页面文字，图片可由用户在素材中补充。"],
    example: { name: "我的故事册", cards: [{ id: "a", title: "第一页", icon: "📖", note: "故事从这里开始" }, { id: "b", title: "下一页", icon: "🖼️", note: "继续讲述" }] },
    actions: [improve, note, { id: "story-more", label: "AI 续写相关页面", idea: "请围绕选中页面补充后续故事页面", instruction: "用 cards 顺序表达页面顺序；只新增相关页面，不改动或删除其他原页面，不要求 parent。", nodeOnly: true }],
  },
  "成长路线": {
    mode: "成长路线", kind: "growth", capabilities: {focus:"section",semanticZoom:true}, summary: "阶梯式前进的成长节点", scope: "selection",
    promptRules: ["cards 的顺序表达成长路径的先后阶段；不要求 parent 或唯一根。", "新增阶段应围绕选中节点衔接前后，保留既有节点和顺序。"],
    example: { name: "我的成长路线", cards: [{ id: "a", title: "起步", icon: "🌱" }, { id: "b", title: "下一步", icon: "🚀", note: "可执行的阶段" }] },
    actions: [improve, note, { id: "sequence-more", label: "AI 续写相关阶段", idea: "请围绕选中阶段补充前后衔接的成长节点", instruction: "用 cards 顺序表达阶段；只新增相关节点，不要求 parent，不要重排或删除其他原节点。", nodeOnly: true }],
  },
  "自定义轴": {
    mode: "自定义轴", kind: "custom-axis", capabilities: {focus:"section",semanticZoom:true}, summary: "按自定义顺序排列的轴", scope: "selection",
    promptRules: ["cards 顺序代表自定义轴上的先后位置；不要求 parent、唯一根或固定日期。", "围绕选中节点补充相关节点，保留原有顺序和其他节点。"],
    example: { name: "我的自定义轴", cards: [{ id: "a", title: "第一步", icon: "①" }, { id: "b", title: "第二步", icon: "②" }] },
    actions: [improve, note, { id: "sequence-more", label: "AI 续写相关节点", idea: "请围绕选中节点补充前后相关的顺序节点", instruction: "用 cards 顺序表达轴顺序；只新增相关节点，不要求 parent，不要重排或删除其他原节点。", nodeOnly: true }],
  },
};

const fallback: CanvasProfile = {
  mode: "其他", kind: "unknown", capabilities: {semanticZoom:false}, summary: "未配置结构的通用卡片", scope: "selection",
  promptRules: ["当前结构未注册专用约束：使用通用 cards JSON，不强制 parent、日期或顺序；不得猜测并强加树形层级。"],
  example: { name: "新作品", cards: [{ id: "a", title: "主题", icon: "✦", note: "说明" }] },
  actions: [improve, note, { id: "spatial-related", label: "AI 添加相关卡片", idea: "请围绕选中卡片补充相关的新卡片", instruction: "只新增与选中卡片相关的内容节点；不要强加 parent 或重排其他既有节点。", nodeOnly: true }],
};

/** Structure-level capabilities only: themes/style and the actual editor stay in their existing owners. */
export function canvasProfileFor(mode: string): CanvasProfile {
  return profiles[mode] ?? { ...fallback, mode, summary: mode + " · " + fallback.summary };
}
