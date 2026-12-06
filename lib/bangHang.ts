/**
 * BẢNG HÀNG (2026-12-05, sếp gửi mẫu map.c-a.vn) — lưới căn tab "Lưới" dạng bảng hàng, CÙNG LUẬT với web
 * (web `src/components/FloorPlan/bangHang.ts`, docs-claude/09-decisions.md mục BANG-HANG):
 *  - Cột = trục (vị trí); tiêu đề trục ghi số trục + SỐ PN (danh mục Số PN), tô màu theo số PN (bảng màu cố định theo thứ tự xuất hiện).
 *  - Bấm "Trục" mở DT.TT / H.BC / SỐ PN / VIEW (VIEW gộp ô các trục liền nhau cùng view).
 *  - 05-12 tối (sếp): MỘT tiêu đề duy nhất trên cùng, dính khi cuộn; trục đổi thuộc tính giữa các tầng ⇒ lấy giá trị phổ biến nhất.
 *  - Tầng nhỏ ở trên (như web sortFloors).
 *  - Chữ trong ô: Tổng giá gồm VAT (triệu) / Đơn giá gồm VAT/m² (triệu) / Mã căn — MỌI căn (06-12 sếp "bôi màu không thấy chữ";
 *    căn đã booking / cọc / HĐMB vẫn ghi giá NIÊM YẾT bảng giá đang áp dụng, không phải giá chốt). Trước 06-12: giá chỉ ở căn Mở bán.
 *  - Giá ưu tiên BẢNG GIÁ ĐANG ÁP DỤNG của căn (BgTongGomVAT / BgDonGiaGomVAT — fn_nv_app_so_do, cùng lõi chi tiết căn),
 *    căn không có trong bảng giá ⇒ giá lưu trên căn (GiaBan / DGGomVAT). Web: services/products/floor-plan-prices.
 * File thuần, không import — test nạp trực tiếp (tests/bang-hang.test.cjs).
 */

export type CellValueMode = 'price' | 'unitPrice' | 'code';

export const CELL_VALUE_OPTIONS: { value: CellValueMode; label: string }[] = [
  { value: 'price', label: 'Giá (triệu)' },
  { value: 'unitPrice', label: 'Đơn giá/m²' },
  { value: 'code', label: 'Mã căn' },
];

export const isCellValueMode = (v: unknown): v is CellValueMode => v === 'price' || v === 'unitPrice' || v === 'code';

/** Thuộc tính trục của 1 căn */
export type AxisMeta = { soPN: string; dt: string; huongBC: string; view: string };

export const EMPTY_META: AxisMeta = { soPN: '', dt: '', huongBC: '', view: '' };
const META_KEYS: (keyof AxisMeta)[] = ['soPN', 'dt', 'huongBC', 'view'];

const txt = (v: unknown) => String(v ?? '').trim();

/** DT thông thủy kiểu Việt Nam, tối đa 1 chữ số thập phân: 78.6 → "78,6"; 45 → "45" */
export function fmtArea(v: unknown): string {
  const n = Number(v);
  if (v == null || v === '' || !Number.isFinite(n) || n <= 0) return '';
  const r = Math.round(n * 10) / 10;
  return String(r).replace('.', ',');
}

/** Ô căn của buildGrid (lib/nvSanPham.ts) → thuộc tính trục; số PN = tên danh mục Số PN (TenLoaiPN) */
export function axisMetaOf(cell: any): AxisMeta {
  if (!cell) return EMPTY_META;
  return {
    soPN: txt(cell.TenLoaiPN),
    dt: fmtArea(cell.DTThongThuy),
    huongBC: txt(cell.TenHuongBC),
    view: txt(cell.TenView),
  };
}

/** Tiêu đề trục DUY NHẤT: từng thuộc tính lấy giá trị (khác trống) nhiều nhất qua các tầng; bằng nhau ⇒ gặp trước (như web headerMetas) */
export function headerMetas<F>(floors: F[], roomCount: number, metaAt: (floor: F, roomIndex: number) => AxisMeta): AxisMeta[] {
  return Array.from({ length: roomCount }, (_, i) => {
    const counts = META_KEYS.map(() => new Map<string, number>());
    floors.forEach((f) => {
      const m = metaAt(f, i);
      META_KEYS.forEach((k, ki) => {
        if (m[k]) counts[ki].set(m[k], (counts[ki].get(m[k]) ?? 0) + 1);
      });
    });
    const out = { ...EMPTY_META };
    META_KEYS.forEach((k, ki) => {
      let best = '';
      let n = 0;
      counts[ki].forEach((c, v) => {
        if (c > n) {
          best = v;
          n = c;
        }
      });
      out[k] = best;
    });
    return out;
  });
}

