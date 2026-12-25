#!/usr/bin/env python3
"""Extrae los catálogos CAT-008, CAT-012 y CAT-013 del xlsx oficial del MH.

Herramienta de un solo uso (solo biblioteca estándar de Python) para regenerar
los JSON crudos de `data/raw/` a partir del archivo oficial vendorizado en
`data/raw/sources/mh-catalogo-v1.1.xlsx`.

Uso:
    python3 scripts/extract-mh-catalog.py
"""

from __future__ import annotations

import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
XLSX = ROOT / "data" / "raw" / "sources" / "mh-catalogo-v1.1.xlsx"
OUT_DIR = ROOT / "data" / "raw"
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"

SOURCE_URL = (
    "https://factura.gob.sv/download/"
    "catalogo-actualizado-del-sistema-de-facturacion-version-1-2/?wpdmdl=5353"
)
RETRIEVED_AT = "2026-12-24"

TARGETS = {
    "CAT-008 Distrito": {
        "file": "mh-cat-008-distritos.json",
        "catalog": "CAT-008",
        "name": "Distrito",
        "id": "distrito",
    },
    "CAT-012 Departamento": {
        "file": "mh-cat-012-departamentos.json",
        "catalog": "CAT-012",
        "name": "Departamento",
        "id": "departamento",
    },
    "CAT-013 Municipio": {
        "file": "mh-cat-013-municipios.json",
        "catalog": "CAT-013",
        "name": "Municipio",
        "id": "municipio",
    },
}


def col_index(ref: str) -> int:
    letters = re.match(r"([A-Z]+)", ref).group(1)
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n


def read_rows(xlsx: Path) -> list[list[str]]:
    with zipfile.ZipFile(xlsx) as z:
        shared = [
            "".join(t.text or "" for t in si.iter(NS + "t"))
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall(NS + "si")
        ]
        sheet = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        rows: list[list[str]] = []
        for row in sheet.find(NS + "sheetData").findall(NS + "row"):
            values: dict[int, str] = {}
            for cell in row.findall(NS + "c"):
                v = cell.find(NS + "v")
                text = ""
                if v is not None:
                    text = v.text or ""
                    if cell.attrib.get("t") == "s":
                        text = shared[int(text)]
                values[col_index(cell.attrib["r"])] = text
            if values:
                rows.append([values.get(i, "") for i in range(1, max(values) + 1)])
    return rows


def parse_blocks(rows: list[list[str]]) -> tuple[str, dict[str, list[dict[str, str]]]]:
    version = ""
    blocks: dict[str, list[dict[str, str]]] = {}
    i = 0
    while i < len(rows):
        first = rows[i][0].strip() if rows[i] else ""
        if not version:
            m = re.search(r"V\s*(\d+(?:\.\d+)+)", first)
            if m and "CATÁLOGOS" in first.upper():
                version = m.group(1)
        if re.match(r"^CAT-\d+", first):
            title = first
            j = i + 1
            while j < len(rows) and (rows[j][0].strip() if rows[j] else "") != "Código":
                j += 1
            k = j + 1
            entries: list[dict[str, str]] = []
            while k < len(rows):
                row = rows[k]
                cell = row[0].strip() if row else ""
                if not cell or re.match(r"^CAT-\d+", cell):
                    break
                entries.append(
                    {"code": cell, "name": row[1].strip() if len(row) > 1 else ""}
                )
                k += 1
            blocks[title] = entries
            i = k
        else:
            i += 1
    return version, blocks


def main() -> int:
    if not XLSX.exists():
        print(f"No existe {XLSX}", file=sys.stderr)
        return 1
    version, blocks = parse_blocks(read_rows(XLSX))
    if not version:
        print("No se pudo leer la versión del catálogo en el xlsx", file=sys.stderr)
        return 1
    for title, meta in TARGETS.items():
        if title not in blocks:
            print(f"Bloque no encontrado: {title}", file=sys.stderr)
            return 1
        payload = {
            "catalog": meta["catalog"],
            "name": meta["name"],
            "id": meta["id"],
            "version": version,
            "sourceFile": "sources/mh-catalogo-v1.1.xlsx",
            "sourceUrl": SOURCE_URL,
            "retrievedAt": RETRIEVED_AT,
            "note": (
                "Extraído mecánicamente de la hoja Hoja1 del xlsx oficial del MH. "
                "Incluye la fila especial 00 (Otro / Para extranjeros)."
            ),
            "entries": blocks[title],
        }
        out = OUT_DIR / meta["file"]
        out.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        print(f"escrito {out.relative_to(ROOT)} ({len(blocks[title])} filas)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
