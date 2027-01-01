#!/usr/bin/env python3
"""
駿英企業社 EDM JSON -> PostgreSQL SQL Seed 轉換與匯入腳本

功能：
1. 讀取三份已解析的 EDM JSON（2026_春節、2025_聖誕節、駿英-202609，共 2,730 筆）。
2. 自動清洗價格（市價/特價/未標價）、計價單位、長寬高公分（材積）、電壓/瓦數/燈數 JSONB、
   滿額折扣資格（排除電子/擴音機/垃圾子車與單價>=10000）、庫存狀態與銷售旗標。
3. 處理跨期重複商品編號：名稱相符者自動合併至同一 SKU 並於 catalog_items 留存跨期紀錄；
   同號異物者自動加上期別後綴避免衝突，同時保留原期別印刷編號。
4. 輸出單一交易包裝的 SQL 檔（db/02_seed_edm.sql），可直接匯入 PostgreSQL。

使用方式：
  python3 scripts/import_edm.py
  docker compose exec -T postgres psql -U cy_admin -d cy_ecommerce -v ON_ERROR_STOP=1 < db/02_seed_edm.sql
"""

import json
import os
import re
import uuid
from collections import Counter

NAMESPACE = uuid.UUID("a3f9c4b2-5e1d-4a8e-9b2c-7d1e6f0a8b3c")

EDITIONS = [
    {
        "code": "2027_01",
        "title": "春節 EDM",
        "published_at": "2027-01-01",
        "folder_name": "駿英-202701",
        "json_path": "/Users/jeterchan/Desktop/駿英EDM/駿英-202701/edm_202701_products.json",
        "festival_tag": "春節",
        "default_cat": "春節與節慶裝飾",
        "discount_policy": "訂購滿10000元打96折、滿20000元打92折、滿40000元打88折、滿80000元打84折、滿150000元打8折；未滿1500元運費100元；長+寬+高大於150cm、偏遠、離島及運送困難區域加收轉運費200元以上（電子產品、擴音機系列、垃圾子車及單價10000元不適用累計優惠）",
    },
    {
        "code": "2026_09",
        "title": "辦公展示、獎盃與清潔擴音 EDM",
        "published_at": "2026-09-01",
        "folder_name": "駿英-202609",
        "json_path": "/Users/jeterchan/Desktop/駿英EDM/駿英-202609/edm_202609_products.json",
        "festival_tag": "常態綜合",
        "default_cat": "辦公展示、獎盃與清潔擴音",
        "discount_policy": "訂購滿額累進折扣；電子產品、擴音機系列、垃圾子車及單價10000元不適用累計優惠",
    },
]

INELIGIBLE_RE = re.compile(r"電子|擴音機|垃圾子車|麥克風|音響|喇叭|擴大機")
UNIT_RE = re.compile(r"/\s*(個|對|組|支|串|碼|盒|入|顆|份|套|本|包|箱|條|張|台|款|座|棵)")

A19_LANTERN_KEYS = {
    ("2027_01", "A-19"),
    ("2026_09", "I-01"),
}

# (sku_code, variant_name, sale_price, specs_text, option_values, sort_order)
A19_LANTERN_VARIANTS = [
    ("A-19-06-R", "6吋-紅", 23.0, "6吋（約15.2cm）・紅色", {"size": "6吋", "color": "紅"}, 0),
    ("A-19-08-W", "8吋-白", 22.0, "8吋（約20.3cm）・白色", {"size": "8吋", "color": "白"}, 1),
    ("A-19-08-R", "8吋-紅", 24.0, "8吋（約20.3cm）・紅色", {"size": "8吋", "color": "紅"}, 2),
    ("A-19-08-Y", "8吋-黃", 24.0, "8吋（約20.3cm）・黃色", {"size": "8吋", "color": "黃"}, 3),
    ("A-19-08-PK", "8吋-粉紅", 24.0, "8吋（約20.3cm）・粉紅色", {"size": "8吋", "color": "粉紅"}, 4),
    ("A-19-08-OR", "8吋-橘", 24.0, "8吋（約20.3cm）・橘色", {"size": "8吋", "color": "橘"}, 5),
    ("A-19-08-G", "8吋-綠", 24.0, "8吋（約20.3cm）・綠色", {"size": "8吋", "color": "綠"}, 6),
    ("A-19-08-BL", "8吋-藍", 24.0, "8吋（約20.3cm）・藍色", {"size": "8吋", "color": "藍"}, 7),
    ("A-19-10-W", "10吋-白", 26.0, "10吋（約25.4cm）・白色", {"size": "10吋", "color": "白"}, 8),
    ("A-19-10-R", "10吋-紅", 28.0, "10吋（約25.4cm）・紅色", {"size": "10吋", "color": "紅"}, 9),
    ("A-19-10-Y", "10吋-黃", 28.0, "10吋（約25.4cm）・黃色", {"size": "10吋", "color": "黃"}, 10),
    ("A-19-10-PK", "10吋-粉紅", 28.0, "10吋（約25.4cm）・粉紅色", {"size": "10吋", "color": "粉紅"}, 11),
    ("A-19-12-W", "12吋-白", 30.0, "12吋（約30.5cm）・白色", {"size": "12吋", "color": "白"}, 12),
    ("A-19-12-R", "12吋-紅", 32.0, "12吋（約30.5cm）・紅色", {"size": "12吋", "color": "紅"}, 13),
    ("A-19-12-Y", "12吋-黃", 32.0, "12吋（約30.5cm）・黃色", {"size": "12吋", "color": "黃"}, 14),
    ("A-19-12-PK", "12吋-粉紅", 32.0, "12吋（約30.5cm）・粉紅色", {"size": "12吋", "color": "粉紅"}, 15),
]

