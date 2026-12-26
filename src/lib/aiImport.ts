import { parseDocument } from "yaml";

export interface AiImportPosition { offset: number; line: number; column: number }
export interface AiImportError {
  code: "empty" | "too-large" | "no-object" | "needs-repair" | "parse-error";
  message: string;
  position?: AiImportPosition;
  detail?: string;
  repairs?: string[];
}
export interface AiImportSuccess {
  ok: true;
  data: Record<string, unknown>;
  format: "json" | "json-repaired" | "yaml";
  source: "reply" | "code-block";
  repairs: string[];
  extracted: string;
}
export interface AiImportFailure { ok: false; error: AiImportError }
export type AiImportResult = AiImportSuccess | AiImportFailure;

type JsonRepair = { ok: true; data: unknown; text: string; repairs: string[] } | { ok: false; error: unknown; text: string; repairs: string[] };
type Candidate = { text: string; start: number; kind: "json" | "yaml"; source: "reply" | "code-block"; unclosed?: boolean };

const MAX_IMPORT_CHARS = 2_000_000;
const BOUNDARY = /^[\s\uFEFF]+/;

function trimWithOffset(text: string, base: number) {
  const leading = text.match(BOUNDARY)?.[0].length ?? 0;
  const trimmed = text.slice(leading).replace(/[\s\uFEFF]+$/, "");
  return { text: trimmed, start: base + leading };
}

function positionAt(raw: string, offset: number): AiImportPosition {
  const bounded = Math.max(0, Math.min(raw.length, offset));
  const lines = raw.slice(0, bounded).split("\n");
  return { offset: bounded, line: lines.length, column: lines[lines.length - 1].length + 1 };
}

function positionText(position?: AiImportPosition) {
  return position ? `第 ${position.line} 行、第 ${position.column} 列（第 ${position.offset + 1} 个字符）` : "";
}

function scanJsonObjects(text: string, base: number): Candidate[] {
  const found: Candidate[] = [];
  let start = -1, depth = 0, inString = false, escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (start < 0) {
      if (char === "{") { start = i; depth = 1; inString = false; escaped = false; }
      continue;
    }
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        found.push({ text: text.slice(start, i + 1), start: base + start, kind: "json", source: "reply" });
        start = -1;
      }
    }
  }
  if (start >= 0) found.push({ text: text.slice(start), start: base + start, kind: "json", source: "reply", unclosed: true });
  return found;
}

function collectCandidates(raw: string): Candidate[] {
  const blocks: Candidate[] = [];
  const fence = /```[ \t]*(?:([a-zA-Z0-9_-]+)[^\r\n]*)?\r?\n([\s\S]*?)```/g;
  for (const match of raw.matchAll(fence)) {
    const language = (match[1] ?? "").toLowerCase();
    const rawContent = match[2];
    const contentOffset = match[0].indexOf(rawContent);
    const trimmed = trimWithOffset(rawContent, (match.index ?? 0) + contentOffset);
    if (["json", "jsonc"].includes(language)) blocks.push({ ...trimmed, kind: "json", source: "code-block" });
    else if (["yaml", "yml"].includes(language)) blocks.push({ ...trimmed, kind: "yaml", source: "code-block" });
    else if (!language) blocks.push({ ...trimmed, kind: trimmed.text.includes("{") ? "json" : "yaml", source: "code-block" });
  }
  const jsonBlocks = blocks.filter(block => block.kind === "json");
  const yamlBlocks = blocks.filter(block => block.kind === "yaml");
  if (jsonBlocks.length) {
    return jsonBlocks.flatMap(block => {
      const nested = scanJsonObjects(block.text, block.start).map(candidate => ({ ...candidate, source: "code-block" as const }));
      return nested.length ? nested : [{ ...block, source: "code-block" as const }];
    });
  }
  if (yamlBlocks.length) return yamlBlocks;
  const trimmed = trimWithOffset(raw, 0);
  if (trimmed.text.includes("{")) {
    const found = scanJsonObjects(trimmed.text, trimmed.start);
    if (found.length) return found;
    const start = raw.indexOf("{");
    return [{ text: raw.slice(start), start, kind: "json", source: "reply", unclosed: true }];
  }
  return [{ ...trimmed, kind: "yaml", source: "reply" }];
}

function parseYamlObject(text: string): Record<string, unknown> | undefined {
  try {
    const doc = parseDocument(text, { uniqueKeys: true });
    if (doc.errors.length || doc.warnings.length) return undefined;
    const value = doc.toJS({ maxAliasCount: 0 });
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  } catch { return undefined; }
}

function stripInvalidEscapes(text: string) {
  let out = "", inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === "\\") {
      const next = text[i + 1];
      if (!inString) continue;
      if (next === undefined) continue;
      if ('"\\/bfnrt'.includes(next)) { out += char + next; i += 1; continue; }
      if (next === "u" && /^[a-fA-F0-9]{4}$/.test(text.slice(i + 2, i + 6))) { out += text.slice(i, i + 6); i += 5; continue; }
      continue;
    }
    out += char;
    if (char === '"') inString = !inString;
  }
  return { text: out, changed: out !== text };
}

