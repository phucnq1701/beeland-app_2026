import React, { memo, useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";

import { Card, Text } from "@/components/ui";
import { statusTextColorOf } from "@/components/utils/statusColor";
import {
  axisLabel,
  axisMetaOf,
  buildHeaderGroups,
  cellValueText,
  floorLabel,
  loaiCanIndex,
  mergeRuns,
  sortFloors,
  type AxisMeta,
  type CellValueMode,
} from "@/lib/bangHang";
import { webUnitStatus } from "@/lib/productStatus";
import { colors, space } from "@/theme";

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
  { key: "loaiCan", label: "L.CĂN" },
];

/**
 * Lưới căn của một khu dạng BẢNG HÀNG (2026-12-05, mẫu map.c-a.vn — cùng luật web, lib/bangHang.ts):
 *  - Cột tầng đứng yên bên trái (tầng nhỏ ở trên), phần trục cuộn NGANG; cuộn DỌC do cả trang đảm nhận.
 *  - Mỗi khối tầng cùng cấu hình trục có 1 dòng tiêu đề "Trục" (số trục + loại căn, màu theo loại căn);
 *    bấm "Trục" mở DT.TT / H.BC / L.CĂN / VIEW (mọi khối cùng lúc).
 *  - Ô: màu trạng thái từ dữ liệu (ColorTT / MauNen); chữ theo `valueMode` (giá / đơn giá chỉ căn Mở bán).
 *  - Ô vừa đổi trạng thái (realtime) được viền nổi bật.
 */
