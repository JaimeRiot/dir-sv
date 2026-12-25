# Contribuir a dir-sv

Gracias por querer mejorar `dir-sv`. Este proyecto mapea direcciones salvadoreñas al catálogo oficial del Ministerio de Hacienda (14 departamentos / 44 municipios / 262 distritos, Decreto Legislativo No. 762). Toda ayuda que acerque el parser a las direcciones reales del país es bienvenida.

## Formas de contribuir

### 1. Reportar un caso borde (anonimizado)

Las direcciones reales son la mejor fuente de verdad. Si el parser falla con una dirección que viste en la vida real, compártela **anonimizada** y como caso de prueba.

**Reglas de privacidad (obligatorias):** no incluyas datos personales. El test `fixtures-privacy.test.ts` rechaza automáticamente:
- teléfonos salvadoreños (`+503 7123-4567`, `2234 5678`),
- DUI (`01234567-8`),
- correos electrónicos,
- handles (`@usuario`).

Además, elimina nombres de personas, números de casa reales que identifiquen a alguien y cualquier referencia a un inmueble concreto. Cambia los números por valores genéricos (`Casa #12`, `Lote 4`) y conserva solo lo que importa al parser: tipo de asentamiento, vía, número, cardinal, etapa, polígono, referencias y territorio.

**Plantilla de caso borde (JSON):**

```json
{
  "id": "reporte-<depto>-<n>",
  "input": "<dirección anonimizada tal como se escribe en la calle>",
  "expected": {
    "departmentCode": "06",
    "municipalityCode": "23",
    "districtCode": "14",
    "ambiguous": false,
    "settlement": { "type": "Colonia", "name": "Escalón" },
    "streets": [{ "type": "Calle", "name": "El Mirador", "cardinal": null }],
    "unit": { "type": "Casa", "value": "12" }
  },
  "options": { "defaultDepartment": "San Salvador" },
  "notes": "Por qué el resultado actual es incorrecto y cuál debería ser."
}
```

- `expected` es un **subconjunto**: solo se evalúan los campos que declares (misma semántica que `fixtures/golden.test.ts`).
- Indica los códigos con el catálogo MH V 1.1 (`departmentCode`, `municipalityCode`, `districtCode` = `legacyMhCode` de CAT-008).
- Si el caso es ambiguo por homonimia, usa `"ambiguous": true` o `"options": { "defaultDepartment": "..." }` en lugar de forzar un distrito.
- Si el caso es de un asentamiento sin nomenclatura oficial, documenta el valor de `areaType` (`urban` / `rural`) y los componentes esperados.

**Dónde va:**
- Casos sueltos → abre un issue con la etiqueta `edge-case` usando la plantilla anterior.
- Si quieres añadirlo al dataset de oro → agrega el caso a `scripts/fixtures_extra.py` (o al generador correspondiente) y documento; luego ejecuta `python3 scripts/generate-fixtures.py` y `pnpm report:accuracy`.

Antes de enviar un PR verifica:

```bash
pnpm install
pnpm test            # incluye fixtures-privacy.test.ts
pnpm report:accuracy # no debe romper los gates §9
```

### 2. Aportar validación oficial de códigos postales (v0.2.0)

En `v0.1.0` los códigos postales se emiten como `null` (`CATALOG_METADATA.postalCodesIncluded === false`) porque la tabla espejo no era una fuente oficial. Para habilitarlos en `v0.2.0` necesitamos la **nomenclatura oficial de Correos de El Salvador** (4 dígitos, p. ej. `3201`, `1101`; el padding a 5 dígitos de mirrors externos no cuenta).

Qué aportar:
- Fuente oficial citable: publicación, PDF, resolución o tabla de Correos de El Salvador con su URL/fecha de recuperación.
- La tabla completa de los 262 distritos → código postal, o el subconjunto que puedas verificar.
- Evidencia de la correspondencia (captura, documento, número de página).

Con eso se actualiza `data/raw/` y `scripts/build-catalog.ts` (que hoy produce `postalCode: null`), se marca `postalCodesIncluded: true` y se sube la versión del catálogo. Hasta entonces, cualquier PR que introduzca códigos no oficiales será rechazado.

### 3. Mejorar el parser o las pruebas

- Un cambio de parser debe venir con al menos un caso de prueba en `packages/core/tests/` o un fixture nuevo.
- Evita sobreajustar al dataset: explica en la descripción por qué la regla es general y no específica de una sola dirección.
- Respeta la determinización: sin `localeCompare` ni orden dependiente del entorno en la resolución de candidatos.

## Entorno

- Node ≥ 20, `pnpm` (según `packageManager` del `package.json`).
- `pnpm verify` corre catálogo, typecheck, tests, build y presupuesto de tamaño.
- `pnpm report:accuracy` evalúa los 300 fixtures y escribe `reports/accuracy.json`.
- El catálogo compilado (`data/generated/catalog.compiled.ts`) es un artefacto generado: cámbialo con `pnpm catalog:build`, no a mano.
