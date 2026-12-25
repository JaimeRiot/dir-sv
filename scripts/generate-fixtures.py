#!/usr/bin/env python3
"""Genera 150 direcciones 100 % sintéticas para `fixtures/` con verdad de terreno.

Las expectativas de territorio (códigos CAT-012/CAT-013/CAT-008 y CP) provienen
directamente de `data/raw/reestructuracion-44-262.json` y
`data/raw/codigos-postales-sv.json`, no de la salida del parser. Los componentes
estructurados provienen de las plantillas. Semilla fija para reproducibilidad.

Uso:
    python3 scripts/generate-fixtures.py
"""

from __future__ import annotations

import json
import random
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from fixtures_extra import build_extra

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
FIX = ROOT / "fixtures"
random.seed(20261224)

reest = json.loads((RAW / "reestructuracion-44-262.json").read_text(encoding="utf-8"))
postal: dict[str, str] = {}  # v0.1.0: postalCode=null; no se incluye tabla de CP

DISTRICTS = []
for dept in reest["departments"]:
    for muni in dept["municipalities"]:
        for dist in muni["districts"]:
            DISTRICTS.append(
                {
                    "id": dist["id"],
                    "name": dist["name"],
                    "cat008Name": dist["cat008Name"],
                    "deptCode": dept["code"],
                    "deptName": dept["name"],
                    "muniCode": muni["code"],
                    "muniName": muni["name"],
                    "distCode": dist["code"],
                    "postalCode": None,
                    "capital": dist["isDepartmentCapital"],
                }
            )

BY_ID = {d["id"]: d for d in DISTRICTS}


def by_id(did: str) -> dict:
    return BY_ID[did]


def territory_text(d: dict, style: str = "full") -> str:
    specific = d["name"] if style == "full" else d["cat008Name"].title()
    if specific.lower() == d["deptName"].lower():
        return d["deptName"]
    return f"{specific}, {d['deptName']}"


def base_expected(d: dict, match_type: str = "exact") -> dict:
    return {
        "departmentCode": d["deptCode"],
        "municipalityCode": d["muniCode"],
        "districtCode": d["distCode"],
        "postalCode": d["postalCode"],
        "ambiguous": False,
        "matchType": match_type,
    }


def case(cid: str, inp: str, expected: dict, options: dict | None = None) -> dict:
    obj = {"id": cid, "input": inp, "expected": expected}
    if options:
        obj["options"] = options
    return obj