# 2027.01 目錄同圖多規格項目拆分規則：確保每個獨立貨號與價格都正確匯入主庫，共用同一張裁切圖。
SPLIT_MULTI_VARIANTS_2027_01 = {
    "AB-0201": [
        ("AB-0201", "紅絨布+金邊燈籠 (60cm)", "特價480元/個", "60cm"),
        ("AB-0202", "紅絨布+金邊燈籠 (80cm)", "特價600元/個", "80cm"),
        ("AB-0203", "紅絨布+金邊燈籠 (100cm)", "特價770元/個", "100cm"),
    ],
    "A-C125A": [
        ("A-C125A", "絲綢燈籠 (60cm)", "特價760元/對", "60cm、2入"),
        ("A-C125B", "絲綢燈籠 (80cm)", "特價1000元/對", "80cm、2入"),
        ("A-C125C", "絲綢燈籠 (100cm)", "特價1300元/對", "100cm、2入"),
    ],
    "A-C127A": [
        ("A-C127A", "絨布金絲素面燈籠 (60cm)", "特價700元/對", "60cm、2入、A-C127A/A-C128A"),
        ("A-C127B", "絨布金絲素面燈籠 (80cm)", "特價900元/對", "80cm、2入、A-C127B/A-C128B"),
        ("A-C127C", "絨布金絲素面燈籠 (100cm)", "特價1200元/對", "100cm、2入、A-C127C/A-C128C"),
    ],
    "A-C129A": [
        ("A-C129A", "絨布金絲彩金燈籠 (60cm)", "特價880元/對", "60cm、2入"),
        ("A-C129B", "絨布金絲彩金燈籠 (80cm)", "特價1100元/對", "80cm、2入"),
        ("A-C129C", "絨布金絲彩金燈籠 (100cm)", "特價1400元/對", "100cm、2入"),
    ],
    "A-50301": [
        ("A-50301", "迷你龍 (3尺)", "特價480元/對", "3尺"),
        ("A-50501", "小龍 (5尺)", "特價700元/對", "5尺"),
        ("A-50701", "中龍 (7尺)", "特價1100元/對", "7尺"),
        ("A-51701", "特大龍 (17尺)", "特價3500元/對", "17尺"),
    ],
    "KM-0846": [
        ("KM-0846", "財神擺飾 (20cm)", "特價360元", "20cm"),
        ("KM-0847", "財神擺飾 (40cm)", "特價940元", "40cm"),
        ("KM-0848", "財神擺飾 (50cm)", "特價1140元", "50cm"),
        ("KM-0849", "財神擺飾 (60cm)", "特價1680元", "60cm"),
        ("KM-0850", "財神擺飾 (75cm)", "特價2690元", "75cm"),
        ("KM-0851", "財神擺飾 (95cm)", "特價4040元", "95cm"),
        ("KM-0852", "財神擺飾 (115cm)", "特價7970元", "115cm"),
        ("KM-0853", "財神擺飾 (145cm)", "特價13370元", "145cm"),
    ],
    "C-01": [
        ("C-01", "16燈植絨燈籠串 (7cm)", "特價500元", "7cm、340cm"),
        ("C-02", "16燈植絨燈籠串 (9cm)", "特價600元", "9cm、340cm"),
    ],
    "C-03": [
        ("C-03", "16燈金福燈籠串 (7cm)", "特價640元", "7cm、340cm"),
        ("C-04", "16燈金福燈籠串 (9cm)", "特價800元", "9cm、340cm"),
    ],
    "D-2250": [
        ("D-2250", "絲綢大立炮 (50x120cm)", "特價4800元/個", "50x120cm"),
        ("D-2249", "絲綢大立炮 (39x89cm)", "特價3600元/個", "39x89cm"),
        ("D-2252", "絲綢大立炮 (31x72cm)", "特價1800元/個", "31x72cm"),
        ("D-2246", "絲綢大立炮 (19x48cm)", "特價500元/個", "19x48cm"),
        ("D-2245", "絲綢大立炮 (12x30cm)", "特價400元/組", "12x30cm、2入"),
    ],
    "D-SCN033A": [
        ("D-SCN033A", "百福坐炮(塑膠+絨布) (79x25cm)", "特價1400元", "79x25cm"),
        ("D-SCN033B", "百福坐炮(塑膠+絨布) (46x20cm)", "特價900元", "46x20cm"),
        ("D-SCN033C", "百福坐炮(塑膠+絨布) (31x12cm)", "特價460元", "31x12cm"),
        ("D-SCN033D", "百福坐炮(塑膠+絨布) (27x10cm)", "特價200元", "27x10cm"),
    ],
    "E-0772": [
        ("E-0772", "笑口常開金童玉女對聯 (42cm)", "特價99元", "42cm"),
        ("E-0773A", "笑口常開金童玉女對聯 (32cm)", "特價59元", "32cm"),
        ("E-0774A", "笑口常開金童玉女對聯 (18cm)", "特價29元", "18cm"),
    ],
    "F-9705": [
        ("F-9705", "絨布彩金剪紙2入-貓 (25cm)", "特價230元", "25cm"),
        ("F-9707", "絨布彩金剪紙2入-貓 (36cm)", "特價320元", "36cm"),
    ],
    "F-9125A": [
        ("F-9125A", "吉祥鐳射橫額 (90x36cm)", "特價80元", "90x36cm"),
        ("F-9222A", "吉祥鐳射橫額 (180x36cm)", "特價155元", "180x36cm"),
    ],
    "F-9008": [
        ("F-9008", "10吋宮燈", "特價145元", "10吋(50x30cm)"),
        ("F-9009", "14吋宮燈", "特價165元", "14吋(60x40cm)"),
    ],
    "H-0002": [
        ("H-0002-10", "大紅素面燈籠 (10吋)", "特價200元/對", "10吋"),
        ("H-0002-12", "大紅素面燈籠 (12吋)", "特價250元/對", "12吋"),
        ("H-0002-14", "大紅素面燈籠 (14吋)", "特價300元/對", "14吋"),
        ("H-0002-16", "大紅素面燈籠 (16吋)", "特價350元/對", "16吋"),
        ("H-0002-18", "大紅素面燈籠 (18吋)", "特價420元/對", "18吋"),
    ],
    "H-0003": [
        ("H-0003-35", "拉桿式絨布燈籠 (35cm)", "特價300元/個", "圓35cm"),
        ("H-0003-48", "拉桿式絨布燈籠 (48cm)", "特價420元/個", "圓48cm"),
        ("H-0003-60", "拉桿式絨布燈籠 (60cm)", "特價560元/個", "圓60cm"),
        ("H-0003-80", "拉桿式絨布燈籠 (80cm)", "特價700元/個", "圓80cm"),
    ],
    "I-1146": [
        ("I-1146", "立體燙金有餘超大炮仗 ①", "特價799元", "230x40x6cm"),
        ("I-1145", "立體燙金有餘超大炮仗 ②", "特價599元", "165x26x5.5cm"),
        ("I-1125", "立體燙金有餘超大炮仗 ③", "特價399元", "145x9.2x4.8cm"),
        ("I-1421", "繡花彩絲吊炮 ④", "特價499元", ""),
        ("I-1449", "繡花彩絲吊炮 ⑤", "特價149元/個", "26cm"),
        ("I-1448", "繡花彩絲吊炮 ⑥", "特價299元/個", "34cm"),
    ],
    "I-1131": [
        ("I-1131", "百福橢圓燈籠 (10吋)", "特價199元", "10吋"),
        ("I-1133", "百福橢圓燈籠 (18吋)", "特價399元", "18吋"),
    ],
    "J-1231": [
        ("J-1231", "41公分簍空燙金富貴魚春聯", "特價49元", "41cm"),
        ("J-1232", "53公分簍空燙金富貴魚春聯", "特價79元", "53cm"),
    ],
    "J-1225": [
        ("J-1225", "立體財神到春聯 (48cm)", "特價69元", "48cm"),
        ("J-1226", "立體財神到春聯 (38cm)", "特價49元", "38cm"),
    ],
    "J-3382": [
        ("J-3382", "保麗龍金蔥元寶 (39cm)", "特價740元", "39cm"),
        ("J-3383", "保麗龍金蔥元寶 (26cm)", "特價240元", "26cm"),
        ("J-6218-4", "保麗龍金蔥元寶 (4cm/50入)", "特價170元", "4cm、50入"),
        ("J-6218-6", "保麗龍金蔥元寶 (6cm/20入)", "特價120元", "6cm、20入"),
        ("J-6218-9", "保麗龍金蔥元寶 (9cm/10入)", "特價100元", "9cm、10入"),
        ("J-6218-12", "保麗龍金蔥元寶 (12cm/10入)", "特價200元", "12cm、10入"),
    ],
    "K-SLE-91": [
        ("K-SLE-91", "LED春暖花開", "特價18900元", "H:100cm L:400cm"),
        ("K-SCM-91", "LED春暖花開 (柔性燈)", "特價20700元", "H:100cm L:400cm"),
    ],
    "K-SLE-95": [
        ("K-SLE-95", "LED恭賀新喜字", "特價15660元", "H:100cm L:400cm"),
        ("K-SCM-95", "LED恭賀新喜字 (柔性燈)", "特價18000元", "H:100cm L:400cm"),
    ],
    "M-34289-A": [
        ("M-34289-A", "新年快樂中國結 (38cm)", "特價300元", "38cm"),
        ("M-34289-B", "迎春接福中國結 (38cm)", "特價300元", "38cm"),
        ("M-34296-A", "新年快樂中國結 (32cm)", "特價240元", "32cm"),
        ("M-34296-B", "迎春接福中國結 (32cm)", "特價240元", "32cm"),
    ],
    "M-34241": [
        ("M-34241", "財源廣進財神爺(保麗龍+布) (20x28cm)", "特價310元", "20x28cm"),
        ("M-34258", "財源廣進財神爺(保麗龍+布) (30x40cm)", "特價800元", "30x40cm"),
        ("M-34265", "財源廣進財神爺(保麗龍+布) (40x55cm)", "特價1640元", "40x55cm"),
        ("M-34272", "財源廣進財神爺(保麗龍+布) (50x70cm)", "特價3000元", "50x70cm"),
    ],
    "P-SCX-131WW": [
        ("P-SCX-131WW", "LED皮線燈 (100燈)", "特價400元", "長10米、100燈、DC 24V附變壓器、AC 110~220V"),
        ("P-SCX-132WW", "LED皮線燈 (50燈)", "特價300元", "長5米、50燈、DC 24V附變壓器、AC 110~220V"),
    ],
    "P-SCX-133WW": [
        ("P-SCX-133WW", "LED鞭炮燈-暖光 (100燈)", "特價380元", "長3米、100燈、DC 24V附變壓器、AC 110~220V"),
        ("P-SCX-134WW", "LED鞭炮燈-暖光 (166燈)", "特價440元", "長3米、166燈、DC 24V附變壓器、AC 110~220V"),
    ],
    "P-SCX-133WW+M": [
        ("P-SCX-133WW+M", "LED鞭炮燈-暖/彩對跳 (100燈)", "特價380元", "長3米、100燈、DC 24V附變壓器、AC 110~220V"),
        ("P-SCX-134WW+M", "LED鞭炮燈-暖/彩對跳 (166燈)", "特價440元", "長3米、166燈、DC 24V附變壓器、AC 110~220V"),
    ],
    "T-DC-11051A": [
        ("T-DC-11051A", "新年佈置旗(01-09款) (電池燈/LED20燈)", "特價240元/款", "01/02/03/05/06/07/08/09款、LED20燈"),
        ("T-DC-11051B", "新年佈置旗(01-09款) (不含燈)", "特價110元/款", "01/02/03/05/06/07/08/09款"),
    ],
    "V-SCN-016L": [
        ("V-SCN-016L", "金絲銅錢造型燈 (圓80cm)", "特價2800元", "圓80cm、110V或220V"),
        ("V-SCN-016M", "金絲銅錢造型燈 (圓60cm)", "特價2500元", "圓60cm、110V或220V"),
        ("V-SCN-016S", "金絲銅錢造型燈 (圓40cm)", "特價1800元", "圓40cm、110V或220V"),
    ],
    "V-SCN-034A": [
        ("V-SCN-034A", "百福坐炮 (寬25x高80cm)", "特價1400元", "寬25x高80cm"),
        ("V-SCN-034B", "百福坐炮 (寬25x高58cm)", "特價1200元", "寬25x高58cm"),
        ("V-SCN-034C", "百福坐炮 (寬20x高43cm)", "特價900元", "寬20x高43cm"),
        ("V-SCN-034D", "百福坐炮 (寬15x高35cm)", "特價700元", "寬15x高35cm"),
        ("V-SCN-034E", "百福坐炮 (寬13x高29cm)", "特價400元", "寬13x高29cm"),
        ("V-SCN-034F", "百福坐炮 (寬10x高27cm)", "特價200元", "寬10x高27cm"),
    ],
    "V-SCB-10": [
        ("V-SCB-10", "大紅素面燈籠 (10寸/25cm)", "特價200元/對", "圓10寸(25cm)"),
        ("V-SCB-12", "大紅素面燈籠 (12寸/30cm)", "特價250元/對", "圓12寸(30cm)"),
        ("V-SCB-14", "大紅素面燈籠 (14寸/35cm)", "特價300元/對", "圓14寸(35cm)"),
        ("V-SCB-16", "大紅素面燈籠 (16寸/40cm)", "特價350元/對", "圓16寸(40cm)"),
        ("V-SCB-18", "大紅素面燈籠 (18寸/45cm)", "特價400元/對", "圓18寸(45cm)"),
    ],
    "V-SCB-40": [
        ("V-SCB-40", "拉桿式絨布燈籠 (圓35cm)", "特價300元/個", "圓35cm"),
        ("V-SCB-60", "拉桿式絨布燈籠 (圓48cm)", "特價420元/個", "圓48cm"),
        ("V-SCB-80", "拉桿式絨布燈籠 (圓60cm)", "特價560元/個", "圓60cm"),
        ("V-SCB-100", "拉桿式絨布燈籠 (圓80cm)", "特價700元/個", "圓80cm"),
    ],
    "V-35118": [
        ("V-35118", "年節掛飾-不織布招財進寶 (10cm/2入)", "特價120元", "10cm、2入(金+紅)"),
        ("V-35125", "年節掛飾-不織布招財進寶 (15cm/2入)", "特價160元", "15cm、2入(金+紅)"),
        ("V-3532", "年節掛飾-不織布招財進寶 (20cm/1入)", "特價130元", "20cm、1入(金/紅)"),
        ("V-35149", "年節掛飾-不織布招財進寶 (25cm/1入)", "特價150元", "25cm、1入(金/紅)"),
        ("V-35149A", "年節掛飾-不織布招財進寶 (30cm/1入)", "特價200元", "30cm、1入(金/紅)"),
        ("V-35149B", "年節掛飾-不織布招財進寶 (35cm/1入)", "特價400元", "35cm、1入(金/紅)"),
    ],
    "V-35170": [
        ("V-35170", "年節掛飾-福/招財進寶 (10cm/4入)", "特價120元", "10cm、4入"),
        ("V-35187", "年節掛飾-福/招財進寶 (15cm/4入)", "特價160元", "15cm、4入"),
        ("V-35194-A/B", "年節掛飾-福/招財進寶 (20cm/2入)", "特價130元", "20cm、2入"),
        ("V-35200-A/B", "年節掛飾-福/招財進寶 (25cm/2入)", "特價160元", "25cm、2入"),
        ("V-35217-A/B", "年節掛飾-福/招財進寶 (30cm/2入)", "特價200元", "30cm、2入"),
        ("V-35224-A/B/C/D", "年節掛飾-福/招財進寶 (35cm/1入)", "特價200元", "35cm、1入"),
    ],
}


