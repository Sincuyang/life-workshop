export interface CaptureReading {
  captureDay?: string;
  captureTime?: string;
  captureOffset?: string;
  capturePrecision?: "day" | "minute" | "second" | "subsecond";
  captureInstant?: string;
  timeSource?: "unknown" | "exif" | "digitized" | "video" | "manual";
}

export interface CaptureMetadata extends CaptureReading {
  orientation?: number;
  captureRaw?: string;
  captureOriginal?: CaptureReading;
  capturePrevious?: CaptureReading;
  captureRevision?: number;
}

const captureFields = [
  "captureDay", "captureTime", "captureOffset", "capturePrecision", "captureInstant", "timeSource",
  "orientation", "captureRaw", "captureOriginal", "capturePrevious", "captureRevision",
] as const;

// Replacement of the original bytes also invalidates the old manual time and undo state.
export function replaceCapture<T extends object>(old: T, parsed: CaptureMetadata): T & CaptureMetadata {
  const next: T & CaptureMetadata = { ...old };
  for (const key of captureFields) delete next[key];
  return Object.assign(next, parsed);
}

export function validOffset(value: string) {
  return /^[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00)$/.test(value);
}

// UTC arithmetic here validates a civil calendar. Never infer a time zone from the host.
export function reading(day: string, time: string | undefined, offset: string | undefined,
  source: NonNullable<CaptureReading["timeSource"]>): CaptureReading {
  const stamp = Date.parse(day + "T00:00:00Z");
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || day.startsWith("0000") || !Number.isFinite(stamp)
      || new Date(stamp).toISOString().slice(0, 10) !== day) throw Error("请输入有效的拍摄日期");
  if (offset !== undefined && !validOffset(offset)) throw Error("时区偏移请按 +08:00 或 -05:00 填写");
  const value: CaptureReading = { captureDay: day, capturePrecision: "day", timeSource: source };
  if (offset) value.captureOffset = offset;
  if (time !== undefined) {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?$/.test(time))
      throw Error("请输入有效的时分或时分秒");
    value.captureTime = time;
    value.capturePrecision = time.includes(".") ? "subsecond" : time.length === 5 ? "minute" : "second";
    if (offset) {
      const [clock, fraction] = time.split(".");
      const instant = new Date(day + "T" + clock + offset).toISOString();
      value.captureInstant = fraction ? instant.replace(".000Z", "." + fraction + "Z") : instant;
    }
  }
  return value;
}

const limit = 256 * 1024;
const unknown = (): CaptureMetadata => ({ timeSource: "unknown" });
function original(value: CaptureReading, raw: string): CaptureMetadata {
  return { ...value, captureOriginal: { ...value }, captureRaw: raw };
}
function ascii(view: DataView, at: number, count: number) {
  let value = "";
  for (let i = 0; i < count; i++) {
    const byte = view.getUint8(at + i);
    if (byte === 0) break;
    value += String.fromCharCode(byte);
  }
  return value;
}

// Read only whitelisted TIFF tags. No thumbnail, GPS directory, serial number or image decoding.
function tiff(data: Uint8Array): CaptureMetadata {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const endian = view.getUint16(0);
  const little = endian === 0x4949;
  const u16 = (i: number) => view.getUint16(i, little);
  const u32 = (i: number) => view.getUint32(i, little);
  if ((!little && endian !== 0x4d4d) || u16(2) !== 42) return unknown();
  const tags = new Map<number, string>();
  let exif = 0, orientation = 0;
  function directory(at: number, root: boolean) {
    if (at < 8 || at + 2 > data.length) return;
    const count = u16(at);
    if (count > 512 || at + 2 + count * 12 > data.length) return;
    for (let i = 0; i < count; i++) {
      const entry = at + 2 + i * 12;
      const tag = u16(entry), type = u16(entry + 2), length = u32(entry + 4);
      if (root && tag === 0x8769 && type === 4 && length === 1) exif = u32(entry + 8);
      if (root && tag === 0x0112 && type === 3 && length === 1) orientation = u16(entry + 8);
      if (type !== 2 || !length || length > 32 ||
          ![0x9003, 0x9004, 0x9011, 0x9012, 0x9291, 0x9292].includes(tag)) continue;
      const offset = length <= 4 ? entry + 8 : u32(entry + 8);
      if (offset + length <= data.length) tags.set(tag, ascii(view, offset, length));
    }
  }
  directory(u32(4), true);
  if (exif) directory(exif, false);
  let value = unknown();
  for (const i of [0, 1]) {
    const raw = tags.get(0x9003 + i);
    if (!raw || !/^\d{4}:\d\d:\d\d \d\d:\d\d:\d\d$/.test(raw)) continue;
    const day = raw.slice(0, 10).replace(/:/g, "-");
    const offset = tags.get(0x9011 + i);
    const fraction = tags.get(0x9291 + i)?.trim();
    const time = raw.slice(11) + (fraction && /^\d{1,9}$/.test(fraction) ? "." + fraction : "");
    try {
      value = original(reading(day, time, offset && validOffset(offset) ? offset : undefined,
        i === 0 ? "exif" : "digitized"), raw);
      break;
    } catch { /* Invalid camera dates may still have a usable digitization timestamp. */ }
  }
  if (orientation >= 1 && orientation <= 8) value.orientation = orientation;
  return value;
}

