# Fuentes del catálogo territorial (`data/raw`)

Fecha de descarga y verificación: **2026-12-24**.

Regla de integridad: ningún código numérico de `CAT-008`, `CAT-012` ni `CAT-013` se escribe a mano en la lógica. Todos provienen de los archivos oficiales vendorizados en `data/raw/sources/` y se validan en `scripts/build-catalog.ts`.

---

## 1. Catálogos DTE del Ministerio de Hacienda (fuente oficial)

| Campo | Valor |
|---|---|
| Archivo vendorizado | `data/raw/sources/mh-catalogo-v1.1.xlsx` |
| Tamaño | 92,223 bytes |
| SHA-256 | `e86d7edc503d876564cd2bf9b251fb100f838199330c0c513048f4075669b2c6` |
| Título interno | `CATÁLOGOS - FACTURACIÓN ELECTRÓNICA - V 1.1` |
| Metadatos del libro | creado 2025-10-08; modificado 2026-06-29 |
| URL de descarga | `https://factura.gob.sv/download/catalogo-actualizado-del-sistema-de-facturacion-version-1-2/?wpdmdl=5353` |
| Página de origen | `https://factura.gob.sv/informacion-tecnica-y-funcional/` (entrada «3. Catálogos – Facturación Electrónica») |
| Fecha de descarga | 2026-12-24 |

Bloques utilizados de la hoja `Hoja1` (se conserva la fila especial `00 Otro (Para extranjeros)`):

| Catálogo | Filas totales | Filas útiles | JSON crudo |
|---|---:|---:|---|
| `CAT-008 Distrito` | 263 | 262 distritos | `mh-cat-008-distritos.json` |
| `CAT-012 Departamento` | 15 | 14 departamentos | `mh-cat-012-departamentos.json` |
| `CAT-013 Municipio` | 45 | 44 municipios | `mh-cat-013-municipios.json` |

Hallazgos relevantes del archivo oficial:

- **Los códigos `CAT-013` son por departamento, no globales.** El mismo código (`13`, `14`, `17`, `20`, `23`, `24`, `25`…) aparece en varios departamentos. La unicidad solo se cumple dentro de `(departamento, municipio)`.
- Los códigos `CAT-013` de cada departamento son contiguos y empiezan a continuación del último código legado de ese departamento (p. ej. Morazán: 26 distritos legados `01..26`; municipios vigentes `27` y `28`).
- Los nombres de `CAT-008` están **abreviados** en el xlsx (p. ej. `SAN FCO GOTERA`, `STA ROSA GUACHI`, `SN J VILLANUEVA`). Los nombres completos oficiales se toman de la ley (fuente 2) y la abreviatura se conserva en `cat008Name`.
- El xlsx no contiene la relación distrito → municipio de 44; esa relación se toma de la ley (fuente 2) y se cruza contra los códigos oficiales.

### Deriva de versión detectada (importante para `CHANGELOG`)

Se comparó la copia archivada el 2025-11-11 en Wayback Machine
(`https://web.archive.org/web/20251111114139id_/https://factura.gob.sv/download/catalogo-actualizado-del-sistema-de-facturacion-version-1-2/?wpdmdl=5353&refresh=68e913b241f0e1760105394`,
SHA-256 `38054132b39c7f95ec979b17492e80abe631ae2c4a3b53838abd5a26c98929e0`, metadatos: modificado 2025-10-13) contra la versión vigente descargada el 2026-12-24:

- La copia archivada **no tenía `CAT-008 Distrito`**.
- En `CAT-013`, la copia archivada traía `10 = CABAÑAS OESTE`, `11 = CABAÑAS ESTE`; la versión vigente trae `10 = CABAÑAS ESTE`, `11 = CABAÑAS OESTE`.
- `CAT-012` no cambió.

Conclusión: los códigos `CAT-013` pueden cambiar entre revisiones del catálogo. El proyecto fija como fuente la versión `1.1` (modificada 2026-06-29) y debe registrar esta deriva en `CHANGELOG.md` y en `CATALOG_METADATA`.

---

## 2. Ley Especial para la Reestructuración Municipal (fuente oficial)

| Campo | Valor |
|---|---|
| Archivo vendorizado | `data/raw/sources/ley-reestructuracion-municipal-dl762.pdf` |
| Norma | Decreto Legislativo No. 762 — Ley Especial para la Reestructuración Municipal |
| Publicación | Diario Oficial N° 110, Tomo N° 439, 14 de junio de 2023 |
| Vigencia de la reestructuración | 1 de mayo de 2024 (Arts. 3, 5 y 14) |
| Tamaño / páginas | 2,126,486 bytes / 19 páginas |
| SHA-256 | `977c02c1050b048640f08fd346cda294eca7f4def6596530ae0e8ca1b68ca425` |
| URL | `https://www.asamblea.gob.sv/sites/default/files/documents/decretos/4194112C-1F6E-4E24-808E-9854A3D081AD.pdf` |
| Fecha de descarga | 2026-12-24 |

El Art. 1 contiene la distribución completa `departamento → municipio (44) → distrito (262)` y la cabecera departamental de cada departamento. De ahí se extrajo `reestructuracion-44-262.json` (nombres completos, agrupación y capitales).

---

## 3. JSON Schemas oficiales de DTE (fuente oficial, hallazgo de contrato)