function stripJsonComments(text: string) {
  let out = "", inString = false, escaped = false, changed = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      out += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') { inString = true; out += char; continue; }
    if (char === "/" && text[i + 1] === "/") {
      changed = true; i += 1;
      while (i + 1 < text.length && text[i + 1] !== "\n" && text[i + 1] !== "\r") i += 1;
      continue;
    }
    if (char === "/" && text[i + 1] === "*") {
      changed = true; i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i += 1;
      i += 1; continue;
    }
    out += char;
  }
  return { text: out, changed };
}

function escapeStringControls(text: string) {
  let out = "", inString = false, escaped = false, changed = false;
  for (const char of text) {
    if (inString) {
      if (escaped) { out += char; escaped = false; continue; }
      if (char === "\\") { out += char; escaped = true; continue; }
      if (char === '"') { inString = false; out += char; continue; }
      const code = char.charCodeAt(0);
      if (code < 0x20) {
        changed = true;
        out += char === "\n" ? "\\n" : char === "\r" ? "\\r" : char === "\t" ? "\\t" : "\\u" + code.toString(16).padStart(4, "0");
        continue;
      }
      out += char; continue;
    }
    out += char;
    if (char === '"') inString = true;
  }
  return { text: out, changed };
}

function removeTrailingCommas(text: string) {
  let out = "", inString = false, escaped = false, changed = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      out += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') { inString = true; out += char; continue; }
    if (char === ",") {
      let next = i + 1;
      while (/\s/.test(text[next] ?? "")) next += 1;
      if (text[next] === "}" || text[next] === "]") { changed = true; continue; }
    }
    out += char;
  }
  return { text: out, changed };
}

function parseJsonAfterRepair(text: string): JsonRepair {
  const steps: Array<{ label: string; run: (value: string) => { text: string; changed: boolean } }> = [
    { label: "移除 Markdown 多余反斜杠", run: stripInvalidEscapes },
    { label: "移除 JSON 注释", run: stripJsonComments },
    { label: "转义字符串内的换行或控制字符", run: escapeStringControls },
    { label: "移除对象/数组末尾的多余逗号", run: removeTrailingCommas },
  ];
  let current = text; const repairs: string[] = []; let lastError: unknown = new Error("JSON 解析失败");
  for (const step of steps) {
    const next = step.run(current);
    if (!next.changed) continue;
    current = next.text; repairs.push(step.label);
    try { return { ok: true, data: JSON.parse(current), text: current, repairs }; }
    catch (error) { lastError = error; }
  }
  return { ok: false, error: lastError, text: current, repairs };
}

function scoreData(data: Record<string, unknown>) {
  let score = 0;
  if ("cards" in data) score += 12;
  if ("nodes" in data) score += 8;
  if ("categories" in data || "templates" in data) score += 10;
  if ("schema" in data) score += 4;
  if ("type" in data) score += 2;
  if ("name" in data) score += 3;
  if ("content" in data) score += 1;
  if ("metadata" in data) score += 1;
  return score;
}

function errorOffset(error: unknown, text: string) {
  const message = String((error as Error)?.message ?? error);
  const position = message.match(/position\s+(\d+)/i) ?? message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  if (!position) return text.length;
  if (message.match(/line\s+(\d+)\s+column\s+(\d+)/i)) {
    const lines = message.match(/line\s+(\d+)\s+column\s+(\d+)/i)!;
    const line = Number(lines[1]), column = Number(lines[2]);
    const offset = text.split("\n").slice(0, line - 1).reduce((sum, item) => sum + item.length + 1, 0) + column - 1;
    return Math.max(0, Math.min(text.length, offset));
  }
  return Math.max(0, Math.min(text.length, Number(position[1])));
}

function chineseParseMessage(error: unknown) {
  const detail = String((error as Error)?.message ?? error);
  if (/end of (JSON )?input|unterminated|unexpected end/i.test(detail)) return "JSON 内容不完整，可能缺少结尾的 }、] 或引号";
  if (/Bad control character|control character.*string/i.test(detail)) return "JSON 字符串中有未转义的换行或控制字符";
  if (/Expected property name|Expected double-quoted property/i.test(detail)) return "JSON 对象的键名需要用双引号，且检查前一项后的逗号";
  if (/Expected ','|Expected ',' or|after property value|after array element|Unexpected non-whitespace/i.test(detail)) return "JSON 结构不完整：可能缺少逗号、引号或括号不匹配";
  if (/Unexpected token|Unexpected character/i.test(detail)) return "JSON 语法有误：存在不支持的符号、引号或多余内容";
  return "JSON 语法有误，请检查引号、逗号和括号";
}

function failure(code: AiImportError["code"], message: string, rest: Omit<AiImportError, "code" | "message"> = {}): AiImportFailure {
  return { ok: false, error: { code, message, ...rest } };
}