# --- pools sintéticos (nombres públicos de colonias/calles, números inventados) ---
AMSS_IDS = [
    "san-salvador/san-salvador", "san-salvador/ilopango", "san-salvador/soyapango",
    "san-salvador/mejicanos", "san-salvador/apopa", "san-salvador/cuscatancingo",
    "san-salvador/ciudad-delgado", "san-salvador/ayutuxtepeque", "san-salvador/san-marcos",
    "san-salvador/san-martin", "san-salvador/nejapa", "san-salvador/tonacatepeque",
    "san-salvador/panchimalco", "san-salvador/rosario-de-mora",
    "la-libertad/santa-tecla", "la-libertad/antiguo-cuscatlan", "la-libertad/nuevo-cuscatlan",
    "la-libertad/zaragoza", "la-libertad/san-jose-villanueva", "la-libertad/huizucar",
    "la-libertad/quezaltepeque", "la-libertad/san-juan-opico", "la-libertad/ciudad-arce",
]
INTERIOR_IDS = [
    "santa-ana/santa-ana", "santa-ana/chalchuapa", "santa-ana/metapan",
    "sonsonate/sonsonate", "sonsonate/acajutla", "sonsonate/izalco",
    "chalatenango/chalatenango", "cabanas/sensuntepeque", "cabanas/ilobasco",
    "cuscatlan/cojutepeque", "la-paz/zacatecoluca", "san-vicente/san-vicente",
    "usulutan/usulutan", "san-miguel/san-miguel", "morazan/san-francisco-gotera",
    "la-union/la-union", "la-union/santa-rosa-de-lima", "ahuachapan/ahuachapan",
    "ahuachapan/tacuba", "ahuachapan/atiquizaya", "morazan/perquin", "morazan/jocoro",
    "santa-ana/santa-rosa-guachipilin", "sonsonate/juayua", "usulutan/jiquilisco",
    "la-union/pasaquina", "chalatenango/tejutla", "san-vicente/tecoluca",
    "san-miguel/chinameca", "morazan/osicala", "cabanas/victoria", "la-paz/olocuilta",
    "cuscatlan/suchitoto", "ahuachapan/apaneca", "sonsonate/armenia",
    "santa-ana/coatepeque", "usulutan/santiago-de-maria", "la-union/conchagua",
]
RURAL_IDS = [
    "chalatenango/chalatenango", "cabanas/sensuntepeque", "chalatenango/tejutla",
    "cabanas/ilobasco", "cabanas/victoria", "cuscatlan/suchitoto", "cuscatlan/cojutepeque",
    "morazan/san-francisco-gotera", "morazan/perquin", "morazan/jocoro",
    "la-paz/zacatecoluca", "la-paz/olocuilta", "santa-ana/metapan", "santa-ana/chalchuapa",
    "usulutan/santiago-de-maria", "san-miguel/ciudad-barrios", "la-union/santa-rosa-de-lima",
    "la-libertad/san-juan-opico", "ahuachapan/atiquizaya", "sonsonate/juayua",
    "san-vicente/tecoluca", "chalatenango/la-palma", "morazan/arambala", "cabanas/cinquera",
    "la-paz/san-pedro-masahuat", "santa-ana/texistepeque", "san-miguel/sesori",
    "usulutan/berlin", "la-union/intipuca", "cuscatlan/tenancingo",
]

SAMPLE_CP = {"morazan/san-francisco-gotera": "3201", "la-libertad/santa-tecla": "1501", "san-salvador/ciudad-delgado": "1118"}

AMSS_SETTLEMENTS = [
    ("Colonia", "Escalón"), ("Residencial", "Los Sueños"), ("Urbanización", "Las Palmas"),
    ("Colonia", "Las Flores"), ("Barrio", "San José"), ("Colonia", "Centro"),
    ("Lotificación", "Las Palmeras"), ("Condominio", "El Roble"),
    ("Comunidad", "Los Pinos"), ("Reparto", "La Esperanza"), ("Colonia", "Miramonte"),
    ("Residencial", "Los Ángeles"),
]
AMSS_STREETS = [
    ("Avenida", "El Espino", None, None), ("Calle", "El Mirador", None, None),
    ("Bulevar", "Los Próceres", None, None), ("Avenida", "Independencia", None, None),
    ("Calle", "Circunvalación", None, None), ("Bulevar", "Merliot", None, None),
    ("Avenida", "79", "Norte", None), ("Calle", "9ª", "Poniente", None),
    ("Calle", "4ª", "Oriente", None), ("Avenida", "1ª", "Norte", True),
    ("Prolongación", "Masferrer", "Norte", None), ("Alameda", "Juan Pablo II", None, None),
]
AMSS_PASSAGES = [("Pasaje", "Los Pinos"), ("Senda", "4"), ("Callejón", "El Amate"), ("Pasaje", "3 Norte")]
AMSS_UNITS = [
    ("Casa", "14-B", None), ("Casa", "22-A", None), ("Local", "3-B", None),
    ("Apartamento", "204", "Nivel 2"), ("Lote", "8", None), ("Bodega", "2", None),
    ("Oficina", "5", None),
]
POLYGONS = ["Polígono G", "Polígono 14", "Polígono A-2", "Block C", "Block 5", "Manzana 3", "Manzana B", "Grupo 12", "Zona 4"]
STAGES = ["Etapa II", "2da Etapa", "Fase 1", "Etapa III"]
REFERENCES = [
    "frente a la iglesia", "contiguo al parque central", "a media cuadra de la farmacia",
    "al costado norte de la plaza", "ref: junto al mercado",
]
RURAL_CANTONS = ["El Amate", "La Bolsa", "Los Pinos", "El Cedral", "San Juan", "Las Lomas", "El Carrizal", "La Paz"]
RURAL_CASERIOS = ["Los Ranchos", "La Laguna", "El Roble", "Las Delicias", "El Mango", "La Ceiba", "Los Laureles"]
RURAL_ROADS = [
    ("Carretera", "Troncal del Norte", "Troncal", "Norte", "12.5"),
    ("Carretera", "Panamericana", "Panamericana", None, "14.5"),
    ("Carretera", "al Puerto de La Libertad", "Puerto de la Libertad", None, "18"),
    ("Carretera", "Ruta Militar", "Ruta Militar", None, "152"),
    ("Desvío", "a Suchitoto", "A Suchitoto", None, None),
    ("Carretera", "Comalapa", "Comalapa", None, "24"),
]