function jpeg(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 2;
  while (i + 4 <= bytes.length && bytes[i] === 0xff) {
    while (bytes[i] === 0xff) i++;
    const marker = bytes[i++];
    if (marker === 0xda || marker === 0xd9) break;
    const length = view.getUint16(i);
    if (length < 2 || i + length > bytes.length) break;
    if (marker === 0xe1 && length >= 8 && ascii(view, i + 2, 5) === "Exif" && bytes[i + 7] === 0)
      return tiff(bytes.subarray(i + 8, i + length));
    i += length;
  }
  return unknown();
}

async function chunk(file: Blob, at: number, size: number) {
  const buffer = await file.slice(at, at + size).arrayBuffer();
  return new DataView(buffer);
}

// Jump over image/video payloads using their declared lengths, including moov after mdat.
async function container(file: Blob, kind: "video" | "png" | "webp") {
  let at = kind === "video" ? 0 : kind === "png" ? 8 : 12;
  let end = file.size, movie = false;
  for (let i = 0; i < 96 && at + 8 <= end; i++) {
    const head = await chunk(file, at, Math.min(32, end - at));
    const type = ascii(head, kind === "webp" ? 0 : 4, 4);
    let size = head.getUint32(kind === "webp" ? 4 : 0, kind === "webp");
    if (kind !== "video") {
      const next = at + 8 + size + (kind === "png" ? 4 : size % 2);
      if (next > end) break;
      if (type === (kind === "png" ? "eXIf" : "EXIF")) {
        const bytes = new Uint8Array(await file.slice(at + 8, at + 8 + Math.min(limit, size)).arrayBuffer());
        return tiff(ascii(new DataView(bytes.buffer), 0, 5) === "Exif" && bytes[5] === 0 ? bytes.subarray(6) : bytes);
      }
      if (type === "IEND") break;
      at = next;
      continue;
    }
    let header = 8;
    if (size === 1) { size = Number(head.getBigUint64(8)); header = 16; }
    else if (size === 0) size = end - at;
    if (!Number.isSafeInteger(size) || size < header || at + size > end) break;
    if (type === "moov" && !movie) {
      movie = true;
      end = at + size;
      at += header;
      continue;
    }
    if (movie && type === "mvhd") {
      const version = head.getUint8(header);
      if (version > 1 || size < header + (version ? 12 : 8)) break;
      const seconds = version ? Number(head.getBigUint64(header + 4)) : head.getUint32(header + 4);
      if (!seconds || !Number.isSafeInteger(seconds)) break;
      const iso = new Date(Date.UTC(1904, 0, 1) + seconds * 1000).toISOString();
      if (iso.length !== 24) break;
      return original(reading(iso.slice(0, 10), iso.slice(11, 19), "+00:00", "video"), "mvhd:" + seconds);
    }
    at += size;
  }
  return unknown();
}

export async function readCapture(file: Blob): Promise<CaptureMetadata> {
  try {
    if (file.size < 8) return unknown();
    const header = await chunk(file, 0, 12);
    const magic = ascii(header, 0, 4);
    if (header.getUint16(0) === 0xffd8)
      return jpeg(new Uint8Array(await file.slice(0, limit).arrayBuffer()));
    if (magic === "II" || magic.startsWith("II*") || magic === "MM")
      return tiff(new Uint8Array(await file.slice(0, limit).arrayBuffer()));
    if (header.getUint32(0) === 0x89504e47 && header.getUint32(4) === 0x0d0a1a0a) return await container(file, "png");
    if (magic === "RIFF" && ascii(header, 8, 4) === "WEBP") return await container(file, "webp");
    if (["ftyp", "moov", "mdat", "wide", "free"].includes(ascii(header, 4, 4))) return await container(file, "video");
  } catch { /* Metadata failure is non-fatal. Never infer a date from file or import timestamps. */ }
  return unknown();
}