/** Parse a pasted AI reply. Standard JSON is always attempted before any targeted repair. */
export function parseAiReply(raw: string, options: { repair?: boolean } = {}): AiImportResult {
  if (!raw.trim()) return failure("empty", "请先粘贴 AI 回复");
  if (raw.length > MAX_IMPORT_CHARS) return failure("too-large", "内容过长，请分批导入（最多 200 万个字符）");
  const candidates = collectCandidates(raw);
  const successes: Array<AiImportSuccess & { score: number }> = [];
  const failures: Array<AiImportFailure & { score: number; positionStart: number }> = [];
  for (const candidate of candidates) {
    if (!candidate.text.trim()) continue;
    if (candidate.kind === "yaml") {
      const data = parseYamlObject(candidate.text);
      if (data && ("name" in data || "cards" in data || "nodes" in data || "type" in data || "categories" in data || "templates" in data || "schema" in data)) {
        successes.push({ ok: true, data, format: "yaml", source: candidate.source, repairs: [], extracted: candidate.text, score: scoreData(data) });
      } else {
        failures.push({ ...failure("no-object", "没有找到可导入的蓝图对象，请粘贴完整的 JSON 或 YAML"), score: 0, positionStart: candidate.start });
      }
      continue;
    }
    const standardError = (() => { try { const data = JSON.parse(candidate.text); return { data }; } catch (error) { return { error }; } })();
    if ("data" in standardError) {
      const data = standardError.data;
      if (data && typeof data === "object" && !Array.isArray(data)) {
        successes.push({ ok: true, data, format: "json", source: candidate.source, repairs: [], extracted: candidate.text, score: scoreData(data) });
        continue;
      }
      failures.push({ ...failure("no-object", "提取到的 JSON 不是对象，请粘贴包含 name/cards 等字段的对象"), score: 0, positionStart: candidate.start });
      continue;
    }
    const standard = standardError.error;
    const offset = errorOffset(standard, candidate.text);
    const position = positionAt(raw, candidate.start + offset);
    const detail = String((standard as Error)?.message ?? standard);
    if (!options.repair) {
      const preview = parseJsonAfterRepair(candidate.text);
      if (preview.ok && preview.data && typeof preview.data === "object" && !Array.isArray(preview.data)) {
        failures.push({
          ...failure("needs-repair", `${chineseParseMessage(standard)}（${positionText(position)}）。检测到可自动修复的格式问题，原始输入保持不变。`, { position, detail, repairs: preview.repairs }),
          score: scoreData(preview.data as Record<string, unknown>), positionStart: candidate.start,
        });
        continue;
      }
      const yamlData = parseYamlObject(candidate.text);
      if (yamlData) {
        failures.push({
          ...failure("needs-repair", `${chineseParseMessage(standard)}（${positionText(position)}）。可使用 YAML 兼容模式读取，原始输入保持不变。`, { position, detail, repairs: ["按 YAML 兼容模式读取"] }),
          score: scoreData(yamlData), positionStart: candidate.start,
        });
        continue;
      }
      failures.push({ ...failure("parse-error", `${chineseParseMessage(standard)}（${positionText(position)}）。自动修复后仍无法解析，原始输入已保留。`, { position, detail }), score: 0, positionStart: candidate.start });
      continue;
    }
    const repaired = parseJsonAfterRepair(candidate.text);
    if (repaired.ok && repaired.data && typeof repaired.data === "object" && !Array.isArray(repaired.data)) {
      successes.push({ ok: true, data: repaired.data as Record<string, unknown>, format: "json-repaired", source: candidate.source, repairs: repaired.repairs, extracted: repaired.text, score: scoreData(repaired.data as Record<string, unknown>) });
      continue;
    }
    const yamlData = parseYamlObject(candidate.text);
    if (yamlData) {
      successes.push({ ok: true, data: yamlData, format: "yaml", source: candidate.source, repairs: ["按 YAML 兼容模式读取"], extracted: candidate.text, score: scoreData(yamlData) });
      continue;
    }
    const attempted = repaired.repairs.length ? `已尝试：${repaired.repairs.join("、")}，仍未成功。` : "";
    failures.push({ ...failure("parse-error", `${chineseParseMessage(standard)}（${positionText(position)}）。${attempted}原始输入已保留，请检查位置后手动修改。`, { position, detail, repairs: repaired.repairs }), score: 0, positionStart: candidate.start });
  }
  if (successes.length) {
    successes.sort((left, right) => right.score - left.score);
    const { score: _score, ...success } = successes[0];
    return success;
  }
  const needsRepair = failures.filter(item => item.error.code === "needs-repair").sort((left, right) => right.score - left.score)[0];
  if (needsRepair) {
    const { score: _score, positionStart: _positionStart, ...rest } = needsRepair;
    return rest;
  }
  const best = failures[0];
  if (!best) return failure("no-object", "没有找到可导入的 JSON 对象，请粘贴 AI 回复中的完整 JSON 代码块");
  const { score: _score, positionStart: _positionStart, ...rest } = best;
  return rest;
}