def expand_items(ed_code: str, items: list):
    if ed_code != "2027_01":
        return items
    out = []
    for it in items:
        pid = (it.get("product_id") or "").strip()
        splits = SPLIT_MULTI_VARIANTS_2027_01.get(pid)
        if not splits:
            out.append(it)
            continue
        base_idx = it.get("index")
        for sub_i, (sp_id, sp_name, sp_price, sp_specs) in enumerate(splits, start=1):
            clone = dict(it)
            clone["index"] = f"{base_idx}-{sub_i}" if sub_i > 1 else base_idx
            clone["product_id"] = sp_id
            clone["product_name"] = sp_name
            clone["price"] = sp_price
            clone["specs"] = sp_specs
            out.append(clone)
    return out

def uid(key: str) -> str:
    return str(uuid.uuid5(NAMESPACE, key))

def sql_str(val) -> str:
    if val is None:
        return "NULL"
    s = str(val).replace("'", "''")
    return f"'{s}'"

def sql_num(val) -> str:
    if val is None:
        return "NULL"
    return str(val)

def sql_bool(val: bool) -> str:
    return "TRUE" if val else "FALSE"

def sql_json(obj) -> str:
    return sql_str(json.dumps(obj, ensure_ascii=False)) + "::jsonb"

def slugify(text: str, prefix: str = "") -> str:
    # Keep ASCII alnum & CJK, replace spaces/punctuation with hyphen
    s = re.sub(r"[^\w\u4e00-\u9fff-]+", "-", text.strip().lower()).strip("-")
    base = f"{prefix}-{s}" if prefix else s
    return base[:140] or "item"

