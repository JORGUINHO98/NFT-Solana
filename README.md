# NFT-Solana · RepuChain 0.3

Certificados NFT para clientes después de registrar una venta. Esta versión independiente conserva el inventario y la trazabilidad de [RepuChain](https://github.com/JORGUINHO98/RepuChain-Solana) y añade recompensas con **Metaplex Core + UMI en Solana Devnet**.

![Certificado NFT](docs/nft/certificate.svg)

## Qué puedes hacer

- Acceder con **Brave Wallet**, sin registro por correo.
- Registrar repuestos, lotes, compras y ventas con control de stock.
- Abrir el detalle de una venta y solicitar un certificado para la dirección Solana del cliente.
- Consultar su estado y abrir el NFT confirmado en Solana Explorer.
- Reintentar una emisión pendiente conservando la misma dirección del activo.

El cliente recibe el NFT; la autoridad de la colección paga las comisiones en SOL de **Devnet**. La firma de acceso a la aplicación no autoriza transferencias ni emite NFTs. Los activos Core se representan en cuentas Core; esta implementación no crea un mint SPL tradicional para cada certificado.

## Arquitectura y garantías

Next.js → API NestJS con sesión y permisos → PostgreSQL → proceso emisor UMI → Metaplex Core.

La API verifica que el documento sea una **venta de la empresa autenticada** y que el usuario tenga `sales:write`. Guarda una única solicitud por venta mediante una restricción UNIQUE. El destinatario queda fijo desde esa solicitud. Lectores con `sales:read` pueden consultar el estado.

El emisor trabaja para una empresa y colección configuradas. Deriva la clave del activo con HMAC a partir del secreto del emisor, la empresa y el identificador del certificado. Guarda la dirección antes del envío. Ante un timeout o reinicio consulta esa misma cuenta, sin generar otra dirección. Verifica propietario, colección, nombre, URI y atributos antes de marcar `CONFIRMED`. Los errores permanecen pendientes y se reintentan cada minuto; no se presentan como NFTs emitidos.

Los atributos on-chain contienen el identificador del certificado y un hash de la venta. Los nombres, teléfonos e importes no se publican. El RPC se valida por su genesis hash y rechaza redes distintas de Devnet.

## Ejecutar localmente

Requisitos: Node 24.22.3, pnpm 10.34.9, PostgreSQL 16 y Brave Wallet.

```bash
git clone https://github.com/JORGUINHO98/NFT-Solana.git
cd NFT-Solana
pnpm install --frozen-lockfile
pnpm setup:env
# Configura database/.env y apps/api/.env con una base propia.
pnpm db:generate
pnpm db:migrate
pnpm build
pnpm dev
```

Abre http://localhost:3000. En Brave, configura **Brave Wallet** como cartera predeterminada de Solana, conecta y firma el mensaje de acceso. El primer acceso crea una empresa de prueba propia. Puedes consultar su identificador en `/api/backend/companies/me` después de iniciar sesión.

Si ejecutas esta copia junto a RepuChain, asigna una **base y puertos diferentes** y ajusta `WEB_ORIGIN`, `WALLET_AUTH_ORIGINS` y `API_INTERNAL_URL`. No conectes una copia de pruebas a una base de producción.

## Crear la colección y activar NFTs

1. Prepara un archivo Solana de 64 bytes de una autoridad con SOL **Devnet**. Guárdalo fuera del repositorio y dale permisos `chmod 600`. Conserva esta clave: cambiarla altera la derivación de futuros activos y el emisor rechaza continuar los pendientes con otra clave.
2. Configura en **database/.env**:

```dotenv
NFT_COMPANY_ID=UUID_DE_TU_EMPRESA
NFT_SIGNER_PATH=/ruta/privada/autoridad.json
NFT_RPC_URL=https://api.devnet.solana.com
NFT_COLLECTION_URI=https://raw.githubusercontent.com/JORGUINHO98/NFT-Solana/main/docs/nft/collection.json
NFT_METADATA_URI=https://raw.githubusercontent.com/JORGUINHO98/NFT-Solana/main/docs/nft/certificate.json
NFT_ENABLED=true
```

3. Ejecuta `pnpm nft:collection`. Imprime `NFT_COLLECTION_ADDRESS=...`. El comando puede repetirse con la misma autoridad y empresa; comprueba la colección existente.
4. Añade esa dirección a `database/.env`. Copia **solo** `NFT_ENABLED`, `NFT_COMPANY_ID`, `NFT_COLLECTION_ADDRESS` y `NFT_METADATA_URI` en **apps/api/.env**. Reinicia la API.
5. Ejecuta `pnpm nft:worker` en otra terminal. `pnpm nft:worker -- --once` procesa como máximo una solicitud disponible.

La clave privada solo la necesita el emisor, nunca la web. Sin configuración la aplicación muestra que la emisión no está habilitada. La cola conserva las solicitudes si el emisor no está ejecutándose.

## Probar el flujo

1. Crea un repuesto, un almacén, un proveedor y un lote.
2. Registra una compra para cargar stock y después una venta.
3. En **Ventas**, abre el detalle de la venta.
4. En **Certificado NFT de compra**, pega la dirección Solana del cliente y confirma el destinatario.
5. Espera la confirmación del emisor. El detalle se actualiza cada 10 segundos.
6. Abre **Ver NFT en Solana Explorer** y revisa propietario, colección y atributos en Devnet.
7. Repite la solicitud: debe devolver el mismo certificado. Cambiar el destinatario devuelve conflicto.

Para visualizar el activo también puedes introducir su dirección en [Metaplex Core Explorer](https://core.metaplex.com/) seleccionando Devnet. La presentación de NFTs en cada wallet depende de su soporte de Core y de la red; el enlace al explorador permite consultar la cuenta directamente.

## Programas de Solana

- NFTs: programa público **Metaplex Core** `CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d`.
- Trazabilidad heredada: programa Anchor RepuChain `3hgkgx5V7UgU1Dac8R6ZCx2ZYs1PeHPUphFgRmG52GWv` en Devnet.

Esta ampliación utiliza Core; no despliega un nuevo programa Anchor propio. No confundas la dirección de la colección o de un NFT con un Program ID.

## Pruebas y evidencias

```bash
pnpm test
pnpm typecheck
pnpm db:validate
pnpm build
# Configura una base exclusiva cuyo nombre termine en _test.
pnpm db:test:init
pnpm test:integration
```

Las nuevas pruebas cubren aislamiento de empresa, autenticación, permisos de lector, direcciones inválidas, restricciones por tipo de documento, solicitudes concurrentes, destinatario fijo y estado pendiente real. Las pruebas de política verifican derivación estable e identificación de activos distintos.

**Emisión real verificada:** [abrir NFT en Devnet](https://explorer.solana.com/address/9rASL2yVqJWXrU6CXJkChgfXqgVTRzUGEWcQQTn745Nb?cluster=devnet). Consulta [el recibo](docs/nft/devnet-receipt.json) y [la verificación de esta versión](docs/nft/verification.md). Los recibos antiguos de `blockchain/deployments` corresponden a inventario; **no son evidencia de emisión NFT**. La [documentación de la base RepuChain](README-REPUCHAIN.md) conserva las pruebas y funciones anteriores.

## Límites de esta versión

- Emisión manual por venta: no hay reglas de puntos, campañas ni emisión automática al cobrar.
- Una empresa y una colección por proceso emisor; configura otro proceso para otra empresa.
- Devnet únicamente; no preparado para custodiar fondos reales.
- La metadata de demostración está en GitHub y puede cambiar. Para certificados permanentes utiliza una URI versionada o almacenamiento de contenido inmutable.
- Los NFTs son transferibles. Una vez confirmada la emisión, el estado histórico indica que se entregó al destinatario original; no es un seguimiento del propietario actual.
- No se desplegó a Vercel. Los despliegues automáticos heredados permanecen deshabilitados.

## Referencias

- [Taller compartido por el autor](https://www.youtube.com/watch?v=IciYSuu7beM): se tomó como alcance el resumen proporcionado; no se obtuvo una transcripción.
- [Crear activos Core](https://www.metaplex.com/docs/smart-contracts/core/create-asset).
- [Crear colecciones Core](https://www.metaplex.com/docs/smart-contracts/core/collections/create).
