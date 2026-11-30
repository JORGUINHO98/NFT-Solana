# Verificación de NFT-Solana

Fecha: 29 de noviembre de 2026.

## Resultados ejecutados

- 44 pruebas unitarias aprobadas, incluidas las dos nuevas de derivación e identificación de activos.
- 62 pruebas HTTP aprobadas contra PostgreSQL, incluidas seis nuevas de certificados.
- Migración NFT aplicada correctamente en una base exclusiva `repuchain_nft_test`.
- API compilada correctamente con Metaplex Core 1.10.0 y UMI 1.6.0.

Las pruebas HTTP comprueban solicitudes concurrentes, permisos, aislamiento de empresas y estado pendiente. No utilizan una wallet del navegador ni prueban por sí solas la emisión en Devnet.

## Emisión real reproducible

Después de publicar la metadata y configurar un emisor con fondos de prueba:

```bash
NFT_SIGNER_PATH=/ruta/privada/autoridad.json \
NFT_DEMO_RECIPIENT=DIRECCION_SOLANA_DEL_CLIENTE \
pnpm nft:demo:devnet
```

El comando utiliza `TEST_DATABASE_URL`, crea registros comerciales de demostración, crea una colección en Devnet, solicita el NFT mediante la API y ejecuta el emisor. Solo guarda `docs/nft/devnet-receipt.json` después de comprobar la cuenta on-chain y que una segunda solicitud devuelve el mismo activo. Consume SOL Devnet y crea una colección por ejecución.

No se reutilizan los recibos de inventario como prueba NFT. El archivo de recibo contiene únicamente direcciones públicas e identificadores de la demostración.

La compilación de producción de la web, el typecheck del monorepo (17 tareas) y la validación del esquema Prisma también finalizaron correctamente.

## NFT confirmado en Devnet

Prueba realizada el 29 de noviembre de 2026 (America/La_Paz); el recibo guarda el instante UTC.

- [NFT emitido](https://explorer.solana.com/address/9rASL2yVqJWXrU6CXJkChgfXqgVTRzUGEWcQQTn745Nb?cluster=devnet).
- [Colección](https://explorer.solana.com/address/VETNN5swMkNUEf8RKhrCFwf2aHNDbBqyb3qDRn1Vue6?cluster=devnet).
- Destinatario verificado: `DvPk4NiE9vPZmR1TxE4C5X23stk7n2oTtcrVMW6Rqjq2`.
- [Recibo de ejecución](devnet-receipt.json): venta de demostración, propietario, colección, metadata y resultado del reintento.
- Una segunda solicitud HTTP devolvió el mismo certificado.
- Se simuló una confirmación perdida en PostgreSQL. El emisor recuperó la cuenta Core existente y volvió a confirmarla con la misma dirección, sin crear otro activo.

Para repetir **solo la recuperación** sobre la misma base de pruebas y el mismo recibo:

```bash
NFT_SIGNER_PATH=/ruta/privada/autoridad.json pnpm nft:test:recovery
```

Este comando modifica únicamente el registro de demostración en la base de pruebas; requiere que coincidan el certificado, empresa y activo del recibo. No debe ejecutarse contra datos reales.