def parse_price(price_text: str):
    """回傳 (list_price, sale_price, unit)"""
    if not price_text or "未標示" in price_text:
        return None, None, "個"

    unit_m = UNIT_RE.search(price_text)
    unit = unit_m.group(1) if unit_m else "個"

    list_price = None
    sale_price = None

    m_list = re.search(r"(?:市價|原價|定價)\s*[:：]?\s*\$?\s*(\d+(?:\.\d+)?)", price_text)
    if m_list:
        list_price = float(m_list.group(1))

    m_sale = re.search(r"(?:特價|優惠價)\s*[:：]?\s*\$?\s*(\d+(?:\.\d+)?)", price_text)
    if m_sale:
        sale_price = float(m_sale.group(1))
    else:
        # Fallback: first dollar or 元 number
        m_any = re.search(r"(?:\$\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*元)", price_text)
        if m_any:
            sale_price = float(m_any.group(1) or m_any.group(2))

    return list_price, sale_price, unit

def parse_dimensions(text: str):
    """盡力從規格文字抽取 (length_cm, width_cm, height_cm)"""
    if not text:
        return None, None, None

    # Pattern 1: 長19X寬7.5X高15cm
    l = w = h = None
    ml = re.search(r"長\s*[:：約]?\s*(\d+(?:\.\d+)?)\s*(cm|公分|m|米)?", text, re.I)
    mw = re.search(r"寬\s*[:：約]?\s*(\d+(?:\.\d+)?)\s*(cm|公分|m|米)?", text, re.I)
    mh = re.search(r"高\s*[:：約]?\s*(\d+(?:\.\d+)?)\s*(cm|公分|m|米)?", text, re.I)

    def to_cm(m):
        if not m:
            return None
        val = float(m.group(1))
        u = (m.group(2) or "").lower()
        if u in ("m", "米"):
            val *= 100.0
        return round(val, 2) if val <= 5000 else None

    l, w, h = to_cm(ml), to_cm(mw), to_cm(mh)
    if any(v is not None for v in (l, w, h)):
        return l, w, h

    # Pattern 2: 11.5x11.5x15cm or 16X28X23cm
    m3 = re.search(r"(\d+(?:\.\d+)?)\s*[xX\*×]\s*(\d+(?:\.\d+)?)\s*[xX\*×]\s*(\d+(?:\.\d+)?)\s*(?:cm|公分)", text, re.I)
    if m3:
        vals = [round(float(m3.group(i)), 2) for i in (1, 2, 3)]
        if all(v <= 5000 for v in vals):
            return vals[0], vals[1], vals[2]

    # Pattern 3: 50x70cm
    m2 = re.search(r"(\d+(?:\.\d+)?)\s*[xX\*×]\s*(\d+(?:\.\d+)?)\s*(?:cm|公分)", text, re.I)
    if m2:
        vals = [round(float(m2.group(i)), 2) for i in (1, 2)]
        if all(v <= 5000 for v in vals):
            return vals[0], vals[1], None

    return None, None, None