const BlockGrid = ({
  block,
  localChange,
  handlePressProduct,
  getHexColor,
  valueMode,
  expanded,
  onToggleExpanded,
}: {
  block: any;
  localChange: any;
  handlePressProduct: (id: string) => void;
  getHexColor: (n: any) => string;
  valueMode: CellValueMode;
  expanded: boolean;
  onToggleExpanded: () => void;
}) => {
  const rawBlock = block?.rawBlock;

  const { locations, unplaced, groups, colorIdx } = useMemo(() => {
    const fl = sortFloors((rawBlock?.floor || []).map((f: any) => ({ ...f, detailFloor: f.detailFloor || [] })));
    const loc: any[] = rawBlock?.location || [];
    const cellAt = (floor: any, i: number) => {
      const vt = loc[i]?.maVT;
      return vt == null ? undefined : floor.detailFloor.find((d: any) => d.MaVT != null && String(d.MaVT) === String(vt));
    };
    const gr = buildHeaderGroups(fl, loc.length, (floor: any, i: number) => axisMetaOf(cellAt(floor, i)));
    return {
      locations: loc,
      unplaced: (rawBlock?.unplaced || []) as any[],
      groups: gr,
      colorIdx: loaiCanIndex(gr.flatMap((g) => g.metas.map((m) => m.loaiCan))),
    };
  }, [rawBlock]);

  if (!rawBlock) return null;

  const unitColor = (unit: any): string =>
    unit.ColorTT ||
    (typeof unit.MauNen === "string" && unit.MauNen.startsWith("#") ? unit.MauNen : getHexColor(unit.MauNen)) ||
    colors.surfaceMuted;

  const axisBg = (m: AxisMeta) => {
    const i = m.loaiCan ? colorIdx.get(m.loaiCan) : undefined;
    return i == null ? fp.axisNone : fp.axisPalette[i % fp.axisPalette.length];
  };

  const cellOf = (floor: any, loc: any) =>
    floor.detailFloor.find((d: any) => d.MaVT != null && String(d.MaVT) === String(loc.maVT));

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
          <Text
            variant="label"
            numeric
            color={statusTextColorOf(bg)}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            allowFontScaling={false}
            style={styles.cellText}
          >
            {label}
          </Text>
        ) : null}
      </Pressable>
    );
  };

  const Chevron = expanded ? ChevronUp : ChevronDown;

  return (
    <Card padding={space.xs}>
      <Text variant="subhead" style={styles.title}>
        {block.name}
      </Text>

      <View style={styles.row}>
        {/* Cột trái cố định: "Trục" + nhãn chi tiết + nhãn tầng của từng khối */}
        <View style={styles.floorCol}>
          {groups.map((g, gi) => (
            <View key={`l-${gi}`}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={expanded ? "Thu gọn thông tin trục" : "Xem diện tích, hướng, loại căn, view của trục"}
                onPress={onToggleExpanded}
                style={[styles.leftCell, styles.axisHead, { height: AXIS_H }]}
              >
                <Text variant="label" color={fp.axisText} allowFontScaling={false}>
                  Trục
                </Text>
                <Chevron size={12} color={fp.axisText} />
              </Pressable>
              {expanded
                ? [...DETAIL_ROWS.map((r) => r.label), "VIEW"].map((label) => (
                    <View key={label} style={[styles.leftCell, styles.axisHead, { height: DETAIL_H }]}>
                      <Text variant="label" weight="medium" color={fp.axisText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} allowFontScaling={false}>
                        {label}
                      </Text>
                    </View>
                  ))
                : null}
              {g.floors.map((floor: any) => (
                <View key={floor.maTang} style={[styles.leftCell, styles.floorCell]}>
                  <Text variant="label" color={fp.floorText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} allowFontScaling={false}>
                    {floorLabel(floor.tenTang)}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>

        {/* Phần trục (cuộn ngang) */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.flex}>
          <View>
            {groups.map((g, gi) => (
              <View key={`r-${gi}`}>
                {/* Dòng Trục: số trục + loại căn */}
                <View style={styles.row}>
                  {locations.map((loc: any, i: number) => {
                    const m = g.metas[i];
                    return (
                      <View key={loc.maVT} style={[styles.cell, styles.axisCell, { height: AXIS_H, backgroundColor: axisBg(m) }]}>
                        <Text variant="label" color={fp.axisText} numberOfLines={1} allowFontScaling={false}>
                          {axisLabel(loc.tenVT || loc.maVT)}
                        </Text>
                        {m.loaiCan ? (
                          <Text variant="label" weight="regular" color={fp.axisText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} allowFontScaling={false} style={styles.axisSub}>
                            {m.loaiCan}
                          </Text>
                        ) : null}
                      </View>
                    );
                  })}
                </View>

                {/* Chi tiết trục */}
                {expanded
                  ? DETAIL_ROWS.map((r) => (
                      <View key={r.key} style={styles.row}>
                        {locations.map((loc: any, i: number) => (
                          <View key={loc.maVT} style={[styles.cell, styles.detailCell]}>
                            <Text variant="label" weight="regular" color={fp.axisText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} allowFontScaling={false}>
                              {g.metas[i][r.key] || "—"}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ))
                  : null}
                {expanded ? (
                  <View style={styles.row}>
                    {mergeRuns(g.metas.map((m) => m.view)).map((run, i) => (
                      <View key={`v-${i}`} style={[styles.cell, styles.detailCell, { width: CELL_W * run.span }]}>
                        <Text variant="label" weight="regular" color={fp.axisText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} allowFontScaling={false}>
                          {run.value || "—"}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {/* Các tầng của khối */}
                {g.floors.map((floor: any) => (
                  <View key={floor.maTang} style={styles.row}>
                    {locations.map((loc: any) => {
                      const unit = cellOf(floor, loc);
                      if (!unit) return <View key={`${floor.maTang}-${loc.maVT}`} style={[styles.cell, styles.empty]} />;
                      const changed =
                        String(localChange?.MaTang) === String(floor.maTang) && String(localChange?.MaVT) === String(loc.maVT);
                      return renderUnit(unit, `${floor.maTang}-${loc.maVT}`, changed);
                    })}
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      {/* Căn chưa có tầng / vị trí trong danh mục: không đặt được vào bảng nhưng vẫn bấm xem được (luôn hiện mã căn) */}
      {unplaced.length ? (
        <View style={styles.unplaced}>
          <Text variant="label" color="textTertiary">
            Chưa xếp tầng / vị trí
          </Text>
          <View style={styles.wrap}>
            {unplaced.map((unit: any) => (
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
    </Card>
  );
};

export default memo(BlockGrid);

const styles = StyleSheet.create({
  // Bảng sát mép (user 05-12: "viền hai bên dư nhiều quá") — thẻ chỉ lề 4, tên tòa tự lùi vào cho dễ đọc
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
