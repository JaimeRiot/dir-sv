"""150 casos borde adicionales (v0.1.0, 300 en total), diseñados antes de ajustar el parser.

Las expectativas de territorio se derivan del catálogo oficial; las de componentes
provienen de las plantillas. No se usa la salida del parser para construirlas.
"""

from __future__ import annotations


def build_extra(districts_by_id, departments, base_expected, territory_text, case) -> dict[str, list[dict]]:
    by_id = districts_by_id.__getitem__
    out: dict[str, list[dict]] = {
        "urban-amss.json": [],
        "urban-interior.json": [],
        "rural-cantones.json": [],
        "messy-realworld.json": [],
        "ambiguous-homonyms.json": [],
    }

    # ---------------- AMSS: 53 casos borde ----------------
    amss = out["urban-amss.json"]
    numbered = [
        ("1ra Av. Norte", "Avenida", "1ª", "Norte", False),
        ("2da Calle Poniente", "Calle", "2ª", "Poniente", False),
        ("3ra Av. Sur", "Avenida", "3ª", "Sur", False),
        ("9a Calle Pte.", "Calle", "9ª", "Poniente", False),
        ("1° Av. Norte Bis", "Avenida", "1ª", "Norte", True),
        ("4ª Cll. Ote.", "Calle", "4ª", "Oriente", False),
        ("25 Av. Sur", "Avenida", "25", "Sur", False),
        ("15 Av. Nte. Bis", "Avenida", "15", "Norte", True),
        ("7a Calle Oriente", "Calle", "7ª", "Oriente", False),
        ("12 Calle Pte.", "Calle", "12", "Poniente", False),
    ]
    amss_ids = [
        "san-salvador/san-salvador", "san-salvador/ilopango", "san-salvador/soyapango",
        "san-salvador/mejicanos", "san-salvador/apopa", "san-salvador/cuscatancingo",
        "san-salvador/ciudad-delgado", "san-salvador/ayutuxtepeque", "san-salvador/san-marcos",
        "san-salvador/san-martin", "la-libertad/santa-tecla", "la-libertad/antiguo-cuscatlan",
    ]
    for i, (text, stype, name, card, bis) in enumerate(numbered):
        d = by_id(amss_ids[i % len(amss_ids)])
        exp = base_expected(d)
        exp.update({
            "settlement": {"type": "Colonia", "name": "Las Flores"},
            "streets": [{"type": stype, "name": name, "cardinal": card, "kilometer": None}],
            "streetCount": 1,
            "unit": {"type": "Casa", "value": f"{10 + i}"},
            "areaType": "urban",
        })
        amss.append(case(f"amss-edge-{i + 1:03d}", f"Colonia Las Flores, {text}, Casa #{10 + i}, {territory_text(d)}", exp))

    intersections = [
        ("Calle El Mirador", "esq.", "Avenida El Espino"),
        ("Avenida Independencia", "y", "Calle Circunvalación"),
        ("Bulevar Los Próceres", "esquina", "Calle La Mascota"),
        ("79 Av. Nte.", "y", "9a Calle Pte."),
        ("Avenida 1ª Norte", "e", "Calle 4ª Oriente"),
        ("Prolongación Masferrer Norte", "esq.", "Bulevar Merliot"),
        ("Calle El Mirador", "esq.", "El Espino"),
        ("Avenida Independencia", "y", "Circunvalación"),
    ]
    for j, (s1, conn, s2) in enumerate(intersections):
        i = 10 + j
        d = by_id(amss_ids[i % len(amss_ids)])
        exp = base_expected(d)
        exp.update({"streetCount": 2, "unit": {"type": "Casa", "value": f"{20 + j}"}})
        amss.append(case(f"amss-edge-{i + 1:03d}", f"{s1} {conn} {s2}, #{20 + j}, {territory_text(d)}", exp))

    stage_cases = [
        ("Colonia Escalón, Etapa IV", "Etapa 4", {"type": "Colonia", "name": "Escalón"}),
        ("Urbanización Las Palmas, Fase 2", "Etapa 2", {"type": "Urbanización", "name": "Las Palmas"}),
        ("Residencial Los Sueños, II Etapa", "Etapa 2", {"type": "Residencial", "name": "Los Sueños"}),
        ("Colonia Las Flores, 3ra Etapa", "Etapa 3", {"type": "Colonia", "name": "Las Flores"}),
        ("Colonia Escalón, Residencial Las Palmas", None, {"type": "Colonia", "name": "Escalón"}),
        ("Residencial Los Sueños, Condominio El Roble", None, {"type": "Residencial", "name": "Los Sueños"}),
        ("Lotificación Las Palmeras, Etapa I", "Etapa 1", {"type": "Lotificación", "name": "Las Palmeras"}),
        ("Barrio San José, Fase 3", "Etapa 3", {"type": "Barrio", "name": "San José"}),
    ]
    for j, (text, stage, settlement) in enumerate(stage_cases):
        i = 18 + j
        d = by_id(amss_ids[i % len(amss_ids)])
        exp = base_expected(d)
        exp["settlement"] = settlement
        if stage:
            exp["stage"] = stage
        if j in (4, 5):
            exp["subSettlement"] = {"type": "Residencial" if j == 4 else "Condominio", "name": "Las Palmas" if j == 4 else "El Roble"}
        exp["areaType"] = "urban"
        amss.append(case(f"amss-edge-{i + 1:03d}", f"{text}, Casa #{30 + j}, {territory_text(d)}", exp))

    poly_cases = [
        ("Polígono A-2", "Polígono A-2"), ("Bl. 5", "Block 5"), ("Blk D", "Block D"),
        ("Mz. B", "Manzana B"), ("Grupo 12", "Grupo 12"), ("Zona 4", "Zona 4"),
        ("Pje #3 Norte", None), ("Sda. 12", None), ("Callejón El Amate", None),
    ]
    for j, (text, polygon) in enumerate(poly_cases):
        i = 26 + j
        d = by_id(amss_ids[i % len(amss_ids)])
        exp = base_expected(d)
        if polygon:
            exp["polygon"] = polygon
        else:
            ptype, pval = [("Pasaje", "3 Norte"), ("Senda", "12"), ("Callejón", "El Amate")][j - 6]
            exp["passage"] = {"type": ptype, "value": pval}
        exp["unit"] = {"type": "Casa", "value": f"{40 + j}"}
        amss.append(case(f"amss-edge-{i + 1:03d}", f"{text}, Casa #{40 + j}, {territory_text(d)}", exp))

    unit_cases = [
        ("C. 14B", {"type": "Casa", "value": "14-B"}),
        ("No. 5", {"type": "Casa", "value": "5"}),
        ("N° 12", {"type": "Casa", "value": "12"}),
        ("Apt 4B", {"type": "Apartamento", "value": "4-B"}),
        ("Apto. 204, Planta Baja", {"type": "Apartamento", "value": "204", "level": "Planta Baja"}),
        ("Bodega 2", {"type": "Bodega", "value": "2"}),
        ("Oficina 3-B", {"type": "Oficina", "value": "3-B"}),
        ("Lote 8", {"type": "Lote", "value": "8"}),
        ("Local 3-B", {"type": "Local", "value": "3-B"}),
    ]
    for j, (text, unit) in enumerate(unit_cases):
        i = 35 + j
        d = by_id(amss_ids[i % len(amss_ids)])
        exp = base_expected(d)
        exp["unit"] = unit
        amss.append(case(f"amss-edge-{i + 1:03d}", f"Colonia Centro, {text}, {territory_text(d)}", exp))

    refs = [
        "frente al parque", "contiguo al mercado", "a la par de la iglesia",
        "al costado norte de la plaza", "antes de llegar a la esquina",
        "a media cuadra de la farmacia", "por el callejón", "cerca de la escuela",
        "esquina opuesta a la farmacia",
    ]
    for j, ref in enumerate(refs):
        i = 44 + j
        d = by_id(amss_ids[i % len(amss_ids)])
        exp = base_expected(d)
        exp.update({"settlement": {"type": "Colonia", "name": "Centro"}, "unit": {"type": "Casa", "value": f"{50 + j}"}, "reference": ref})
        amss.append(case(f"amss-edge-{i + 1:03d}", f"Colonia Centro, Casa #{50 + j}, {ref}, {territory_text(d)}", exp))

    # ---------------- Interior (oriente + occidente): 37 casos borde ----------------
    interior = out["urban-interior.json"]
    oriente = [
        "san-miguel/san-miguel", "morazan/san-francisco-gotera", "la-union/santa-rosa-de-lima",
        "la-union/la-union", "usulutan/usulutan", "usulutan/jiquilisco",
        "usulutan/santiago-de-maria", "san-miguel/chinameca", "morazan/jocoro", "morazan/perquin",
        "morazan/osicala", "la-union/pasaquina",
    ]
    occidente = [
        "ahuachapan/ahuachapan", "ahuachapan/atiquizaya", "ahuachapan/tacuba",
        "santa-ana/santa-ana", "santa-ana/chalchuapa", "santa-ana/metapan",
        "santa-ana/coatepeque", "sonsonate/sonsonate", "sonsonate/acajutla",
        "sonsonate/izalco", "sonsonate/juayua", "sonsonate/armenia",
    ]
    for j, did in enumerate(oriente + occidente):
        d = by_id(did)
        exp = base_expected(d)
        settlement = ("Colonia", "Las Flores") if j % 3 == 0 else ("Residencial", "Los Sueños") if j % 3 == 1 else ("Barrio", "El Carmen")
        exp.update({
            "settlement": {"type": settlement[0], "name": settlement[1]},
            "unit": {"type": "Casa", "value": f"{60 + j}"},
            "areaType": "urban",
        })
        variant = j % 4
        if variant == 0:
            inp = f"{settlement[0]} {settlement[1]}, Avenida Central, Casa #{60 + j}, {territory_text(d)}"
            exp["streets"] = [{"type": "Avenida", "name": "Central", "cardinal": None, "kilometer": None}]
            exp["streetCount"] = 1
        elif variant == 1:
            inp = f"{settlement[0]} {settlement[1]}, Pol. B, Casa #{60 + j}, {territory_text(d)}"
            exp["polygon"] = "Polígono B"
        elif variant == 2:
            inp = f"{settlement[0]} {settlement[1]}, Pje. Las Brisas, Local {3 + j}, {territory_text(d)}"
            exp["passage"] = {"type": "Pasaje", "value": "Las Brisas"}
            exp["unit"] = {"type": "Local", "value": str(3 + j)}
        else:
            inp = f"{settlement[0]} {settlement[1]}, Casa #{60 + j}, frente a la plaza, {territory_text(d)}"
            exp["reference"] = "frente a la plaza"
        interior.append(case(f"interior-edge-{j + 1:03d}", inp, exp))

    muni_only = [
        "morazan/morazan-sur", "san-miguel/san-miguel-centro", "santa-ana/santa-ana-oeste",
        "usulutan/usulutan-este", "la-union/la-union-norte", "ahuachapan/ahuachapan-norte",
        "sonsonate/sonsonate-centro",
    ]
    import re as _re, unicodedata as _u
    def _slug(v):
        v = "".join(c for c in _u.normalize("NFD", v) if _u.category(c) != "Mn")
        return _re.sub(r"[^a-z0-9]+", "-", v.lower()).strip("-")
    muni_lookup = {
        f"{_slug(dept['name'])}/{_slug(muni['name'])}": (dept, muni)
        for dept in departments for muni in dept["municipalities"]
    }
    for j, mid in enumerate(muni_only):
        dept, muni = muni_lookup[mid]
        exp = {
            "departmentCode": dept["code"],
            "municipalityCode": muni["code"],
            "ambiguous": False,
        }
        interior.append(case(f"interior-edge-{25 + j:03d}", f"Colonia Centro, Casa #{80 + j}, {muni['name']}, {dept['name']}", exp))

    alias_cases = [
        ("Calle Los Próceres, Gotera, Morazán", "morazan/san-francisco-gotera", "alias"),
        ("Calle Principal, Cojute, Cuscatlán", "cuscatlan/cojutepeque", "alias"),
        ("Bulevar Los Próceres, Zaca, La Paz", "la-paz/zacatecoluca", "alias"),
        ("Avenida Independencia, Sta. Ana, S.A.", "santa-ana/santa-ana", "alias"),
        ("Colonia Centro, Casa #91, Santa Ana, S.A.", "santa-ana/santa-ana", "exact"),
        ("Colonia Centro, Casa #92, San Miguel, S.M.", "san-miguel/san-miguel", "exact"),
    ]
    for j, (inp, did, mtype) in enumerate(alias_cases):
        d = by_id(did)
        exp = base_expected(d, mtype)
        interior.append(case(f"interior-edge-{32 + j:03d}", inp, exp))

    # ---------------- Rural: 30 casos borde ----------------
    rural = out["rural-cantones.json"]
    rural_ids = [
        "chalatenango/chalatenango", "cabanas/sensuntepeque", "chalatenango/tejutla",
        "cabanas/ilobasco", "cuscatlan/suchitoto", "cuscatlan/cojutepeque",
        "morazan/san-francisco-gotera", "morazan/perquin", "morazan/jocoro",
        "la-paz/zacatecoluca", "la-paz/olocuilta", "santa-ana/metapan",
        "santa-ana/chalchuapa", "usulutan/santiago-de-maria", "san-miguel/ciudad-barrios",
        "la-union/santa-rosa-de-lima", "la-libertad/san-juan-opico", "ahuachapan/atiquizaya",
        "sonsonate/juayua", "san-vicente/tecoluca", "chalatenango/la-palma",
        "morazan/arambala", "cabanas/cinquera", "la-paz/san-pedro-masahuat",
        "santa-ana/texistepeque", "san-miguel/sesori", "usulutan/berlin",
        "la-union/intipuca", "cuscatlan/tenancingo", "chalatenango/concepcion-quezaltepeque",
    ]
    cantons = ["El Amate", "La Bolsa", "Los Pinos", "El Cedral", "San Juan", "Las Lomas", "El Carrizal", "La Paz"]
    caserios = ["Los Ranchos", "La Laguna", "El Roble", "Las Delicias", "El Mango", "La Ceiba", "Los Laureles"]
    roads = [
        ("Carretera", "Troncal del Norte", "Troncal", "Norte", "12.5"),
        ("Carretera", "Panamericana", "Panamericana", None, "14.5"),
        ("Carretera", "al Puerto de La Libertad", "Puerto de la Libertad", None, "18"),
        ("Carretera", "Ruta Militar", "Ruta Militar", None, "152"),
        ("Desvío", "a Suchitoto", "A Suchitoto", None, None),
        ("Carretera", "Comalapa", "Comalapa", None, "24"),
    ]
    for j, did in enumerate(rural_ids):
        d = by_id(did)
        exp = base_expected(d)
        exp["areaType"] = "rural"
        road = roads[j % len(roads)]
        road_text = f"{road[0]} {road[1]}" + (f" Km {road[4]}" if road[4] else "")
        road_expect = {"type": road[0], "name": road[2], "cardinal": road[3], "kilometer": road[4]}
        variant = j % 5
        if variant == 0:
            c, ca = cantons[j % len(cantons)], caserios[(j * 3) % len(caserios)]
            inp = f"Cantón {c}, Caserío {ca}, {road_text}, {territory_text(d)}"
            exp["settlement"] = {"type": "Cantón", "name": c}
            exp["subSettlement"] = {"type": "Caserío", "name": ca}
            exp["streets"] = [road_expect]
            exp["streetCount"] = 1
            if road[4]:
                exp["kilometer"] = road[4]
        elif variant == 1:
            inp = f"Finca El Cedral, {road_text}, {territory_text(d)}"
            exp["settlement"] = {"type": "Finca", "name": "El Cedral"}
            exp["streets"] = [road_expect]
            exp["streetCount"] = 1
            if road[4]:
                exp["kilometer"] = road[4]
        elif variant == 2:
            ca = caserios[j % len(caserios)]
            inp = f"Caserío {ca}, Senda {2 + j % 9}, Casa #{3 + j}, {territory_text(d)}"
            exp["settlement"] = {"type": "Caserío", "name": ca}
            exp["passage"] = {"type": "Senda", "value": str(2 + j % 9)}
            exp["unit"] = {"type": "Casa", "value": str(3 + j)}
        elif variant == 3:
            c = cantons[j % len(cantons)]
            safe_road = roads[(j + 1) % len(roads)] if road[0] == "Desvío" else road
            safe_text = f"{safe_road[0]} {safe_road[1]}" + (f" Km {safe_road[4]}" if safe_road[4] else "")
            inp = f"CANTON {c.upper()} CASA #{7 + j} {safe_text.upper()} {territory_text(d).upper()}"
            road_expect = {"type": safe_road[0], "name": safe_road[2], "cardinal": safe_road[3], "kilometer": safe_road[4]}
            road = safe_road
            exp["settlement"] = {"type": "Cantón", "name": c}
            exp["unit"] = {"type": "Casa", "value": str(7 + j)}
            exp["streets"] = [road_expect]
            exp["streetCount"] = 1
            if road[4]:
                exp["kilometer"] = road[4]
        else:
            c = cantons[j % len(cantons)]
            inp = f"Cantón {c}, {road_text}, frente a la escuela rural, {territory_text(d)}"
            exp["settlement"] = {"type": "Cantón", "name": c}
            exp["streets"] = [road_expect]
            exp["streetCount"] = 1
            exp["reference"] = "frente a la escuela rural"
            if road[4]:
                exp["kilometer"] = road[4]
        rural.append(case(f"rural-edge-{j + 1:03d}", inp, exp))

    # ---------------- Messy: 15 casos borde ----------------
    messy = out["messy-realworld.json"]
    messy_ids = [
        "san-salvador/san-salvador", "san-salvador/ilopango", "san-salvador/soyapango",
        "san-salvador/mejicanos", "la-libertad/santa-tecla", "la-libertad/antiguo-cuscatlan",
        "morazan/san-francisco-gotera", "cuscatlan/cojutepeque", "la-paz/zacatecoluca",
        "cabanas/sensuntepeque", "san-miguel/san-miguel", "santa-ana/santa-ana",
        "sonsonate/sonsonate", "usulutan/usulutan", "la-union/la-union",
    ]
    for j, did in enumerate(messy_ids):
        d = by_id(did)
        exp = base_expected(d, "exact")
        variant = j % 5
        if variant == 0:
            inp = f"Hola, la dirección es: Colonia Las Flores, Casa 14b, {territory_text(d)} 😀"
            exp.update({"settlement": {"type": "Colonia", "name": "Las Flores"}, "unit": {"type": "Casa", "value": "14-B"}})
        elif variant == 1:
            typo = {"san-salvador/ilopango": "Ilopangoo", "san-salvador/soyapango": "Soyapangoo", "san-salvador/mejicanos": "Mejicanoss"}.get(did)
            if typo:
                inp = f"Colonia Centro, Casa #{10 + j}, {typo}, {d['deptName']}"
                exp.update({"matchType": "fuzzy", "settlement": {"type": "Colonia", "name": "Centro"}, "unit": {"type": "Casa", "value": str(10 + j)}})
            else:
                inp = f"Colonia Centro; Pol. G; Casa #{10 + j}; {territory_text(d)}"
                exp.update({"polygon": "Polígono G", "unit": {"type": "Casa", "value": str(10 + j)}})
        elif variant == 2:
            sample_cp = {"morazan/san-francisco-gotera": "3201", "la-libertad/santa-tecla": "1501"}.get(did, "1101")
            inp = f"CP {sample_cp}, Casa #{12 + j}, {territory_text(d)}"
            exp["unit"] = {"type": "Casa", "value": str(12 + j)}
        elif variant == 3:
            inp = f"COLONIA LAS FLORES|CASA #{14 + j}|{territory_text(d).upper()}"
            exp.update({"settlement": {"type": "Colonia", "name": "Las Flores"}, "unit": {"type": "Casa", "value": str(14 + j)}})
        else:
            ref = "frente a la iglesia parroquial del centro " * 8
            inp = f"Colonia Las Flores, Casa #{16 + j}, {ref}, {territory_text(d)}"
            exp.update({"settlement": {"type": "Colonia", "name": "Las Flores"}, "unit": {"type": "Casa", "value": str(16 + j)}, "warning": "COMPLEMENT_TRUNCATED"})
        messy.append(case(f"messy-edge-{j + 1:03d}", inp, exp))

    # ---------------- Homónimos y conflictos: 15 casos borde ----------------
    homo = out["ambiguous-homonyms.json"]
    hom_cases = [
        ("El Rosario", {"ambiguous": True, "mhDte": None, "maxConfidence": 0.65, "candidateCount": 3, "warning": "TERRITORY_AMBIGUOUS"}, None),
        ("San Isidro", {"ambiguous": True, "mhDte": None, "maxConfidence": 0.65, "candidateCount": 2, "warning": "TERRITORY_AMBIGUOUS"}, None),
        ("Guadalupe", base_expected(by_id("san-vicente/guadalupe")), None),
        ("San Rafael", base_expected(by_id("chalatenango/san-rafael")), None),
        ("El Rosario, Cuscatlán", base_expected(by_id("cuscatlan/el-rosario")), None),
        ("El Rosario", base_expected(by_id("morazan/el-rosario")), {"defaultDepartment": "Morazán"}),
        ("San Isidro", base_expected(by_id("cabanas/san-isidro")), {"defaultDepartment": "Cabañas"}),
        ("Santa Tecla, San Salvador", {"ambiguous": False, "mhDte": None, "warning": "CONFLICTING_DEPARTMENT_AND_DISTRICT"}, None),
        ("Ilopango, La Libertad", {"ambiguous": False, "mhDte": None, "warning": "CONFLICTING_DEPARTMENT_AND_DISTRICT"}, None),
        ("San José", base_expected(by_id("la-union/san-jose-la-fuente"), "alias"), None),
        ("San Antonio", {"mhDte": None, "warning": "TERRITORY_NOT_FOUND"}, None),
        ("San Francisco", {"mhDte": None, "warning": "TERRITORY_NOT_FOUND"}, None),
        ("Mercedes", {"mhDte": None, "warning": "TERRITORY_NOT_FOUND"}, None),
        ("Calle San Antonio Abad, Colonia Santa Lucía, Avenida Cuscatlán, San Salvador", base_expected(by_id("san-salvador/san-salvador")), None),
        ("Carretera Comalapa, Finca San Rafael, Suchitoto, Cuscatlán", base_expected(by_id("cuscatlan/suchitoto")), None),
    ]
    for j, (inp, exp, opts) in enumerate(hom_cases):
        homo.append(case(f"hom-edge-{j + 1:03d}", inp, exp, opts))

    return out
