import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { readXlsx, unzip, XlsxError } from "../xlsx";

/** A minimal ZIP (local headers + central directory), stored or deflated per file. */
function zip(files: Record<string, string>, deflate = true): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, "utf8");
    const data = deflate ? deflateRawSync(raw) : raw;
    const n = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(deflate ? 8 : 0, 8);
    lh.writeUInt32LE(data.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(n.length, 26);
    locals.push(lh, n, data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(deflate ? 8 : 0, 10);
    ch.writeUInt32LE(data.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(n.length, 28);
    ch.writeUInt32LE(offset, 42);
    central.push(ch, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const WORKBOOK = `<workbook xmlns:r="r"><sheets><sheet name="Read me" sheetId="1" r:id="rId1"/><sheet name="Listings &amp; prices" sheetId="2" r:id="rId2"/></sheets></workbook>`;
const RELS = `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>`;
const SHARED = `<sst><si><t>SKU</t></si><si><r><t>Car </t></r><r><t xml:space="preserve">Model</t></r></si><si><t>Tom &amp; Co &lt;3</t></si></sst>`;
const SHEET2 = `<worksheet><sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>Price</t></is></c></row>
<row r="3"><c r="A3" t="str"><v>1001</v></c><c r="B3" t="s"><v>2</v></c><c r="D3"><v>981.0</v></c><c r="E3" t="b"><v>1</v></c></row>
</sheetData></worksheet>`;

describe("readXlsx", () => {
  for (const deflate of [true, false]) {
    it(`reads sheets in order with shared, inline, number and boolean cells (${deflate ? "deflated" : "stored"})`, () => {
      const book = zip({ "xl/workbook.xml": WORKBOOK, "xl/_rels/workbook.xml.rels": RELS, "xl/sharedStrings.xml": SHARED, "xl/worksheets/sheet1.xml": `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Fill one row per SKU</t></is></c></row></sheetData></worksheet>`, "xl/worksheets/sheet2.xml": SHEET2 }, deflate);
      const sheets = readXlsx(book);
      expect(sheets.map((s) => s.name)).toEqual(["Read me", "Listings & prices"]);
      expect(sheets[1].rows).toEqual([
        ["SKU", "Car Model", "", "Price"],
        [],
        ["1001", "Tom & Co <3", "", "981", "TRUE"],
      ]);
    });
  }

  it("refuses a file that is not a ZIP or not a workbook", () => {
    expect(() => readXlsx(Buffer.from("SKU,Price\nA,1"))).toThrow(XlsxError);
    expect(() => readXlsx(zip({ "word/document.xml": "<w/>" }))).toThrow(XlsxError);
  });

  it("unzip reads only the files asked for", () => {
    const files = unzip(zip({ "a.xml": "<a/>", "b.xml": "<b/>" }), (n) => n === "b.xml");
    expect([...files.keys()]).toEqual(["b.xml"]);
    expect(files.get("b.xml")?.toString()).toBe("<b/>");
  });
});
