// BẢNG HÀNG (2026-12-05, mẫu map.c-a.vn) — lib/bangHang.ts, cùng luật web src/components/FloorPlan/bangHang.ts.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadTs } = require("./helpers/loadTs.cjs");

const deq = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
const lib = loadTs("lib/bangHang.ts");
const m = (loaiCan, dt = "78,6", huongBC = "Tây Nam", view = "NGK") => ({ loaiCan, dt, huongBC, view });
const E = { loaiCan: "", dt: "", huongBC: "", view: "" };
const groupsOf = (layout, n) => lib.buildHeaderGroups(Object.keys(layout), n, (f, i) => layout[f][i]);

test("khối tiêu đề: tầng liền nhau cùng cấu hình chung khối, đổi cấu hình ⇒ khối mới (02 riêng, 03–05 chung)", () => {
  const g = groupsOf({ "02": [m("1PN"), m("2N2VS")], "03": [m("1PN"), m("Studio")], "04": [m("1PN"), m("Studio")], "05": [m("1PN"), m("Studio")] }, 2);
  deq(g.map((x) => x.floors), [["02"], ["03", "04", "05"]]);
});

test("khối tiêu đề: so từng thuộc tính — căn thiếu loại căn / hướng / view hay ô trống không tách khối; tiêu đề bổ sung từ tầng sau", () => {
  const g = groupsOf({ "21": [{ ...E, dt: "57,7" }, E], "22": [m("2PN", "57,7"), m("Duplex")] }, 2);
  assert.equal(g.length, 1);
  deq(g[0].metas.map((x) => x.loaiCan), ["2PN", "Duplex"]);
  assert.equal(groupsOf({ "03": [m("1PN", "45,3")], "04": [m("1PN", "45,1")] }, 1).length, 2);
});

test("thuộc tính trục từ ô căn buildGrid; DT kiểu Việt Nam 1 số lẻ", () => {
  deq(lib.axisMetaOf({ TenLoaiCanHo: "2N2VS", DTThongThuy: 78.6, TenHuongBC: "Tây Nam", TenView: "NGK" }), m("2N2VS"));
  assert.equal(lib.fmtArea(45), "45");
  assert.equal(lib.fmtArea(102.94), "102,9");
  assert.equal(lib.fmtArea(null), "");
  deq(lib.axisMetaOf(undefined), E);
});

test("VIEW gộp ô liền nhau cùng giá trị; màu loại căn theo thứ tự xuất hiện", () => {
  deq(lib.mergeRuns(["NGK", "NGK", "NK", "NGK"]), [{ value: "NGK", span: 2 }, { value: "NK", span: 1 }, { value: "NGK", span: 1 }]);
  const idx = lib.loaiCanIndex(["", "1PN", "2PN", "1PN"]);
  assert.equal(idx.get("1PN"), 0);
  assert.equal(idx.get("2PN"), 1);
  assert.equal(idx.size, 2);
});

test("tầng nhỏ lên trên (12 < 12A < 14), nhãn tầng / trục gọn", () => {
  const f = lib.sortFloors([{ tenTang: "Tầng 14" }, { tenTang: "12A" }, { tenTang: "Tầng 3" }, { tenTang: "12" }]);
  deq(f.map((x) => x.tenTang), ["Tầng 3", "12", "12A", "Tầng 14"]);
  assert.equal(lib.floorLabel("Tầng 12A"), "12A");
  assert.equal(lib.axisLabel("Vị trí02"), "02");
  assert.equal(lib.axisLabel("5"), "05");
  assert.equal(lib.axisLabel("05A"), "05A");
});

test("chữ trong ô: giá triệu / đơn giá m² chỉ căn Mở bán, mã căn mọi căn", () => {
  const cell = { KyHieu: "SA-21-03", GiaBan: 12_867_000_000, DTThongThuy: 182.9, DGGomVAT: 70_350_000 };
  assert.equal(lib.cellValueText(cell, "price", true), "12.867");
  assert.equal(lib.cellValueText(cell, "price", false), "");
  assert.equal(lib.cellValueText(cell, "unitPrice", true), "70,4");
  assert.equal(lib.cellValueText({ ...cell, DGGomVAT: null }, "unitPrice", true), "70,3"); // 12.867 tỷ ÷ 182,9 m² = 70,349…
  assert.equal(lib.cellValueText(cell, "code", false), "SA-21-03");
  assert.equal(lib.cellValueText({ GiaBan: null }, "price", true), "");
  assert.ok(lib.isCellValueMode("unitPrice") && !lib.isCellValueMode("x"));
});

test("giá bảng giá đang áp dụng (fn_nv_app_so_do bg_*) ưu tiên hơn giá trên căn; không có ⇒ giá trên căn", () => {
  const cell = { KyHieu: "C7-0901", GiaBan: null, DGGomVAT: null, DTThongThuy: 77.69, BgTongGomVAT: 8_752_779_017, BgDonGiaGomVAT: 112_662_878 };
  assert.equal(lib.cellValueText(cell, "price", true), "8.753");
  assert.equal(lib.cellValueText(cell, "unitPrice", true), "112,7");
  // bảng giá thiếu đơn giá ⇒ tổng bảng giá ÷ DT, KHÔNG lấy đơn giá trên căn (khác nguồn)
  assert.equal(lib.cellValueText({ ...cell, BgDonGiaGomVAT: null, DGGomVAT: 99_000_000 }, "unitPrice", true), "112,7");
  // không có trong bảng giá ⇒ giá trên căn
  assert.equal(lib.cellValueText({ GiaBan: 2_675_000_000, BgTongGomVAT: null }, "price", true), "2.675");
  assert.equal(lib.cellValueText({ GiaBan: null, BgTongGomVAT: null }, "price", true), "");
});