| Campo | Valor |
|---|---|
| Archivo vendorizado | `data/raw/sources/svfe-json-schemas-2026-07.zip` |
| Tamaño | 39,666 bytes |
| SHA-256 | `8587a7d679b22f875d1fb37be7a218c6b9ca499caa80a646e6894a4d6116ab64` |
| URL de descarga | `https://factura.gob.sv/download/3-json-schemas-anexo-al-manual-tecnico-para-la-integracion-tecnologica-del-sistema-de-transmision-contiene-los-json-schemas-por-cada-tipo-de-dte-y-cada-tipo-de-evento-para-su-desarrollo-informatic/?wpdmdl=4399` |
| Fecha de descarga | 2026-12-24 |

**Origen oficial confirmado de `CAT-008` y del campo `distrito`:**

1. **`CAT-008 Distrito`** aparece como bloque oficial en el xlsx del MH (`mh-catalogo-v1.1.xlsx`, fila 56 de `Hoja1`, "CAT-008 Distrito", 262 distritos + fila `00`), descargado de `https://factura.gob.sv/download/catalogo-actualizado-del-sistema-de-facturacion-version-1-2/?wpdmdl=5353` (página `https://factura.gob.sv/informacion-tecnica-y-funcional/`).
2. **El campo `distrito` dentro de `direccion`** aparece en los JSON Schema oficiales del MH, por ejemplo:
   * `svfe-json-schemas/v2/fe-f-v2.json`, líneas 198–213 (`properties.emisor.properties.direccion`): `required: ["departamento", "municipio", "distrito", "complemento"]`, `additionalProperties: false`.
   * `svfe-json-schemas/v4/fe-ccf-v4.json`, líneas 197–212 (`properties.emisor.properties.direccion`): iguales restricciones.
   * Lo mismo en los 11 esquemas con bloque `direccion` (`fe-f-v2`, `fe-fse-v2`, `fe-cd-v2`, `fe-cl-v2`, `fe-cr-v2`, `fe-dcl-v2`, `fe-fex-v3`, `fe-ccf-v4`, `fe-nc-v4`, `fe-nd-v4`, `fe-nr-v4`).
   * Descarga: `https://factura.gob.sv/download/3-json-schemas-anexo-al-manual-tecnico-para-la-integracion-tecnologica-del-sistema-de-transmision-contiene-los-json-schemas-por-cada-tipo-de-dte-y-cada-tipo-de-evento-para-su-desarrollo-informatic/?wpdmdl=4399` (página `https://factura.gob.sv/informacion-tecnica-y-funcional/`).

**Decisión de contrato:** dado que `direccion` declara `additionalProperties: false`, **no se agrega `distrito` por defecto a `MhDteAddress`** para no romper integraciones que validan contra esquemas de 3 campos. El distrito ya está disponible en `territory.district`. El soporte de `distrito` se habilitará de forma explícita y opt-in por versión de esquema.

---

## 4. Códigos postales (`postalCode: null` en `v0.1.0`)

- El sitio oficial de Correos de El Salvador (`https://www.correos.gob.sv/`) responde `403` con challenge de Cloudflare; su API histórica (`https://www.correos.gob.sv:7200/api/v1/codigos-postales`) está fuera de línea y no existe copia en Wayback Machine; la página `/codigos-postales` devuelve 404 desde 2024. No se encontró un listado oficial descargable accesible.
- Decisión para `v0.1.0`: **no se incluye ninguna tabla de códigos postales** (se eliminó el dataset espejo no verificado), `CATALOG_METADATA.postalCodesIncluded === false` y `postalCode` es siempre `null`. El parser tolera y consume tokens `CP 3201` / `3201` presentes en el texto de entrada sin resolverlos ni inventar códigos.
- La validación de los 262 códigos contra la nomenclatura oficial de Correos queda prevista para `v0.2.0`; hasta entonces no se emite ningún CP. Cualquier aporte de la tabla oficial puede enviarse siguiendo `CONTRIBUTING.md`.

---

## 5. Alias coloquiales (curaduría propia)

`data/raw/aliases-coloquiales.json` contiene una curaduría inicial tomada de la especificación (§5) y de las abreviaturas oficiales del `CAT-008`. Los términos ambiguos se marcan con `requiresContext: true` (p. ej. `antiguo`). La ampliación por zona (occidente, centro, paracentral, oriente) queda para la Fase 2.

---

## 6. Resultado de la verificación (Fase 0)

Ejecutada por `scripts/build-catalog.ts` sobre los JSON crudos:

- `CAT-012`: 14 departamentos (`01..14`) + `00`; códigos y nombres únicos.
- `CAT-013`: 44 municipios + `00`; cada uno pertenece a un único departamento; códigos contiguos desde `legado + 1`; sin colisiones dentro del departamento.
- `CAT-008`: 262 distritos + `00`; códigos `01..N` por departamento; cada distrito se resuelve a un nombre completo de la ley y aparece exactamente una vez.
- `reestructuracion-44-262.json`: 14 / 44 / 262; los 262 distritos cruzan 1:1 con `CAT-008` y los 44 municipios cruzan 1:1 con `CAT-013` (en el mismo orden por departamento).
- Capitales departamentales: los 14 distritos marcados `isDepartmentCapital` pertenecen al municipio indicado como `CABECERA DEPARTAMENTAL` en la ley.
- Códigos postales: `postalCode: null` para los 262 distritos en `v0.1.0` (`postalCodesIncluded: false`); pendiente de tabla oficial de Correos para `v0.2.0`.

**Estado:** catálogo MH sellado con fuentes oficiales. Sin códigos postales en `v0.1.0`.
