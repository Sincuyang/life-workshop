import type {
  ContentFieldDefinition,
  ContentLibraryItemRecord,
  EventTemplateRecord,
  TemplateNodeConfig,
  TemplateNodeKind,
  TemplateNodeRecord,
  TemplateVersionRecord,
} from "./types";

export interface ContentEngineSeed {
  templates: EventTemplateRecord[];
  templateVersions: TemplateVersionRecord[];
  templateNodes: TemplateNodeRecord[];
  libraryItems: ContentLibraryItemRecord[];
}

export function defaultContentEngine(now = new Date().toISOString()): ContentEngineSeed {
  const templates: EventTemplateRecord[] = [];
  const templateVersions: TemplateVersionRecord[] = [];
  const templateNodes: TemplateNodeRecord[] = [];

  function template(
    id: string,
    name: string,
    description: string,
    roots: Array<{
      id: string;
      title: string;
      kind: TemplateNodeKind;
      config?: TemplateNodeConfig;
      fields?: ContentFieldDefinition[];
      children?: Array<{
        id: string;
        title: string;
        kind: TemplateNodeKind;
        config?: TemplateNodeConfig;
        fields?: ContentFieldDefinition[];
        children?: Array<{
          id: string;
          title: string;
          kind: TemplateNodeKind;
          config?: TemplateNodeConfig;
          fields?: ContentFieldDefinition[];
        }>;
      }>;
    }>,
  ) {
    const versionId = `${id}_v1`;
    templates.push({
      id,
      name,
      description,
      status: "active",
      draftVersionId: versionId,
      publishedVersionId: versionId,
      builtIn: true,
      createdAt: now,
      updatedAt: now,
    });
    templateVersions.push({
      id: versionId,
      templateId: id,
      version: 1,
      state: "published",
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    });
    const add = (
      nodeId: string,
      parentId: string | null,
      title: string,
      kind: TemplateNodeKind,
      order: number,
      config: TemplateNodeConfig = {},
      fields: ContentFieldDefinition[] = [],
    ) => {
      templateNodes.push({
        id: nodeId,
        templateVersionId: versionId,
        parentId,
        title,
        kind,
        order,
        config,
        fields,
        values: {},
        createdAt: now,
        updatedAt: now,
      });
    };
    roots.forEach((root, rootIndex) => {
      add(root.id, null, root.title, root.kind, rootIndex, root.config, root.fields);
      (root.children ?? []).forEach((child, childIndex) => {
        add(child.id, root.id, child.title, child.kind, childIndex, child.config, child.fields);
        (child.children ?? []).forEach((grandchild, grandIndex) => {
          add(grandchild.id, child.id, grandchild.title, grandchild.kind, grandIndex, grandchild.config, grandchild.fields);
        });
      });
    });
  }

  template("tpl_photo", "摄影企划", "从服化道、拍摄方案到成片的完整摄影事件结构。", [
    {
      id: "tn_photo_style", title: "服化道", kind: "section", children: [
        { id: "tn_photo_clothing", title: "服装", kind: "section", children: [
          { id: "tn_photo_tops", title: "上装", kind: "choice", config: { multiple: true, allowCustom: true, libraryGroupId: "lib_photo_tops" } },
          { id: "tn_photo_outerwear", title: "外套", kind: "choice", config: { multiple: true, allowCustom: true, libraryGroupId: "lib_photo_outerwear" } },
          { id: "tn_photo_bottoms", title: "下装", kind: "choice", config: { multiple: true, allowCustom: true, libraryGroupId: "lib_photo_bottoms" } },
        ] },
        { id: "tn_photo_makeup", title: "化妆", kind: "choice", config: { multiple: true, allowCustom: true, libraryGroupId: "lib_photo_makeup" } },
        { id: "tn_photo_props", title: "道具", kind: "choice", config: { multiple: true, allowCustom: true, libraryGroupId: "lib_photo_props" } },
      ],
    },
    {
      id: "tn_photo_plan", title: "拍摄方案", kind: "section", children: [
        { id: "tn_photo_mood", title: "拍摄风格", kind: "text", config: { placeholder: "例如：冬日暖调、自然光人像" } },
        { id: "tn_photo_pose", title: "姿势动作", kind: "text", config: { placeholder: "记录动作与构图参考" } },
        { id: "tn_photo_lens", title: "镜头参数", kind: "text", config: { placeholder: "焦段、光圈、快门等" } },
        { id: "tn_photo_light", title: "光线与布景", kind: "text", config: { placeholder: "时间、天气、光源与场景" } },
      ],
    },
    {
      id: "tn_photo_place", title: "拍摄地点", kind: "section", children: [
        { id: "tn_photo_address", title: "具体地址", kind: "text", config: { placeholder: "室内、户外或摄影棚地址" } },
      ],
    },
    {
      id: "tn_photo_result", title: "成片", kind: "section", children: [
        { id: "tn_photo_assets", title: "成片与参考图", kind: "assets", config: { description: "将最终成片或参考图片关联到这里。" } },
      ],
    },
  ]);

  template("tpl_fitness", "健身训练", "记录训练部位、动作、组数和重量。", [
    { id: "tn_fit_part", title: "训练部位", kind: "choice", config: { multiple: true, allowCustom: true, libraryGroupId: "lib_fitness_parts" } },
    { id: "tn_fit_move", title: "训练动作", kind: "choice", config: { multiple: true, allowCustom: true, libraryGroupId: "lib_fitness_moves" } },
    { id: "tn_fit_sets", title: "组数", kind: "number", config: { placeholder: "完成组数" } },
    { id: "tn_fit_reps", title: "次数", kind: "number", config: { placeholder: "每组次数" } },
    { id: "tn_fit_weight", title: "重量", kind: "number", config: { placeholder: "使用重量" } },
    { id: "tn_fit_plan", title: "训练计划与感受", kind: "text", config: { placeholder: "下次调整、身体反馈与注意事项" } },
  ]);

  template("tpl_food", "美食探店", "记录餐厅、菜品、口味、环境与消费。", [
    { id: "tn_food_restaurant", title: "餐厅", kind: "text", config: { required: true, placeholder: "餐厅名称" } },
    { id: "tn_food_dishes", title: "菜品", kind: "choice", config: { multiple: true, allowCustom: true, libraryGroupId: "lib_food_dishes" } },
    { id: "tn_food_taste", title: "口味评分", kind: "rating" },
    { id: "tn_food_env", title: "环境评分", kind: "rating" },
    { id: "tn_food_people", title: "同行人员", kind: "text", config: { placeholder: "与谁一起" } },
    { id: "tn_food_cost", title: "消费记录", kind: "number", config: { placeholder: "总消费金额" } },
  ]);

  template("tpl_exam", "考试周", "规划考试科目、时间、地点、复习与成绩。", [
    { id: "tn_exam_subject", title: "考试科目", kind: "text", config: { required: true } },
    { id: "tn_exam_time", title: "考试时间", kind: "text", config: { placeholder: "日期与时间段" } },
    { id: "tn_exam_place", title: "考试地点", kind: "text" },
    { id: "tn_exam_plan", title: "复习计划", kind: "section", children: [
      { id: "tn_exam_points", title: "知识点", kind: "text", config: { placeholder: "重点、难点与易错点" } },
      { id: "tn_exam_tasks", title: "复习任务", kind: "text", config: { placeholder: "按行记录计划与完成情况" } },
    ] },
    { id: "tn_exam_score", title: "成绩", kind: "number" },
  ]);

  const fields: ContentFieldDefinition[] = [
    { id: "field_brand", label: "品牌", type: "text", required: false },
    { id: "field_color", label: "颜色", type: "text", required: false },
    { id: "field_size", label: "尺码", type: "text", required: false },
    { id: "field_link", label: "购买链接", type: "link", required: false },
  ];
  const libraryItems: ContentLibraryItemRecord[] = [];
  let sortOrder = 0;
  const item = (
    id: string,
    parentId: string | null,
    kind: ContentLibraryItemRecord["kind"],
    name: string,
    description = "",
    itemFields: ContentFieldDefinition[] = [],
    values: Record<string, unknown> = {},
  ) => {
    libraryItems.push({
      id,
      parentId,
      kind,
      name,
      description,
      fields: itemFields,
      values,
      sortOrder: sortOrder++,
      archived: false,
      builtIn: true,
      createdAt: now,
      updatedAt: now,
    });
  };

  item("lib_photo_tops", null, "group", "上装", "可复用的上衣与外套内搭。");
  item("lib_white_tee", "lib_photo_tops", "option", "白 T", "", fields, { field_color: "白色" });
  item("lib_print_tee", "lib_photo_tops", "option", "印花 T");
  item("lib_white_shirt", "lib_photo_tops", "option", "白衬衫", "基础款，可记录本次拍摄选择的品牌与尺码。", fields, { field_brand: "", field_color: "白色", field_size: "", field_link: "" });
  item("lib_stripe_shirt", "lib_photo_tops", "option", "条纹衬衫");
  item("lib_denim_shirt", "lib_photo_tops", "option", "牛仔衬衫");
  item("lib_polo", "lib_photo_tops", "option", "Polo");
  item("lib_knit", "lib_photo_tops", "option", "针织衫");
  item("lib_cardigan", "lib_photo_tops", "option", "开衫");

  item("lib_photo_outerwear", null, "group", "外套", "大衣、夹克与风衣。");
  item("lib_coat", "lib_photo_outerwear", "option", "大衣", "", fields, { field_color: "" });
  item("lib_jacket", "lib_photo_outerwear", "option", "夹克");
  item("lib_trench", "lib_photo_outerwear", "option", "风衣");

  item("lib_photo_bottoms", null, "group", "下装", "裙装、裤装与其他下装。");
  item("lib_skirt", "lib_photo_bottoms", "option", "半身裙");
  item("lib_jeans", "lib_photo_bottoms", "option", "牛仔裤");
  item("lib_trousers", "lib_photo_bottoms", "option", "西裤");

  item("lib_photo_makeup", null, "group", "妆容", "底妆、眼妆、唇妆与修容。");
  item("lib_makeup_base", "lib_photo_makeup", "option", "底妆");
  item("lib_makeup_eye", "lib_photo_makeup", "option", "眼妆");
  item("lib_makeup_lip", "lib_photo_makeup", "option", "唇妆");
  item("lib_makeup_contour", "lib_photo_makeup", "option", "修容");

  item("lib_photo_props", null, "group", "道具", "相机、花束、雨伞与配饰。");
  item("lib_camera", "lib_photo_props", "option", "相机");
  item("lib_bouquet", "lib_photo_props", "option", "花束");
  item("lib_umbrella", "lib_photo_props", "option", "雨伞");
  item("lib_beret", "lib_photo_props", "option", "贝雷帽");

  item("lib_fitness_parts", null, "group", "训练部位");
  item("lib_fit_chest", "lib_fitness_parts", "option", "胸部");
  item("lib_fit_back", "lib_fitness_parts", "option", "背部");
  item("lib_fit_legs", "lib_fitness_parts", "option", "腿部");
  item("lib_fit_shoulder", "lib_fitness_parts", "option", "肩部");

  item("lib_fitness_moves", null, "group", "训练动作");
  item("lib_fit_squat", "lib_fitness_moves", "option", "深蹲");
  item("lib_fit_bench", "lib_fitness_moves", "option", "卧推");
  item("lib_fit_row", "lib_fitness_moves", "option", "划船");
  item("lib_fit_press", "lib_fitness_moves", "option", "推举");

  item("lib_food_dishes", null, "group", "菜品");
  item("lib_food_main", "lib_food_dishes", "option", "主菜");
  item("lib_food_drink", "lib_food_dishes", "option", "饮品");
  item("lib_food_dessert", "lib_food_dishes", "option", "甜品");

  return { templates, templateVersions, templateNodes, libraryItems };
}
