import React, { memo } from "react";
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";

import { Text } from "@/components/ui";
import { statusTextColorOf } from "@/components/utils/statusColor";
import {
  axisLabel,
  axisMetaOf,
  cellValueText,
  floorLabel,
  headerMetas,
  mergeRuns,
  sortFloors,
  valueIndex,
  type AxisMeta,
  type CellValueMode,
} from "@/lib/bangHang";
import { webUnitStatus } from "@/lib/productStatus";
import { colors, radius, space } from "@/theme";

/** Kích thước bảng hàng (ô liền nhau, kẻ mảnh trắng) */
const CELL_W = 56;
const ROW_H = 30;
const AXIS_H = 38;
const DETAIL_H = 24;
const FLOOR_W = 48;
const LINE = StyleSheet.hairlineWidth;
const fp = colors.floorPlan;

const DETAIL_ROWS: { key: keyof AxisMeta; label: string }[] = [
  { key: "dt", label: "DT.TT" },
  { key: "huongBC", label: "H.BC" },
  { key: "soPN", label: "SỐ PN" },
];

/**
 * BẢNG HÀNG (2026-12-05, mẫu map.c-a.vn — cùng luật web, lib/bangHang.ts). Đợt 3 (sếp 05-12 tối):
 *  - MỘT tiêu đề trục trên cùng mỗi tòa (số trục + SỐ PN, màu theo số PN), DÍNH trên khi cuộn dọc:
 *    màn Sản phẩm đặt <BlockGridHeader> và <BlockGridBody> là con trực tiếp của ScrollView trang (stickyHeaderIndices),
 *    hai phần cuộn NGANG cùng nhau qua HScrollSync.
 *  - Cột tầng đứng yên bên trái (tầng nhỏ ở trên); bấm "Trục" mở DT.TT / H.BC / SỐ PN / VIEW.
 *  - Ô: màu trạng thái từ dữ liệu (ColorTT / MauNen); chữ theo `valueMode` (giá / đơn giá chỉ căn Mở bán).
 */

/** Dữ liệu vẽ 1 tòa — tính 1 lần mỗi khi lưới đổi (pure) */
export type PreparedBlock = {
  key: string;
  name: string;
  locations: any[];
  floors: any[];
  metas: AxisMeta[];
  colorIdx: Map<string, number>;
  unplaced: any[];
  rawBlock: any;
};

const cellIn = (floor: any, maVT: any) =>
  maVT == null ? undefined : (floor.detailFloor || []).find((d: any) => d.MaVT != null && String(d.MaVT) === String(maVT));

export function prepareBlock(block: any): PreparedBlock | null {
  const rawBlock = block?.rawBlock;
  if (!rawBlock) return null;
  const floors = sortFloors((rawBlock.floor || []).map((f: any) => ({ ...f, detailFloor: f.detailFloor || [] })));
  const locations: any[] = rawBlock.location || [];
  const metas = headerMetas(floors, locations.length, (floor: any, i: number) => axisMetaOf(cellIn(floor, locations[i]?.maVT)));
  return {
    key: String(rawBlock.maKhu),
    name: block.name,
    locations,
    floors,
    metas,
    colorIdx: valueIndex(metas.map((m) => m.soPN)),
    unplaced: rawBlock.unplaced || [],
    rawBlock,
  };
}

/** Đồng bộ cuộn ngang giữa phần tiêu đề (dính) và phần thân của 1 tòa: bên nào đang kéo thì bên kia chạy theo */
export class HScrollSync {
  private header: ScrollView | null = null;
  private body: ScrollView | null = null;
  private active: "h" | "b" | null = null;
  private x = 0;

  setRef = (side: "h" | "b") => (r: ScrollView | null) => {
    if (side === "h") this.header = r;
    else this.body = r;
  };

  /** Phần vừa vẽ lại (vd. mở / đóng chi tiết trục) ⇒ về đúng vị trí ngang hiện tại */
  restore = (side: "h" | "b") => () => {
    (side === "h" ? this.header : this.body)?.scrollTo({ x: this.x, animated: false });
  };

  begin = (side: "h" | "b") => () => {
    this.active = side;
  };

  end = () => {
    this.active = null;
  };

  onScroll = (side: "h" | "b") => (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (this.active !== side) return;
    this.x = e.nativeEvent.contentOffset.x;
    (side === "h" ? this.body : this.header)?.scrollTo({ x: this.x, animated: false });
  };