def street_template(street, idx: int) -> str:
    stype, name, card, bis = street
    parts = [stype, name]
    if card:
        parts.append(card)
    if bis:
        parts.append("Bis")
    return " ".join(parts)


def street_expect(street, idx: int) -> dict:
    stype, name, card, bis = street
    return {"type": stype, "name": name, "cardinal": card, "kilometer": None}


def unit_str(unit) -> str:
    utype, value, level = unit
    prefix = "Apto." if utype == "Apartamento" else utype
    return f"{prefix} {value}" + (f", {level}" if level else "")


def unit_expect(unit) -> dict:
    utype, value, level = unit
    return {"type": utype, "value": value, **({"level": level} if level else {})}


# ---------- generación por categoría ----------
def gen_amss(count: int) -> list[dict]:
    out = []
    for i in range(count):
        d = by_id(AMSS_IDS[i % len(AMSS_IDS)])
        exp = base_expected(d)
        settlement = AMSS_SETTLEMENTS[i % len(AMSS_SETTLEMENTS)]
        street = AMSS_STREETS[(i * 3) % len(AMSS_STREETS)]
        unit = AMSS_UNITS[i % len(AMSS_UNITS)]
        parts = [f"{settlement[0]} {settlement[1]}", street_template(street, i)]
        exp["settlement"] = {"type": settlement[0], "name": settlement[1]}
        exp["streets"] = [street_expect(street, i)]
        exp["streetCount"] = 1
        exp["areaType"] = "urban"
        variant = i % 6
        if variant == 0:
            parts.append(f"Casa #{unit[1]}" if unit[0] == "Casa" else unit_str(unit))
            exp["unit"] = unit_expect(unit)
        elif variant == 1:
            poly = POLYGONS[i % len(POLYGONS)]
            parts.append(poly)
            exp["polygon"] = poly
            parts.append(unit_str(unit))
            exp["unit"] = unit_expect(unit)
        elif variant == 2:
            passage = AMSS_PASSAGES[i % len(AMSS_PASSAGES)]
            parts.append(f"{passage[0]} {passage[1]}")
            exp["passage"] = {"type": passage[0], "value": passage[1]}
            parts.append(f"Casa #{unit[1]}")
            exp["unit"] = {"type": "Casa", "value": unit[1]}
        elif variant == 3:
            stage = STAGES[i % len(STAGES)]
            parts.append(stage)
            exp["stage"] = "Etapa " + ("2" if stage in ("Etapa II", "2da Etapa") else "3" if stage == "Etapa III" else "1")
            parts.append(unit_str(unit))
            exp["unit"] = unit_expect(unit)
        elif variant == 4:
            ref = REFERENCES[i % len(REFERENCES)]
            parts.append(ref)
            exp["reference"] = ref
            parts.append(f"Casa #{unit[1]}")
            exp["unit"] = {"type": "Casa", "value": unit[1]}
        else:
            other = AMSS_STREETS[(i * 3 + 5) % len(AMSS_STREETS)]
            parts.append("y " + street_template(other, i))
            exp["streets"].append(street_expect(other, i))
            exp["streetCount"] = 2
            parts.append(f"#{unit[1]}")
            exp["unit"] = {"type": "Casa", "value": unit[1]}
        inp = ", ".join(parts + [territory_text(d)])
        out.append(case(f"amss-gen-{i + 1:03d}", inp, exp))
    return out