def parse_specs_json(specs_text: str):
    out = {}
    if not specs_text:
        return out
    volt = re.findall(r"(110V|220V|USB|太陽能|電池式)", specs_text, re.I)
    if volt:
        out["power"] = sorted(set(v.upper() if v.lower().endswith("v") or v.lower() == "usb" else v for v in volt))
    mw = re.search(r"(\d+(?:\.\d+)?)\s*W\b", specs_text, re.I)
    if mw:
        out["watts"] = float(mw.group(1))
    mled = re.search(r"(\d+)\s*燈", specs_text)
    if mled:
        out["led_count"] = int(mled.group(1))
    mpack = re.search(r"(\d+)\s*入", specs_text)
    if mpack:
        out["pack_qty"] = int(mpack.group(1))
    mmat = re.search(r"材質\s*[:：]?\s*([^；;、\n]+)", specs_text)
    if mmat:
        out["material"] = mmat.group(1).strip()
    return out

def sanitize_variant_notes(raw: str) -> str:
    if not raw:
        return ""
    kept = []
    for part in re.split(r"[；;]", raw):
        cleaned = part.strip()
        if not cleaned:
            continue
        if cleaned in ("未標價", "圖上未標價"):
            continue
        if re.search(r"請人工[複覆]核|可能誤植", cleaned):
            continue
        kept.append(cleaned)
    return "；".join(kept)


