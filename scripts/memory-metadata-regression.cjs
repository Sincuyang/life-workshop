// T08. No disk media, real database, camera location or system clock metadata.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function load(name, imports = {}) {
  const source = fs.readFileSync("src/lib/memory/import/" + name + ".ts", "utf8");
  const js = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  const exports = {};
  new Function("exports", "require", js)(exports, key => {
    assert.ok(Object.hasOwn(imports, key), key);
    return imports[key];
  });
  return exports;
}

const metadata = load("metadata");
const { readCapture, reading, replaceCapture } = metadata;
let rows = new Map(), failAfter = Infinity;
const db = {
  assets: {
    async bulkGet(ids) { return ids.map(id => structuredClone(rows.get(id))); },
    async bulkPut(records) {
      for (const record of records) {
        if (--failAfter === 0) throw Error("quota");
        rows.set(record.id, structuredClone(record));
      }
    },
  },
  async transaction(mode, table, fn) {
    assert.equal(mode, "rw");
    assert.equal(table, this.assets, "Only asset metadata may be written");
    const prior = structuredClone(rows);
    try { return await fn(); }
    catch (error) { rows = prior; throw error; }
  },
};
const { previewCorrections, saveCorrections } = load("correction", { "../../../db": { db }, "./metadata": metadata });

function tiff(tags, little = true, orientation = 6) {
  const buf = Buffer.alloc(1024);
  const u16 = (i, v) => little ? buf.writeUInt16LE(v, i) : buf.writeUInt16BE(v, i);
  const u32 = (i, v) => little ? buf.writeUInt32LE(v, i) : buf.writeUInt32BE(v, i);
  buf.write(little ? "II" : "MM");
  u16(2, 42); u32(4, 8); u16(8, 2);
  u16(10, 0x112); u16(12, 3); u32(14, 1); u16(18, orientation);
  u16(22, 0x8769); u16(24, 4); u32(26, 1); u32(30, 38);
  const fields = Object.entries(tags);
  u16(38, fields.length);
  let p = 44 + fields.length * 12;
  fields.forEach(([tag, text], i) => {
    const at = 40 + i * 12;
    u16(at, Number(tag)); u16(at + 2, 2); u32(at + 4, text.length + 1);
    if (text.length < 4) buf.write(text, at + 8);
    else { u32(at + 8, p); buf.write(text, p); p += text.length + 1; }
  });
  return buf.subarray(0, p);
}
function jpeg(tiffData) {
  const head = Buffer.from([0xff,0xd8,0xff,0xe0,0,2,0xff,0xe1,0,0]);
  head.writeUInt16BE(tiffData.length + 8, 8);
  return new Blob([head, "Exif\0\0", tiffData, Buffer.from([0xff,0xd9])], { type: "image/jpeg" });
}
function movie(day, version) {
  function box(name, bytes) {
    const h = Buffer.alloc(8);
    h.writeUInt32BE(bytes.length + 8);
    h.write(name, 4);
    return Buffer.concat([h, bytes]);
  }
  const stamp = day ? (Date.parse(day) - Date.UTC(1904, 0, 1)) / 1000 : 0;
  const header = Buffer.alloc(96);
  header[0] = version;
  if (version) header.writeBigUInt64BE(BigInt(stamp), 4);
  else header.writeUInt32BE(stamp, 4);
  return new Blob([box("ftyp", Buffer.from("isom")), box("mdat", Buffer.alloc(400000)),
    box("moov", box("mvhd", header))], { type: "video/mp4" });
}
function asset(id, capture) {
  return { id, name: id + ".jpg", kind: "image", tags: ["synthetic"], createdAt: "2026-09-10",
    byteRevision: 3, contentHash: "unchanged", ...capture };
}