def gen_interior(count: int) -> list[dict]:
    out = []
    for i in range(count):
        d = by_id(INTERIOR_IDS[i % len(INTERIOR_IDS)])
        exp = base_expected(d)
        settlement = AMSS_SETTLEMENTS[(i + 4) % len(AMSS_SETTLEMENTS)]
        street = AMSS_STREETS[(i * 5 + 2) % len(AMSS_STREETS)]
        unit = AMSS_UNITS[(i + 2) % len(AMSS_UNITS)]
        parts = [f"{settlement[0]} {settlement[1]}"]
        exp["settlement"] = {"type": settlement[0], "name": settlement[1]}
        exp["areaType"] = "urban"
        variant = i % 5
        if variant == 0:
            parts.append(street_template(street, i))
            exp["streets"] = [street_expect(street, i)]
            exp["streetCount"] = 1
            parts.append(unit_str(unit))
            exp["unit"] = unit_expect(unit)
        elif variant == 1:
            poly = POLYGONS[(i + 3) % len(POLYGONS)]
            parts += [poly, f"Casa #{unit[1]}"]
            exp["polygon"] = poly
            exp["unit"] = {"type": "Casa", "value": unit[1]}
        elif variant == 2:
            passage = AMSS_PASSAGES[(i + 1) % len(AMSS_PASSAGES)]
            parts += [f"{passage[0]} {passage[1]}", unit_str(unit)]
            exp["passage"] = {"type": passage[0], "value": passage[1]}
            exp["unit"] = unit_expect(unit)
        elif variant == 3:
            ref = REFERENCES[(i + 2) % len(REFERENCES)]
            parts += [street_template(street, i), ref, f"Casa #{unit[1]}"]
            exp["streets"] = [street_expect(street, i)]
            exp["streetCount"] = 1
            exp["reference"] = ref
            exp["unit"] = {"type": "Casa", "value": unit[1]}
        else:
            parts += [unit_str(unit)]
            exp["unit"] = unit_expect(unit)
        inp = ", ".join(parts + [territory_text(d)])
        out.append(case(f"interior-gen-{i + 1:03d}", inp, exp))
    return out


def gen_rural(count: int) -> list[dict]:
    out = []
    for i in range(count):
        d = by_id(RURAL_IDS[i % len(RURAL_IDS)])
        exp = base_expected(d)
        canton = RURAL_CANTONS[i % len(RURAL_CANTONS)]
        caserio = RURAL_CASERIOS[(i * 3) % len(RURAL_CASERIOS)]
        road = RURAL_ROADS[i % len(RURAL_ROADS)]
        exp["areaType"] = "rural"
        road_text = f"{road[0]} {road[1]}" + (f" Km {road[4]}" if road[4] else "")
        road_expect = {"type": road[0], "name": road[2], "cardinal": road[3], "kilometer": road[4]}
        variant = i % 5
        if variant == 0:
            parts = [f"Cantón {canton}", f"Caserío {caserio}", road_text]
            exp["settlement"] = {"type": "Cantón", "name": canton}
            exp["subSettlement"] = {"type": "Caserío", "name": caserio}
            exp["streets"] = [road_expect]
            exp["streetCount"] = 1
            if road[4]:
                exp["kilometer"] = road[4]
        elif variant == 1:
            parts = ["Parcelación Las Lomas", "Lote 8"]
            exp["settlement"] = {"type": "Parcelación", "name": "Las Lomas"}
            exp["unit"] = {"type": "Lote", "value": "8"}
        elif variant == 2:
            parts = [f"Caserío {caserio}", road_text, "Casa #3"]
            exp["settlement"] = {"type": "Caserío", "name": caserio}
            exp["streets"] = [road_expect]
            exp["streetCount"] = 1
            if road[4]:
                exp["kilometer"] = road[4]
            exp["unit"] = {"type": "Casa", "value": "3"}
        elif variant == 3:
            parts = ["Finca El Cedral", road_text]
            exp["settlement"] = {"type": "Finca", "name": "El Cedral"}
            exp["streets"] = [road_expect]
            exp["streetCount"] = 1
            if road[4]:
                exp["kilometer"] = road[4]
        else:
            passage = AMSS_PASSAGES[i % len(AMSS_PASSAGES)]
            parts = [f"Cantón {canton}", f"{passage[0]} {passage[1]}", f"Casa #{5 + i % 40}"]
            exp["settlement"] = {"type": "Cantón", "name": canton}
            exp["passage"] = {"type": passage[0], "value": passage[1]}
            exp["unit"] = {"type": "Casa", "value": str(5 + i % 40)}
        inp = ", ".join(parts + [territory_text(d)])
        out.append(case(f"rural-gen-{i + 1:03d}", inp, exp))
    return out