def main():
    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_sql = os.path.join(repo_root, "db", "02_seed_edm.sql")

    insert_lines = []
    kept_edition_codes = [ed["code"] for ed in EDITIONS]
    kept_tag_slugs = []
    kept_cat_ids = []
    kept_product_ids = []
    kept_variant_ids = []

    # 1. Tags
    tag_defs = [
        ("春節", "spring-festival", "festival"),
        ("常態綜合", "general-catalog", "festival"),
        ("售完為止", "while-supplies-last", "fulfillment"),
        ("隨機出貨", "random-style", "fulfillment"),
        ("訂製品不可退換", "made-to-order", "fulfillment"),
        ("出清特價", "clearance", "promo"),
        ("新品上市", "new-arrival", "promo"),
        ("台灣製造", "made-in-taiwan", "origin"),
    ]
    tag_ids = {}
    for name, slug, grp in tag_defs:
        tid = uid(f"tag:{slug}")
        tag_ids[name] = tid
        kept_tag_slugs.append(slug)
        insert_lines.append(
            f"INSERT INTO tags (id, name, slug, tag_group) VALUES ({sql_str(tid)}, {sql_str(name)}, {sql_str(slug)}, {sql_str(grp)}) "
            f"ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, tag_group = EXCLUDED.tag_group;"
        )
    insert_lines.append("")

    # Track categories, products, variants
    cat_ids = {}  # (parent_key, name) -> id
    used_cat_slugs = set()

    def ensure_category(name: str, parent_id=None):
        key = (parent_id or "ROOT", name)
        if key in cat_ids:
            return cat_ids[key]
        cid = uid(f"cat:{parent_id or 'root'}:{name}")
        base_slug = slugify(name)
        slug = base_slug
        n = 2
        while slug in used_cat_slugs:
            slug = f"{base_slug}-{n}"
            n += 1
        used_cat_slugs.add(slug)
        eligible = not bool(INELIGIBLE_RE.search(name))
        kept_cat_ids.append(cid)
        insert_lines.append(
            f"INSERT INTO categories (id, parent_id, name, slug, is_discount_eligible_default) "
            f"VALUES ({sql_str(cid)}, {sql_str(parent_id)}, {sql_str(name)}, {sql_str(slug)}, {sql_bool(eligible)}) "
            f"ON CONFLICT (id) DO UPDATE SET parent_id = EXCLUDED.parent_id, name = EXCLUDED.name, slug = EXCLUDED.slug, "
            f"is_discount_eligible_default = EXCLUDED.is_discount_eligible_default;"
        )
        cat_ids[key] = cid
        return cid

    # SKU registry for cross-edition merging:
    # sku_code -> {"variant_id": str, "product_id": str, "name": str}
    sku_registry = {}
    used_prod_slugs = set()
    used_sku_codes = Counter()
    a19_initialized = False
    a19_media_sort = 0

    stats = Counter()

    for ed in EDITIONS:
        ed_id = uid(f"edition:{ed['code']}")
        insert_lines.append(
            f"INSERT INTO catalog_editions (id, code, title, published_at, source_folder, discount_policy_note, is_active) "
            f"VALUES ({sql_str(ed_id)}, {sql_str(ed['code'])}, {sql_str(ed['title'])}, {sql_str(ed['published_at'])}, "
            f"{sql_str(ed['folder_name'])}, {sql_str(ed['discount_policy'])}, TRUE) "
            f"ON CONFLICT (code) DO UPDATE SET title = EXCLUDED.title, published_at = EXCLUDED.published_at, "
            f"source_folder = EXCLUDED.source_folder, discount_policy_note = EXCLUDED.discount_policy_note, is_active = EXCLUDED.is_active;"
        )
        root_cat_id = ensure_category(ed["default_cat"], None)

        data = json.load(open(ed["json_path"], encoding="utf-8"))
        for it in expand_items(ed["code"], data["products"]):
            stats["raw_items"] += 1
            raw_pid = (it.get("product_id") or "").strip()
            pname = (it.get("product_name") or "").strip() or raw_pid or "未命名商品"
            price_txt = (it.get("price") or "").strip()
            specs_txt = (it.get("specs") or "").strip()
            notes_txt = (it.get("notes") or "").strip()
            cat_txt = (it.get("category") or "").strip()
            sf = it.get("source_file", "")
            page = it.get("page")
            idx = it.get("index")

            sub_cat_id = ensure_category(cat_txt, root_cat_id) if cat_txt else root_cat_id

            if (ed["code"], raw_pid) in A19_LANTERN_KEYS:
                product_id = uid("prod:A-19")
                is_first_a19 = not a19_initialized
                if is_first_a19:
                    a19_initialized = True
                    used_prod_slugs.add("a-19-彩繪燈")
                    kept_product_ids.append(product_id)
                    insert_lines.append(
                        f"INSERT INTO products (id, slug, name, default_category_id, is_active) "
                        f"VALUES ({sql_str(product_id)}, 'a-19-彩繪燈', '彩繪燈', {sql_str(sub_cat_id)}, TRUE) "
                        f"ON CONFLICT (id) DO UPDATE SET slug = EXCLUDED.slug, name = EXCLUDED.name, "
                        f"default_category_id = EXCLUDED.default_category_id, is_active = EXCLUDED.is_active;"
                    )
                    insert_lines.append(
                        f"INSERT INTO product_categories (product_id, category_id, is_primary) "
                        f"VALUES ({sql_str(product_id)}, {sql_str(sub_cat_id)}, TRUE) ON CONFLICT DO NOTHING;"
                    )
                    for v_sku, v_name, v_price, v_specs, v_opts, v_sort in A19_LANTERN_VARIANTS:
                        vid = uid(f"var:{v_sku}")
                        kept_variant_ids.append(vid)
                        insert_lines.append(
                            f"INSERT INTO product_variants ("
                            f"id, product_id, sku_code, variant_name, option_values, list_price, sale_price, unit, is_discount_eligible, "
                            f"length_cm, width_cm, height_cm, specs_json, specs_text, status, is_random_style, is_made_to_order, notes, sort_order"
                            f") VALUES ("
                            f"{sql_str(vid)}, {sql_str(product_id)}, {sql_str(v_sku)}, {sql_str(v_name)}, {sql_json(v_opts)}, "
                            f"NULL, {sql_num(v_price)}, '個', TRUE, "
                            f"NULL, NULL, NULL, '{{}}'::jsonb, {sql_str(v_specs)}, "
                            f"'active'::sku_status, FALSE, FALSE, '不含燈把、電池', {v_sort}"
                            f") ON CONFLICT (id) DO UPDATE SET "
                            f"variant_name = EXCLUDED.variant_name, option_values = EXCLUDED.option_values, "
                            f"list_price = EXCLUDED.list_price, sale_price = EXCLUDED.sale_price, unit = EXCLUDED.unit, "
                            f"is_discount_eligible = EXCLUDED.is_discount_eligible, length_cm = EXCLUDED.length_cm, "
                            f"width_cm = EXCLUDED.width_cm, height_cm = EXCLUDED.height_cm, specs_json = EXCLUDED.specs_json, "
                            f"specs_text = EXCLUDED.specs_text, status = EXCLUDED.status, is_random_style = EXCLUDED.is_random_style, "
                            f"is_made_to_order = EXCLUDED.is_made_to_order, notes = EXCLUDED.notes, sort_order = EXCLUDED.sort_order;"
                        )
                        stats["created_skus"] += 1
                else:
                    insert_lines.append(
                        f"INSERT INTO product_categories (product_id, category_id, is_primary) "
                        f"VALUES ({sql_str(product_id)}, {sql_str(sub_cat_id)}, FALSE) ON CONFLICT DO NOTHING;"
                    )
                    stats["merged_cross_edition"] += 1

                cfile = it.get("cropped_image_file", "")
                csize = it.get("cropped_size_px") or [None, None]
                local_rel = f"{ed['folder_name']}/{cfile}" if cfile else ""
                media_url = f"/media/{local_rel}" if local_rel else ""
                mid = uid(f"media:{product_id}:{ed['code']}:{raw_pid}")
                insert_lines.append(
                    f"INSERT INTO product_media (id, product_id, variant_id, url, local_path, alt_text, width_px, height_px, is_primary, sort_order) "
                    f"VALUES ({sql_str(mid)}, {sql_str(product_id)}, NULL, {sql_str(media_url)}, {sql_str(local_rel)}, "
                    f"{sql_str(it.get('photo_description', ''))}, {sql_num(csize[0])}, {sql_num(csize[1])}, {sql_bool(is_first_a19)}, {a19_media_sort}) "
                    f"ON CONFLICT (id) DO NOTHING;"
                )
                a19_media_sort += 1

                insert_lines.append(
                    f"INSERT INTO product_tags (product_id, tag_id) VALUES ({sql_str(product_id)}, {sql_str(tag_ids[ed['festival_tag']])}) ON CONFLICT DO NOTHING;"
                )

                bbox = it.get("bbox_1000")
                bbox_sql = f"ARRAY[{bbox[0]},{bbox[1]},{bbox[2]},{bbox[3]}]::smallint[]" if bbox and len(bbox) == 4 else "NULL"
                for v_sku, *_ in A19_LANTERN_VARIANTS:
                    vid = uid(f"var:{v_sku}")
                    ci_id = uid(f"ci:{ed['code']}:{idx}:{v_sku}")
                    insert_lines.append(
                        f"INSERT INTO catalog_items ("
                        f"id, edition_id, variant_id, edition_product_code, source_file, page_number, "
                        f"edition_category, edition_price_text, bbox_1000, source_image_path, raw_payload"
                        f") VALUES ("
                        f"{sql_str(ci_id)}, {sql_str(ed_id)}, {sql_str(vid)}, {sql_str(raw_pid)}, {sql_str(sf)}, "
                        f"{sql_num(page)}, {sql_str(cat_txt)}, {sql_str(price_txt)}, {bbox_sql}, "
                        f"{sql_str(it.get('source_image_path', ''))}, {sql_json(it)}"
                        f") ON CONFLICT (id) DO NOTHING;"
                    )
                    stats["catalog_items"] += 1
                continue

            # Decide whether to merge into existing SKU (cross-edition same product_id & similar name)
            merged = False
            if raw_pid and raw_pid in sku_registry:
                prev = sku_registry[raw_pid]
                # If names share core characters (first 3 chars or substring), treat as same master SKU
                if prev["name"] == pname or prev["name"][:3] == pname[:3] or (prev["name"] in pname) or (pname in prev["name"]):
                    variant_id = prev["variant_id"]
                    product_id = prev["product_id"]
                    merged = True
                    stats["merged_cross_edition"] += 1

            if not merged:
                if raw_pid:
                    base_sku = raw_pid
                else:
                    base_sku = f"EDM-{ed['code']}-P{page or 0}-{idx}"

                used_sku_codes[base_sku] += 1
                if used_sku_codes[base_sku] == 1:
                    final_sku = base_sku
                else:
                    final_sku = f"{base_sku}__{ed['code']}_{idx}"

                product_id = uid(f"prod:{final_sku}")
                variant_id = uid(f"var:{final_sku}")
                kept_product_ids.append(product_id)
                kept_variant_ids.append(variant_id)

                base_slug = slugify(f"{final_sku}-{pname}")
                pslug = base_slug
                n = 2
                while pslug in used_prod_slugs:
                    pslug = f"{base_slug}-{n}"
                    n += 1
                used_prod_slugs.add(pslug)

                list_p, sale_p, unit = parse_price(price_txt)
                l_cm, w_cm, h_cm = parse_dimensions(specs_txt + " " + pname)
                specs_obj = parse_specs_json(specs_txt)

                combined_text = f"{cat_txt} {pname} {specs_txt} {notes_txt}"
                is_clearance = ("售完為止" in combined_text) or ("出清" in combined_text)
                is_random = ("隨機" in combined_text) or ("不挑" in combined_text)
                is_mto = ("訂製" in combined_text) or ("不可退換" in combined_text)
                is_eligible = (not bool(INELIGIBLE_RE.search(combined_text))) and (sale_p is None or sale_p < 10000)
                status = "clearance" if is_clearance else "active"

                insert_lines.append(
                    f"INSERT INTO products (id, slug, name, default_category_id, is_active) "
                    f"VALUES ({sql_str(product_id)}, {sql_str(pslug)}, {sql_str(pname)}, {sql_str(sub_cat_id)}, TRUE) "
                    f"ON CONFLICT (id) DO UPDATE SET slug = EXCLUDED.slug, name = EXCLUDED.name, "
                    f"default_category_id = EXCLUDED.default_category_id, is_active = EXCLUDED.is_active;"
                )
                insert_lines.append(
                    f"INSERT INTO product_categories (product_id, category_id, is_primary) "
                    f"VALUES ({sql_str(product_id)}, {sql_str(sub_cat_id)}, TRUE) ON CONFLICT DO NOTHING;"
                )
                insert_lines.append(
                    f"INSERT INTO product_variants ("
                    f"id, product_id, sku_code, variant_name, list_price, sale_price, unit, is_discount_eligible, "
                    f"length_cm, width_cm, height_cm, specs_json, specs_text, status, is_random_style, is_made_to_order, notes"
                    f") VALUES ("
                    f"{sql_str(variant_id)}, {sql_str(product_id)}, {sql_str(final_sku)}, {sql_str(pname)}, "
                    f"{sql_num(list_p)}, {sql_num(sale_p)}, {sql_str(unit)}, {sql_bool(is_eligible)}, "
                    f"{sql_num(l_cm)}, {sql_num(w_cm)}, {sql_num(h_cm)}, {sql_json(specs_obj)}, {sql_str(specs_txt)}, "
                    f"{sql_str(status)}::sku_status, {sql_bool(is_random)}, {sql_bool(is_mto)}, {sql_str(sanitize_variant_notes(notes_txt))}"
                    f") ON CONFLICT (id) DO UPDATE SET "
                    f"variant_name = EXCLUDED.variant_name, list_price = EXCLUDED.list_price, sale_price = EXCLUDED.sale_price, "
                    f"unit = EXCLUDED.unit, is_discount_eligible = EXCLUDED.is_discount_eligible, "
                    f"length_cm = EXCLUDED.length_cm, width_cm = EXCLUDED.width_cm, height_cm = EXCLUDED.height_cm, "
                    f"specs_json = EXCLUDED.specs_json, specs_text = EXCLUDED.specs_text, status = EXCLUDED.status, "
                    f"is_random_style = EXCLUDED.is_random_style, is_made_to_order = EXCLUDED.is_made_to_order, "
                    f"notes = EXCLUDED.notes;"
                )

                # Media
                cfile = it.get("cropped_image_file", "")
                csize = it.get("cropped_size_px") or [None, None]
                local_rel = f"{ed['folder_name']}/{cfile}" if cfile else ""
                media_url = f"/media/{local_rel}" if local_rel else ""
                mid = uid(f"media:{variant_id}:primary")
                insert_lines.append(
                    f"INSERT INTO product_media (id, product_id, variant_id, url, local_path, alt_text, width_px, height_px, is_primary) "
                    f"VALUES ({sql_str(mid)}, {sql_str(product_id)}, NULL, {sql_str(media_url)}, {sql_str(local_rel)}, "
                    f"{sql_str(it.get('photo_description', ''))}, {sql_num(csize[0])}, {sql_num(csize[1])}, TRUE) "
                    f"ON CONFLICT (id) DO NOTHING;"
                )

                # Tags
                item_tags = [ed["festival_tag"]]
                if is_clearance:
                    item_tags.append("售完為止")
                if "出清" in combined_text:
                    item_tags.append("出清特價")
                if is_random:
                    item_tags.append("隨機出貨")
                if is_mto:
                    item_tags.append("訂製品不可退換")
                if "台灣製造" in combined_text or "台灣手工" in combined_text:
                    item_tags.append("台灣製造")
                if "新品上市" in combined_text:
                    item_tags.append("新品上市")
                for tname in sorted(set(item_tags)):
                    insert_lines.append(
                        f"INSERT INTO product_tags (product_id, tag_id) VALUES ({sql_str(product_id)}, {sql_str(tag_ids[tname])}) ON CONFLICT DO NOTHING;"
                    )

                if raw_pid and raw_pid not in sku_registry:
                    sku_registry[raw_pid] = {"variant_id": variant_id, "product_id": product_id, "name": pname}
                stats["created_skus"] += 1
                if sale_p is None:
                    stats["unpriced_skus"] += 1
                if not is_eligible:
                    stats["ineligible_skus"] += 1

            # Always insert catalog_items row for full per-edition traceability
            ci_id = uid(f"ci:{ed['code']}:{idx}")
            bbox = it.get("bbox_1000")
            bbox_sql = f"ARRAY[{bbox[0]},{bbox[1]},{bbox[2]},{bbox[3]}]::smallint[]" if bbox and len(bbox) == 4 else "NULL"
            insert_lines.append(
                f"INSERT INTO catalog_items ("
                f"id, edition_id, variant_id, edition_product_code, source_file, page_number, "
                f"edition_category, edition_price_text, bbox_1000, source_image_path, raw_payload"
                f") VALUES ("
                f"{sql_str(ci_id)}, {sql_str(ed_id)}, {sql_str(variant_id)}, {sql_str(raw_pid)}, {sql_str(sf)}, "
                f"{sql_num(page)}, {sql_str(cat_txt)}, {sql_str(price_txt)}, {bbox_sql}, "
                f"{sql_str(it.get('source_image_path', ''))}, {sql_json(it)}"
                f") ON CONFLICT (id) DO NOTHING;"
            )
            stats["catalog_items"] += 1

    def sql_list(values):
        return ", ".join(sql_str(v) for v in values)

    lines = [
        "-- 自動產生之 EDM 匯入 SQL（請透過 scripts/import_edm.py 重新生成）",
        "BEGIN;",
        "",
        f"DELETE FROM catalog_editions WHERE code NOT IN ({sql_list(kept_edition_codes)});",
        "DELETE FROM catalog_items;",
        "DELETE FROM product_media;",
        "DELETE FROM product_categories;",
        "DELETE FROM product_tags;",
        f"DELETE FROM product_variants WHERE id NOT IN ({sql_list(kept_variant_ids)});",
        f"DELETE FROM products WHERE id NOT IN ({sql_list(kept_product_ids)});",
        f"DELETE FROM categories WHERE id NOT IN ({sql_list(kept_cat_ids)});",
        f"DELETE FROM tags WHERE slug NOT IN ({sql_list(kept_tag_slugs)});",
        "",
        *insert_lines,
        "",
        "COMMIT;",
    ]

    with open(out_sql, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    print(f"Generated {out_sql} ({os.path.getsize(out_sql)} bytes)")
    print(f"  products: {len(kept_product_ids)}")
    for k, v in sorted(stats.items()):
        print(f"  {k}: {v}")

if __name__ == "__main__":
    main()