async function run() {
  const local = await readCapture(jpeg(tiff({ 0x9003:"2025:03:09 02:30:12", 0x9291:"007" })));
  assert.equal(local.captureDay, "2025-03-09");
  assert.equal(local.captureTime, "02:30:12.007");
  assert.equal(local.capturePrecision, "subsecond");
  assert.equal(local.captureInstant, undefined);
  assert.equal(local.orientation, 6);
  assert.equal(local.captureRaw, "2025:03:09 02:30:12");
  const east = await readCapture(jpeg(tiff({
    0x9003:"2024:03:01 00:15:08", 0x9011:"+08:00", 0x9291:"987654",
    0x9004:"2026:01:01 00:00:00", 0x9012:"-05:00", 0x010e:"not-to-be-collected",
  }, false, 8)));
  assert.equal(east.timeSource, "exif");
  assert.equal(east.captureDay, "2024-03-01");
  assert.equal(east.captureOffset, "+08:00");
  assert.equal(east.captureInstant, "2024-02-29T16:15:08.987654Z");
  assert.equal(east.orientation, 8);
  assert.ok(!JSON.stringify(east).includes("not-to-be-collected"));
  const scan = await readCapture(new Blob([tiff({0x9004:"2025:12:31 23:58:59",0x9012:"-05:30"},false)]));
  assert.equal(scan.timeSource, "digitized");
  assert.equal(scan.captureInstant, "2026-01-01T05:28:59.000Z");
  for (const date of ["0000:00:00 00:00:00", "2025:02:29 12:00:00", "2020:02: 1 12:00:00", "2023:12:17 24:00:00"]) {
    const invalid = await readCapture(jpeg(tiff({0x9003:date})));
    assert.equal(invalid.timeSource, "unknown");
    assert.equal(invalid.captureDay, undefined);
  }
  const badOffset = await readCapture(jpeg(tiff({0x9003:"2022:01:02 00:00:00",0x9011:"+25:00"})));
  assert.equal(badOffset.captureDay, "2022-01-02");
  assert.equal(badOffset.captureInstant, undefined);
  const noDate = await readCapture(new File(["not exif"], "2026-08-08.jpg", { lastModified: Date.now() }));
  assert.deepEqual(noDate, {timeSource:"unknown"});
  const corrupt = tiff({0x9003:"2018:07:31 00:21:01"});
  corrupt.writeUInt32LE(0xffffffff, 30);
  assert.equal((await readCapture(jpeg(corrupt))).captureDay, undefined);
  for (const version of [0, 1]) {
    const iso = version ? "2050-03-31T18:35:11.000Z" : "2025-10-04T23:30:01.000Z";
    const clip = await readCapture(movie(iso, version));
    assert.equal(clip.timeSource, "video");
    assert.equal(clip.captureInstant, iso);
    assert.equal((await readCapture(movie(null, version))).captureDay, undefined);
  }
  assert.equal((await readCapture(new Blob([Buffer.from([0,0,0,1]), "moov"]))).timeSource, "unknown");
  const repeated = ["-04:00","-05:00"].map(offset => reading("2025-11-02","01:30",offset,"manual"));
  assert.equal(Date.parse(repeated[1].captureInstant) - Date.parse(repeated[0].captureInstant), 3600000);
  const items = [asset("a", east), asset("b", local), asset("c", noDate)];
  const before = structuredClone(items);
  const shift = {mode:"shift",minutes:-30};
  const p = previewCorrections(items, shift);
  assert.deepEqual(items, before);
  assert.equal(p.count, 2);
  assert.equal(p.crossed, 1);
  assert.equal(p.rows[0].next.captureDay, "2024-02-29");
  assert.equal(p.rows[0].next.captureTime, "23:45:08.987654");
  assert.equal(p.rows[0].next.captureOffset, "+08:00");
  assert.equal(p.rows[1].next.captureInstant, undefined);
  assert.equal(p.rows[2].next, undefined);
  const onlyUnknown = previewCorrections(items, {mode:"set",day:"1999-12-31",missingOnly:true});
  assert.equal(onlyUnknown.count, 1);
  const day = onlyUnknown.rows[2].next;
  assert.equal(day.capturePrecision, "day");
  assert.equal(day.captureInstant, undefined);
  assert.equal(previewCorrections([asset("d", day)], shift).count, 0);
  assert.equal(previewCorrections([asset("d", day)], {mode:"shift", minutes:1440}).rows[0].next.captureDay, "2000-01-01");
  assert.throws(() => previewCorrections(items, {mode:"set",offset:"+14:01"}), /偏移/);
  assert.throws(() => previewCorrections(items, {mode:"set",day:"2025-02-29"}), /日期/);

  rows = new Map(items.map(a => [a.id, structuredClone(a)]));
  failAfter = 2;
  await assert.rejects(saveCorrections(items, shift), /quota/);
  assert.deepEqual([...rows.values()], before);
  failAfter = Infinity;
  assert.equal(await saveCorrections(items, shift), 2);
  await assert.rejects(saveCorrections(items, shift), /变化/);
  const manual = rows.get("a");
  assert.equal(manual.timeSource, "manual");
  assert.equal(manual.captureRevision, 1);
  assert.equal(manual.captureOriginal.captureDay, "2024-03-01");
  assert.equal(manual.captureRaw, east.captureRaw);
  assert.equal(manual.byteRevision, 3);
  assert.equal(manual.contentHash, "unchanged");
  assert.equal(manual.createdAt, items[0].createdAt);
  const replaced = replaceCapture(manual, noDate);
  assert.equal(replaced.captureDay, undefined);
  assert.equal(replaced.capturePrevious, undefined);
  assert.equal(replaced.orientation, undefined);
  assert.equal(replaced.captureRaw, undefined);
  assert.equal(await saveCorrections([...rows.values()], {mode:"undo"}), 2);
  assert.equal(rows.get("a").captureInstant, east.captureInstant);
  assert.equal(rows.get("a").captureRevision, 2);
  assert.equal(rows.get("a").capturePrevious, undefined);
  assert.equal(rows.get("a").timeSource, "exif");
  assert.equal(rows.get("b").captureTime, local.captureTime);
  assert.deepEqual(rows.get("c"), before[2]);
  await saveCorrections([rows.get("c")], {mode:"set", day:"2011-08-01", time:"23:59", offset:"-08:00"});
  assert.equal(rows.get("c").captureInstant, "2011-08-02T07:59:00.000Z");
  await saveCorrections([rows.get("c")], {mode:"undo"});
  assert.equal(rows.get("c").captureDay, undefined);
  const stale = [...rows.values()];
  rows.set("a", {...rows.get("a"),byteRevision:4});
  await assert.rejects(saveCorrections(stale, shift), /变化/);
  assert.deepEqual(rows.get("b"), stale[1]);
  console.log("PASS T08: synthetic EXIF, digitized, rotation, UTC offsets, DST, video, unknown, preview, batch, rollback and undo");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