def gen_messy(count: int) -> list[dict]:
    out = []
    alss = {
        "morazan/san-francisco-gotera": "Gotera",
        "san-salvador/soyapango": "SoYaPaNgO",
        "la-libertad/santa-tecla": "Sta. Tecla",
        "cuscatlan/cojutepeque": "Cojute",
        "la-paz/zacatecoluca": "Zaca",
        "cabanas/sensuntepeque": "Sensunte",
    }
    ids = list(alss.keys()) + AMSS_IDS[:10] + INTERIOR_IDS[:6]
    for i in range(count):
        d = by_id(ids[i % len(ids)])
        alias = alss.get(d["id"])
        variant = i % 10
        exp = base_expected(d, "alias" if (alias and variant == 5) else "exact")
        settlement = AMSS_SETTLEMENTS[i % len(AMSS_SETTLEMENTS)]
        unit = AMSS_UNITS[i % len(AMSS_UNITS)]
        if variant == 0:
            inp = f"{settlement[0].upper()} {settlement[1].upper()}, CASA 14b, {territory_text(d).upper()}"
            exp.update({"settlement": {"type": settlement[0], "name": settlement[1]}, "unit": {"type": "Casa", "value": "14-B"}})
        elif variant == 1:
            inp = f"Pol. A-2 Casa #{7 + i % 30} {territory_text(d)}"
            exp.update({"polygon": "Polígono A-2", "unit": {"type": "Casa", "value": str(7 + i % 30)}})
        elif variant == 2:
            inp = f"CP {SAMPLE_CP.get(d['id'], '1101')}, {d['name']}" if d["name"] != d["deptName"] else f"CP {SAMPLE_CP.get(d['id'], '1101')}, {d['deptName']}"
        elif variant == 3:
            inp = f"{settlement[0]} {settlement[1]}; Pje. Los Pinos; #22-A; {territory_text(d)}"
            exp.update({"settlement": {"type": settlement[0], "name": settlement[1]}, "passage": {"type": "Pasaje", "value": "Los Pinos"}, "unit": {"type": "Casa", "value": "22-A"}})
        elif variant == 4:
            inp = f"1a Av. Norte Bis, Casa #{3 + i % 20}, {territory_text(d)}"
            exp.update({"streets": [{"type": "Avenida", "name": "1ª", "cardinal": "Norte", "kilometer": None}], "streetCount": 1, "unit": {"type": "Casa", "value": str(3 + i % 20)}})
        elif variant == 5:
            dept_abbr = {"06": "S.S.", "05": "L.L.", "12": "S.M.", "02": "S.A.", "10": "S.V."}.get(d["deptCode"])
            if not dept_abbr:
                dept_abbr = d["deptName"]
            specific = alias or d["name"]
            inp = f"Colonia Las Flores, Casa 9, {specific}, {dept_abbr}"
            exp.update({"settlement": {"type": "Colonia", "name": "Las Flores"}, "unit": {"type": "Casa", "value": "9"}})
        elif variant == 6:
            inp = f"{settlement[0].upper()} {settlement[1].upper()}  CASA 14-B  {territory_text(d)}"
            exp.update({"settlement": {"type": settlement[0], "name": settlement[1]}, "unit": {"type": "Casa", "value": "14-B"}})
        elif variant == 7:
            inp = f"Colonia Las Flores\nCasa #12\n{territory_text(d)}"
            exp.update({"settlement": {"type": "Colonia", "name": "Las Flores"}, "unit": {"type": "Casa", "value": "12"}})
        elif variant == 8:
            inp = f"Residencial Los Sueños, 2da Etapa, Bloque C, Local 3-B, {territory_text(d)}"
            exp.update({"settlement": {"type": "Residencial", "name": "Los Sueños"}, "stage": "Etapa 2", "polygon": "Block C", "unit": {"type": "Local", "value": "3-B"}})
        else:
            ref = REFERENCES[i % len(REFERENCES)]
            inp = f"{settlement[0]} {settlement[1]}, Casa #{4 + i % 30}, {ref}, {territory_text(d)}"
            exp.update({"settlement": {"type": settlement[0], "name": settlement[1]}, "unit": {"type": "Casa", "value": str(4 + i % 30)}, "reference": ref})
        out.append(case(f"messy-gen-{i + 1:03d}", inp, exp))
    return out


