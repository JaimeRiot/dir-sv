# dir-sv

Parseo, normalización, validación y migración determinista de direcciones salvadoreñas, con el catálogo oficial del Ministerio de Hacienda (14 departamentos / 44 municipios / 262 distritos, Decreto Legislativo No. 762).

```ts
import { parseSvAddress, toMhAddress, validateMhAddress } from "dir-sv";

const parsed = parseSvAddress("Colonia Escalón, Casa #14-B, San Salvador");
parsed.territory?.district?.name; // "San Salvador"
const dte = toMhAddress(parsed);   // { departamento, municipio, complemento }
validateMhAddress(dte).valid;      // true
```

> **Códigos postales:** en `v0.1.0` `postalCode` es `null` (`CATALOG_METADATA.postalCodesIncluded === false`) hasta validar la tabla oficial de Correos de El Salvador en `v0.2.0`. El parser tolera códigos postales en el texto pero no los resuelve ni los inventa.

Documentación completa, especificación y reporte de precisión: ver el repositorio del proyecto.
