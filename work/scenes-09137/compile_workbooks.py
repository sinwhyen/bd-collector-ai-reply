"""Compile approved parts of the v3 workbooks into the shared browser/service library."""
from pathlib import Path
import json
import re
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "scenario-library"))
from read_scenarios import read_xlsx

INPUT = HERE.parents[1] / "outputs/20261123-回复场景库修订"
# Only use the approved changes to existing flows when the status is blank.
CONFIRMED = set("A02 A03 B02 B04 C00 C01 C02 C04 D02 D03 D04 D05 D06 D09 D10 E03 H01 H02 H03".split())
VARIANTS = {"B01", "B03", "B05", "C03", "D01"}
COUNTRIES = {"菲律宾": "PH", "泰国": "TH", "马来": "MY", "越南": "VN"}


def rows(kind):
    source = INPUT / f"BD回复场景库_{kind}_v3.xlsx"
    header, *values = read_xlsx(source)["场景库"]
    if header[:3] != ["场景编号", "合作类型", "场景名称"] or "店铺" in header:
        raise ValueError(f"{source.name} 的场景表结构与 v3 不符")
    for value in values:
        row = dict(zip(header, value))
        if row.get("场景编号") and row.get("场景名称"):
            yield row


def meta(row):
    key = row["场景编号"].split("+")[-1]
    result = {"name": row["场景名称"].strip(), "type": row["合作类型"].strip(),
              "handoff": row.get("是否转人工", "").strip()}
    # These are the reviewed, current v3 instructions. Some other rows still have
    # historic notes in this column (e.g. B03's unspecified extra subsidy).
    reviewed = {"M01", "A02", "C04", "D01", "D02", "D03", "D04", "D05", "D06",
                "D10", "E01", "E03", "F01", "G01", "H01", "H02", "H03", "B01", "B05", "C03"}
    if key in reviewed:
        result["workbookFocus"] = row["回复重点"].strip()
    # The old identifying labels can imply that a review is still owed.
    names = {"M01": "收货后跟进首轮视频", "D05": "收到达人反馈，核对视频", "E03": "核对已拍视频与商品链接"}
    result["name"] = names.get(key, result["name"])
    return result


def build():
    general, variants, markets = {}, {}, {}
    for row in rows("通用"):
        key, status = row["场景编号"], row.get("状态", "").strip()
        if status == "启用" or (not status and key in CONFIRMED):
            if key in general:
                raise ValueError(f"重复通用场景 {key}")
            general[key] = meta(row)
    for row in rows("店铺差异"):
        shop, key = row["场景编号"].split("+")
        if row.get("状态", "").strip() not in ("", "启用") or key not in VARIANTS:
            continue
        if key in variants.setdefault(shop, {}):
            raise ValueError(f"重复店铺场景 {shop}+{key}")
        variants[shop][key] = meta(row)
        reference = row["参考话术1"]
        fields = markets.setdefault(shop, {})
        if key == "B03":
            m = re.search(r"合计约([0-9,，]+)(比索|泰铢|马币|越南盾)", reference)
            if not m:
                raise ValueError(f"{shop} B03 缺少券后合计")
            fields.update(amount=int(m[1].replace(",", "").replace("，", "")), unit=m[2])
        if key == "B01":
            fields["approxDiscount"] = "五折左右" in reference
            if not fields["approxDiscount"] and "五折（50%优惠）" not in reference:
                raise ValueError(f"{shop} B01 折扣需要复核")
        if key == "D01":
            m = re.search(r"我们支持(.+?)[。！]", reference)
            if not m:
                raise ValueError(f"{shop} D01 收款方式缺失")
            fields["payout"] = m[1].strip()
    expected = {country + cat for country in COUNTRIES for cat in ("箱包", "泳衣", "眼镜")}
    if set(variants) != expected or any(set(scenes) != VARIANTS for scenes in variants.values()):
        raise ValueError("店铺差异场景未配齐")
    data = {"general": general, "variants": variants, "markets": markets}
    runtime = (HERE / "scene-runtime.js").read_text()
    (HERE / "shared/scene-rules-v3.js").write_text(
        runtime.replace("/* WORKBOOK_DATA */ null", json.dumps(data, ensure_ascii=False, separators=(",", ":"))))


if __name__ == "__main__":
    build()