/** Ô gộp liền nhau cùng giá trị (dòng VIEW) */
export function mergeRuns(values: string[]): { value: string; span: number }[] {
  const out: { value: string; span: number }[] = [];
  values.forEach((v) => {
    const last = out[out.length - 1];
    if (last && last.value === v) last.span += 1;
    else out.push({ value: v, span: 1 });
  });
  return out;
}

/** số PN → số thứ tự màu (theo thứ tự xuất hiện; bảng màu ở theme `colors.floorPlan.axisPalette`, quay vòng) */
export function valueIndex(names: string[]): Map<string, number> {
  const m = new Map<string, number>();
  names.forEach((n) => {
    const k = txt(n);
    if (k && !m.has(k)) m.set(k, m.size);
  });
  return m;
}

/** "Tầng 12A" → 12.1, "B2" → 2.2 … (như web floorOrder.floorValue) */
export function floorValue(t: unknown): number {
  const label = String(t ?? '').replace(/^\s*t(ầ|a)ng\s*/i, '');
  const num = parseInt(label.replace(/\D/g, ''), 10) || 0;
  const suffix = label.replace(/[0-9]/g, '').trim().toUpperCase();
  return num + (suffix === 'A' ? 0.1 : suffix === 'B' ? 0.2 : 0);
}

/** Tầng số nhỏ nhất ở trên cùng (giữ thứ tự cũ khi bằng nhau) */
export function sortFloors<T extends { tenTang?: unknown }>(floors: T[]): T[] {
  return floors
    .map((f, i) => ({ f, i, v: floorValue(f?.tenTang) }))
    .sort((a, b) => a.v - b.v || a.i - b.i)
    .map((x) => x.f);
}

/** Nhãn tầng ở cột trái: bỏ chữ "Tầng" */
export function floorLabel(t: unknown): string {
  return String(t ?? '').replace(/^\s*t(ầ|a)ng\s*/i, '').trim() || String(t ?? '');
}

/** Nhãn trục ở tiêu đề: bỏ "Vị trí" / "VT" đứng trước, đệm 2 số ("Vị trí02" → "02", "5" → "05") */
export function axisLabel(t: unknown): string {
  const raw = String(t ?? '').trim();
  const s = raw.replace(/^(v[iị]\s*tr[ií]|vt)\s*/i, '') || raw;
  return s.length === 1 ? `0${s}` : s;
}

const pos = (v: unknown): number | null => {
  const n = Number(v);
  return v == null || v === '' || !Number.isFinite(n) || n <= 0 ? null : n;
};

/** Tổng giá gồm VAT của ô: bảng giá đang áp dụng, không có thì giá trên căn */
export function totalPriceOf(cell: any): number | null {
  return pos(cell?.BgTongGomVAT) ?? pos(cell?.GiaBan);
}

/** Đơn giá gồm VAT / m²: bảng giá đang áp dụng (cùng nguồn tổng), không có thì cột đơn giá của căn, thiếu nữa thì tổng ÷ DT thông thủy */
export function unitPriceOf(cell: any): number | null {
  if (pos(cell?.BgTongGomVAT) != null) {
    const bg = pos(cell?.BgDonGiaGomVAT);
    if (bg != null) return bg;
  } else {
    const direct = pos(cell?.DGGomVAT) ?? pos(cell?.DonGiaDaVAT);
    if (direct != null) return direct;
  }
  const total = totalPriceOf(cell);
  const area = Number(cell?.DTThongThuy);
  return total != null && Number.isFinite(area) && area > 0 ? total / area : null;
}

/** Nhóm số kiểu Việt Nam (dấu chấm hàng nghìn) — không dùng toLocaleString (Hermes / Android thiếu ICU cho vi-VN) */
const groupVi = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Chữ trong ô theo chế độ người xem chọn — mọi căn (06-12). */
export function cellValueText(cell: any, mode: CellValueMode): string {
  if (mode === 'code') return txt(cell?.KyHieu);
  if (mode === 'price') {
    const n = totalPriceOf(cell);
    return n != null ? groupVi(n / 1_000_000) : '';
  }
  const dg = unitPriceOf(cell);
  if (!dg) return '';
  const r = Math.round(dg / 100_000 + 1e-6) / 10; // triệu, 1 chữ số thập phân (bù sai số số thực: 70.350.000 → 70,4)
  const [i, d] = String(r).split('.');
  return d ? `${groupVi(Number(i))},${d}` : groupVi(Number(i));
}