  props(side: "h" | "b") {
    return {
      ref: this.setRef(side),
      horizontal: true as const,
      showsHorizontalScrollIndicator: false,
      scrollEventThrottle: 16,
      onScroll: this.onScroll(side),
      onScrollBeginDrag: this.begin(side),
      onMomentumScrollBegin: this.begin(side),
      onMomentumScrollEnd: this.end,
      onContentSizeChange: this.restore(side),
    };
  }
}

/** Phần TIÊU ĐỀ của 1 tòa (tên tòa + dòng Trục + chi tiết khi mở) — đặt làm sticky header của ScrollView trang */
function BlockGridHeaderBase({
  prep,
  expanded,
  onToggleExpanded,
  sync,
}: {
  prep: PreparedBlock;
  expanded: boolean;
  onToggleExpanded: () => void;
  sync: HScrollSync;
}) {
  const Chevron = expanded ? ChevronUp : ChevronDown;
  const axisBg = (m: AxisMeta) => {
    const i = m.soPN ? prep.colorIdx.get(m.soPN) : undefined;
    return i == null ? fp.axisNone : fp.axisPalette[i % fp.axisPalette.length];
  };
  const labels = expanded ? [...DETAIL_ROWS.map((r) => r.label), "VIEW"] : [];
  return (
    <View style={styles.headCard}>
      <Text variant="subhead" style={styles.title}>
        {prep.name}
      </Text>
      <View style={styles.row}>
        <View style={styles.floorCol}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? "Thu gọn thông tin trục" : "Xem diện tích, hướng, số phòng ngủ, view của trục"}
            onPress={onToggleExpanded}
            style={[styles.leftCell, styles.axisHead, { height: AXIS_H }]}
          >
            <Text variant="label" color={fp.axisText} allowFontScaling={false}>
              Trục
            </Text>
            <Chevron size={12} color={fp.axisText} />
          </Pressable>
          {labels.map((label) => (
            <View key={label} style={[styles.leftCell, styles.axisHead, { height: DETAIL_H }]}>
              <Text variant="label" weight="medium" color={fp.axisText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} allowFontScaling={false}>
                {label}
              </Text>
            </View>
          ))}
        </View>
        <ScrollView {...sync.props("h")} style={styles.flex}>
          <View>
            <View style={styles.row}>
              {prep.locations.map((loc: any, i: number) => {
                const m = prep.metas[i];
                return (
                  <View key={loc.maVT} style={[styles.cell, styles.axisCell, { height: AXIS_H, backgroundColor: axisBg(m) }]}>
                    <Text variant="label" color={fp.axisText} numberOfLines={1} allowFontScaling={false}>
                      {axisLabel(loc.tenVT || loc.maVT)}
                    </Text>
                    {m.soPN ? (
                      <Text variant="label" weight="regular" color={fp.axisText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} allowFontScaling={false} style={styles.axisSub}>
                        {m.soPN}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
            {expanded
              ? DETAIL_ROWS.map((r) => (
                  <View key={r.key} style={styles.row}>
                    {prep.locations.map((loc: any, i: number) => (
                      <View key={loc.maVT} style={[styles.cell, styles.detailCell]}>
                        <Text variant="label" weight="regular" color={fp.axisText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} allowFontScaling={false}>
                          {prep.metas[i][r.key] || "—"}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))
              : null}
            {expanded ? (
              <View style={styles.row}>
                {mergeRuns(prep.metas.map((m) => m.view)).map((run, i) => (
                  <View key={`v-${i}`} style={[styles.cell, styles.detailCell, { width: CELL_W * run.span }]}>
                    <Text variant="label" weight="regular" color={fp.axisText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} allowFontScaling={false}>
                      {run.value || "—"}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

/** Phần THÂN của 1 tòa (các tầng + căn chưa xếp) */
function BlockGridBodyBase({
  prep,
  localChange,
  handlePressProduct,
  getHexColor,
  valueMode,
  sync,
}: {
  prep: PreparedBlock;
  localChange: any;
  handlePressProduct: (id: string) => void;
  getHexColor: (n: any) => string;
  valueMode: CellValueMode;
  sync: HScrollSync;
}) {
  const unitColor = (unit: any): string =>
    unit.ColorTT ||
    (typeof unit.MauNen === "string" && unit.MauNen.startsWith("#") ? unit.MauNen : getHexColor(unit.MauNen)) ||
    colors.surfaceMuted;

  const renderUnit = (unit: any, key: string, changed = false) => {
    const bg = unitColor(unit);
    const open = webUnitStatus({ TenTT: unit.TenTT, MaTT: unit.MaTT }) === "available";
    const label = cellValueText(unit, valueMode, open);
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={`Căn ${unit.KyHieu || ""}${unit.TenTT ? `, ${unit.TenTT}` : ""}`}
        onPress={() => handlePressProduct(unit.MaSP)}
        style={({ pressed }) => [styles.cell, { backgroundColor: bg, opacity: pressed ? 0.75 : 1 }, changed ? styles.changed : null]}
      >
        {label ? (
          <Text variant="label" numeric color={statusTextColorOf(bg)} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} allowFontScaling={false} style={styles.cellText}>
            {label}
          </Text>
        ) : null}
      </Pressable>
    );
  };

  return (
    <View style={styles.bodyCard}>
      <View style={styles.row}>
        <View style={styles.floorCol}>
          {prep.floors.map((floor: any) => (
            <View key={floor.maTang} style={[styles.leftCell, styles.floorCell]}>
              <Text variant="label" color={fp.floorText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} allowFontScaling={false}>
                {floorLabel(floor.tenTang)}
              </Text>
            </View>
          ))}
        </View>
        <ScrollView {...sync.props("b")} style={styles.flex}>
          <View>
            {prep.floors.map((floor: any) => (
              <View key={floor.maTang} style={styles.row}>
                {prep.locations.map((loc: any) => {
                  const unit = cellIn(floor, loc.maVT);
                  if (!unit) return <View key={`${floor.maTang}-${loc.maVT}`} style={[styles.cell, styles.empty]} />;
                  const changed = String(localChange?.MaTang) === String(floor.maTang) && String(localChange?.MaVT) === String(loc.maVT);
                  return renderUnit(unit, `${floor.maTang}-${loc.maVT}`, changed);
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      {/* Căn chưa có tầng / vị trí trong danh mục: không đặt được vào bảng nhưng vẫn bấm xem được (luôn hiện mã căn) */}
      {prep.unplaced.length ? (
        <View style={styles.unplaced}>
          <Text variant="label" color="textTertiary">
            Chưa xếp tầng / vị trí
          </Text>
          <View style={styles.wrap}>
            {prep.unplaced.map((unit: any) => (
              <Pressable
                key={String(unit.ID ?? unit.MaSP)}
                accessibilityRole="button"
                accessibilityLabel={`Căn ${unit.KyHieu || ""}`}
                onPress={() => handlePressProduct(unit.MaSP)}
                style={[styles.chip, { backgroundColor: unitColor(unit) }]}
              >
                <Text variant="label" color={statusTextColorOf(unitColor(unit))} numberOfLines={1} allowFontScaling={false}>
                  {unit.KyHieu || "—"}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

export const BlockGridHeader = memo(BlockGridHeaderBase);
export const BlockGridBody = memo(BlockGridBodyBase);

const styles = StyleSheet.create({
  // Một tòa = thẻ chia đôi: nửa trên (tiêu đề, dính) + nửa dưới (thân); sát mép (lề 4) để xem được nhiều trục
  headCard: {
    marginHorizontal: space.sm,
    marginTop: space.md,
    paddingTop: space.xs,
    paddingHorizontal: space.xs,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.border,
  },
  bodyCard: {
    marginHorizontal: space.sm,
    paddingHorizontal: space.xs,
    paddingBottom: space.xs,
    backgroundColor: colors.surface,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: colors.border,
  },
  title: { marginBottom: space.sm, marginTop: space.xs, paddingHorizontal: space.sm },
  flex: { flex: 1 },
  row: { flexDirection: "row" },
  floorCol: { width: FLOOR_W },
  leftCell: {
    width: FLOOR_W,
    alignItems: "center",
    justifyContent: "center",
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: fp.line,
    paddingHorizontal: 2,
  },
  axisHead: { backgroundColor: fp.detailHead, flexDirection: "row", gap: 2 },
  floorCell: { height: ROW_H, backgroundColor: fp.floorBg },
  cell: {
    width: CELL_W,
    height: ROW_H,
    alignItems: "center",
    justifyContent: "center",
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: fp.line,
    paddingHorizontal: 2,
  },
  cellText: { maxWidth: CELL_W - 4, textAlign: "center" },
  axisCell: { paddingVertical: 2 },
  axisSub: { maxWidth: CELL_W - 4 },
  detailCell: { height: DETAIL_H, backgroundColor: fp.detail },
  empty: { backgroundColor: colors.surfaceMuted },
  changed: { borderWidth: 3, borderColor: colors.brand },
  unplaced: {
    gap: space.xs,
    marginTop: space.sm,
    paddingTop: space.sm,
    paddingHorizontal: space.xs,
    paddingBottom: space.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  chip: { minWidth: CELL_W, height: ROW_H, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
});
