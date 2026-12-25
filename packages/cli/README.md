# dir-sv-cli

CLI para `dir-sv`: parsea, migra, valida y consulta direcciones salvadoreñas en streaming (CSV, JSON y NDJSON).

```bash
npx dir-sv-cli parse "Colonia Escalón, Casa #14-B, San Salvador" --json --pretty
npx dir-sv-cli migrate clientes.csv --col direccion --out salida.csv --review-out revision.csv
npx dir-sv-cli validate dte.csv --strict
npx dir-sv-cli lookup "San Salvador"
```

`migrate` y `validate` procesan por streaming con backpressure (memoria O(1) por fila; RSS estable ~94–102 MB en 500,000 filas).

> **Códigos postales:** en `v0.1.0` la columna `sv_cp` queda vacía (`postalCode: null`) hasta validar la tabla oficial de Correos de El Salvador en `v0.2.0`.