def gen_ambiguous() -> list[dict]:
    out = []
    out.append(case("hom-gen-001", "San Isidro", {
        "ambiguous": True, "mhDte": None, "maxConfidence": 0.65, "candidateCount": 2, "warning": "TERRITORY_AMBIGUOUS",
    }))
    out.append(case("hom-gen-002", "San Isidro, Cabañas", base_expected(by_id("cabanas/san-isidro"))))
    out.append(case("hom-gen-003", "San Isidro", base_expected(by_id("morazan/san-isidro")), {"defaultDepartment": "Morazán"}))
    out.append(case("hom-gen-004", "Ilopango, La Libertad", {
        "ambiguous": False, "mhDte": None, "warning": "CONFLICTING_DEPARTMENT_AND_DISTRICT",
    }))
    out.append(case("hom-gen-005", "San Isidro, Morazán", base_expected(by_id("morazan/san-isidro"))))
    out.append(case("hom-gen-006", "El Rosario, La Paz", base_expected(by_id("la-paz/el-rosario"))))
    out.append(case("hom-gen-007", "El Rosario", {
        "ambiguous": True, "mhDte": None, "maxConfidence": 0.65, "warning": "TERRITORY_AMBIGUOUS",
    }))
    out.append(case("hom-gen-008", "Guadalupe, San Vicente", base_expected(by_id("san-vicente/guadalupe"))))
    out.append(case("hom-gen-009", "Calle San Antonio Abad, Colonia Santa Lucía, San Salvador", base_expected(by_id("san-salvador/san-salvador"))))
    out.append(case("hom-gen-010", "Avenida Cuscatlán, Santa Tecla, La Libertad", base_expected(by_id("la-libertad/santa-tecla"))))
    return out


def main() -> None:
    groups = {
        "urban-amss.json": gen_amss(52),
        "urban-interior.json": gen_interior(38),
        "rural-cantones.json": gen_rural(30),
        "messy-realworld.json": gen_messy(20),
        "ambiguous-homonyms.json": gen_ambiguous(),
    }
    extra = build_extra(BY_ID, reest["departments"], base_expected, territory_text, case)
    for name, cases in extra.items():
        groups[name].extend(cases)
    total = sum(len(v) for v in groups.values())
    assert total == 300, total
    ids = [c["id"] for v in groups.values() for c in v]
    assert len(set(ids)) == 300
    for name, cases in groups.items():
        (FIX / name).write_text(json.dumps(cases, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"escrito fixtures/{name}: {len(cases)} casos")
    print(f"total: {total} casos sintéticos")


if __name__ == "__main__":
    main()
