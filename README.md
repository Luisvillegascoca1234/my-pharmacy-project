# POS farmacéutico

Aplicación para la operación de una farmacia de una sola sucursal: catálogo farmacéutico, compras, inventario por lote, dispensación FEFO, ventas POS, caja, comprobantes internos, devoluciones, auditoría, reportes y planificación de stock.

> Los datos incluidos para desarrollo son simulados. No son válidos para uso sanitario, clínico ni regulatorio.

[Lineamientos de la farmacia](docs/lineamientos-app-farmacia.md) · [Manual operativo](docs-app/content/docs/index.mdx) · [Decisiones pendientes](TODO.md)

## Requisitos

- Windows con PowerShell.
- Node.js 22.
- pnpm 9.15.4.
- Docker Desktop con Docker Compose.

## Inicio rápido

Desde PowerShell, en la raíz del proyecto:

```powershell
Copy-Item .env.example .env
corepack enable
pnpm install
pnpm dev
```

`pnpm dev` realiza el flujo completo:

1. Levanta PostgreSQL con Docker Compose.
2. Espera hasta que la base de datos acepte conexiones.
3. Genera el cliente de Prisma.
4. Aplica las migraciones pendientes.
5. Si la base está vacía, carga la farmacia de demostración con actividad de hoy.
6. Levanta backend, aplicación web y documentación.

Los siguientes arranques conservan las operaciones. Para volver a la fecha de hoy en una demo antigua, consulta [Renovar la demostración](#renovar-la-demostración).

## Direcciones locales

| Servicio | Dirección |
| --- | --- |
| Aplicación | <http://localhost:5173> |
| API | <http://localhost:4000/api> |
| Swagger | <http://localhost:4000/api/docs> |
| Estado de la API | <http://localhost:4000/api/health> |
| Documentación funcional | <http://localhost:3001> |

## Usuarios de desarrollo

Todos usan la contraseña `admin`.

| Rol | Correo |
| --- | --- |
| Superadmin | `admin@admin.com` |
| Admin | `admin@farmacia.local` |
| Vendedor | `vendedor@farmacia.local` |

## Comandos de ejecución

| Comando | Uso |
| --- | --- |
| `pnpm dev` | Prepara la base y levanta todo el proyecto. |
| `pnpm dev:services` | Levanta únicamente PostgreSQL y espera a que esté disponible. |
| `pnpm dev:prepare` | Genera Prisma, aplica migraciones y carga la demo solo en una base vacía. |
| `pnpm dev:apps` | Levanta backend, aplicación web y documentación sin preparar la base. |
| `pnpm --filter @pharmacy-pos/backend seed:stock-planning-prediction -- --as-of=$(Get-Date -Format yyyy-MM-dd) --seed=20260723` | Agrega historia sintética persistente para probar el motor predictivo. |
| `pnpm --filter @pharmacy-pos/backend db:reset:prediction -- --confirm-reset --as-of=$(Get-Date -Format yyyy-MM-dd) --seed=20260723` | Reconstruye toda la base y la deja preparada para probar predicción y análisis. |
| `pnpm build` | Compila todos los paquetes y aplicaciones. |
| `pnpm typecheck` | Comprueba los tipos TypeScript de todo el proyecto. |

Para detener las aplicaciones, presiona `Ctrl+C`. PostgreSQL seguirá activo en Docker. Para detenerlo:

```powershell
docker compose stop postgres
```

## Seeds y datos simulados

### Recorrido de demostración

Ingresa como **Superadmin** con `admin@admin.com` y la contraseña `admin`. La farmacia tiene dos años de actividad, 10.000 ventas, 250 productos, 14 proveedores y siete usuarios. Los tres accesos de desarrollo ya tienen caja abierta y ventas guardadas. La fecha de referencia se toma de La Paz.

| Pantalla | Qué puedes hacer |
| --- | --- |
| Caja, Nueva venta y Ventas guardadas | Retoma una venta propia, agrega artículos y cobra. En Supervisar ventas puedes consultar los pedidos del equipo. |
| Historial de ventas y Comprobantes | Busca `VTA-0010000` para preparar un comprobante o anular la venta. `VTA-0009999` ya tiene comprobante interno. No se emite una factura fiscal. |
| Devoluciones | Busca `VTA-0009991`. Pertenece a una caja cerrada y admite devolución. |
| Alertas, Existencias y Movimientos | Revisa agotados, saldos bajos, vencimientos próximos y vencidos. Consulta el ajuste de `PRD-0020` o corrige el saldo de un lote vigente. |
| Compras y Proveedores | Hay siete borradores con cantidades, costos y lotes. La recepción de `PRD-0242` sigue intacta y puede anularse. |
| Predicción y reposición | Busca `PRD-0001` para preparar una compra, `PRD-0020` para revisar el mínimo sin ventas recientes y `PRD-0028` para ver existencias suficientes. `PRD-0002` tiene un pedido en borrador. |
| Reportes y Exportar datos | Consulta las 12 operaciones del día de carga, incluidas anulaciones y una devolución. Compara el último mes con el anterior o descarga los datos. |
| Usuarios, Roles y permisos y Auditoría | Consulta usuarios activos, inactivos y bloqueados, compara permisos y revisa las operaciones registradas. |

### Renovar la demostración

**Este comando reemplaza los datos de la base configurada.** Úsalo solo en una base de demostración con las migraciones aplicadas. Detén primero las aplicaciones para evitar que el cálculo automático interfiera con la carga.

```powershell
pnpm --filter @pharmacy-pos/backend seed:realistic
pnpm dev:apps
```

Para repetir una distribución concreta, agrega `-- --as-of=2026-12-12 --seed=20260826` al primer comando. Los filtros de hoy corresponden al día real del equipo. Tras una reconstrucción, vuelve a iniciar sesión.

### Seed operativo mínimo

El comando `pnpm --filter @pharmacy-pos/backend prisma:seed` también reemplaza los datos. Deja los tres accesos, el catálogo básico y un lote de 100 unidades de paracetamol para trabajar con una farmacia sin historial de ventas.

### Seed persistente para predicción y análisis

Este seed agrega historia comercial sintética sobre una base que ya fue preparada con el seed operativo:

```powershell
pnpm --filter @pharmacy-pos/backend seed:stock-planning-prediction -- --as-of=$(Get-Date -Format yyyy-MM-dd) --seed=20260723
```

Parámetros obligatorios:

| Parámetro | Descripción |
| --- | --- |
| `--as-of=YYYY-MM-DD` | Fecha de referencia. La historia termina el día anterior para evitar información futura. |
| `--seed=<entero>` | Semilla determinista que permite reproducir exactamente la misma historia. |

La carga crea siete productos farmacéuticos ficticios con patrones:

- estable;
- semanal;
- intermitente;
- creciente;
- sin demanda;
- con quiebres de stock y demanda censurada;
- con brote atípico.

También persiste aproximadamente seis meses de compras recibidas, lotes, ventas confirmadas, pagos, consumos FEFO, movimientos de inventario y snapshots diarios. La carga valida que el libro de movimientos coincida con el stock disponible.

El seed no crea pronósticos ni ejecuciones precalculadas. Deja el motor automático desactivado para que la predicción sea generada por el motor real mediante **Recalcular ahora**. Si ya existen productos con prefijo `PRED-`, el comando se detiene para evitar duplicar la historia.

> Usa este seed únicamente en desarrollo o en una base aislada de pruebas. Aunque no borra los datos generales, agrega una cantidad importante de historia sintética y no está destinado a información productiva.

### Reconstrucción completa para probar predicción

Este es el recorrido recomendado cuando no necesitas conservar ningún dato:

```powershell
pnpm dev:services
pnpm --filter @pharmacy-pos/backend db:reset:prediction -- --confirm-reset --as-of=$(Get-Date -Format yyyy-MM-dd) --seed=20260723
pnpm dev:apps
```

El ejemplo toma la fecha local del equipo como fecha de cálculo. Cambia `--as-of` por la fecha local desde la que quieras ejecutar el pronóstico; la historia siempre finalizará el día anterior.

El comando `db:reset:prediction`:

1. elimina todos los datos y reconstruye el esquema configurado;
2. aplica nuevamente todas las migraciones;
3. ejecuta el seed operativo general;
4. carga la historia sintética de predicción;
5. deja las aplicaciones listas para iniciar.

La bandera `--confirm-reset` es obligatoria porque la operación es destructiva. El comando está bloqueado cuando `NODE_ENV=production`.

Con la base preparada basta iniciar las aplicaciones con `pnpm dev:apps`.

### Comparación de pronósticos sin base de datos

Con Node.js 22.13 o posterior y el historial de Git que contiene el commit `6661b39`, ejecuta desde la raíz:

```powershell
node --experimental-strip-types backend/src/scripts/compare-forecasts.mjs
```

La salida indica el escenario, el número de pronósticos y el error absoluto medio de los motores anterior y actual. El cálculo usa 250 series simuladas, tres periodos de 30 días y la semilla 20260723. No modifica la farmacia. En una instalación con resultados antiguos, el superadministrador puede generar una nueva ejecución desde **Predicción y reposición → Administración y análisis → Recalcular ahora**.

### Generador sintético de planificación de stock

El proyecto también dispone de un generador no persistente para inspeccionar los patrones de demanda como JSON:

```powershell
New-Item -ItemType Directory -Force -Path .scratch | Out-Null
pnpm --filter @pharmacy-pos/backend synthetic:stock-planning --profile=small --seed=20260723 --replace --output=../.scratch/stock-planning-small.json
```

Parámetros disponibles:

| Parámetro | Valores | Descripción |
| --- | --- | --- |
| `--profile` | `small`, `standard`, `stress` | Genera 25 productos por 6 meses, 250 por 24 meses o 2.500 por 24 meses. |
| `--seed` | Entero seguro | Hace reproducible la serie sintética. El valor predeterminado es `20260723`. |
| `--output` | Ruta de archivo | Guarda un manifiesto JSON con demanda latente, demanda observada y censura. |
| `--replace` | Bandera | Autoriza la generación cuando la base no está vacía. |

Los escenarios cubren demanda estable, semanal, intermitente, creciente, sin demanda, quiebre de stock y brote atípico.

> Este generador no es el seed predictivo persistente. No crea productos, ventas, movimientos, snapshots ni pronósticos en PostgreSQL; el resumen final informa `predictionsCreated: 0`. `--replace` solo supera la protección de ejecución y no reemplaza datos. La generación está bloqueada en producción.

## Probar la planificación y la predicción

### Consultar la reposición

Abre <http://localhost:5173/stock-planning> como Superadmin. La demo incluye el cálculo inicial y el registro de lotes. Después de una venta o un ajuste, selecciona **Administración y análisis → Recalcular ahora** para actualizar la recomendación. Si usaste el seed mínimo, verás **Revisar** por historial insuficiente.

### Predicción operativa con historia

Para que el motor emita una predicción operativa se necesitan, como mínimo:

- 12 semanas de historia comercial válida;
- 12 días con demanda observada;
- ventas confirmadas y disponibilidad suficientes para construir la serie;
- una ejecución manual o programada del motor.

Para probarla de extremo a extremo:

1. Ejecuta la reconstrucción completa con `db:reset:prediction`.
2. Inicia las aplicaciones con `pnpm dev:apps`.
3. Ingresa como `admin@admin.com`.
4. Abre <http://localhost:5173/stock-planning>.
5. En **Administración y análisis**, selecciona **Recalcular ahora**.
6. Abre un medicamento y compara la venta prevista, las existencias útiles, el faltante y la presentación de compra.
7. Compara los siete productos `PRED-` para observar los distintos patrones.

La carga termina sin pronósticos (`forecasts: 0`) por diseño. Los pronósticos que aparecen después del recálculo son producidos por el motor real a partir de la historia persistida.

## Probar reportes y análisis de datos

Después de iniciar el entorno con `pnpm dev` o con el recorrido predictivo `db:reset:prediction` + `pnpm dev:apps`, ingresa como Admin o Superadmin.

### Reportes operativos

Abre <http://localhost:5173/reports>.

En la demostración puedes consultar las ventas diarias y los siguientes datos de inventario.

- valuación del inventario disponible por producto y lote;
- productos próximos a vencer;
- cantidades disponibles, costo unitario base y valor del lote.

Con el seed predictivo también puedes revisar seis meses de ventas sintéticas y comparar su evolución diaria. Las anulaciones y devoluciones se reflejan en los importes netos según su flujo operativo.

### Exportaciones analíticas

Abre <http://localhost:5173/exports>.

La aplicación ofrece:

- ventas POS en CSV;
- movimientos de inventario en CSV;
- serie temporal de planificación en Parquet;
- resultados predictivos en Parquet.

Las exportaciones CSV usan UTF-8, separador de punto y coma y fechas ISO. Una vez calculada la reposición, las descargas Parquet permiten analizar la serie temporal y los resultados calculados por el motor.

### Auditoría

El Superadmin puede revisar las acciones sensibles en <http://localhost:5173/audit>. Las exportaciones, ejecuciones de planificación y operaciones administrativas generan evidencia trazable cuando corresponde.

## Preparación manual de la base

Si no deseas usar el flujo completo:

```powershell
pnpm dev:services
pnpm --filter @pharmacy-pos/backend prisma:generate
pnpm --filter @pharmacy-pos/backend prisma:migrate
pnpm --filter @pharmacy-pos/backend seed:dev
pnpm dev:apps
```

## Variables de entorno

Copia `.env.example` como `.env` para desarrollo local. Los valores principales son:

| Variable | Valor local predeterminado | Uso |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/pharmacy_pos?schema=public` | Conexión a PostgreSQL. |
| `PORT` | `4000` | Puerto de la API. |
| `FRONTEND_URL` | `http://localhost:5173` | Origen permitido para la aplicación. |
| `VITE_API_URL` | `http://localhost:4000/api` | Dirección de la API consumida por el cliente. |
| `JWT_SECRET` | Secreto exclusivo de desarrollo | Firma de sesiones JWT. |
| `JWT_EXPIRES_IN` | `8h` | Vigencia de la sesión. |

No reutilices el secreto ni las credenciales de desarrollo en producción.

> **Limitación auditada:** la configuración de la raíz sirve como referencia, pero actualmente no todos los procesos cargan automáticamente ese `.env`. Los valores predeterminados permiten ejecutar el proyecto sin cambios. Si necesitas personalizarlos, defínelos en la sesión de PowerShell antes de `pnpm dev`, por ejemplo: `$env:PORT="4100"`.

## Solución de problemas

### El puerto 5432 está ocupado

Detén el PostgreSQL local que usa ese puerto o cambia el mapeo de Docker y `DATABASE_URL` de forma consistente.

### Docker Desktop no está iniciado

Abre Docker Desktop y espera a que el motor esté listo antes de ejecutar `pnpm dev`.

### Usar otra base local

Define `DATABASE_URL` en `backend/.env` para que el servidor y Prisma usen la misma base. Una variable de sesión de PowerShell tiene prioridad. Reinicia el backend después de cambiar la conexión.

### El producto aparece en «Revisar» por historial insuficiente

Es el comportamiento esperado cuando solo se ejecutó el seed operativo. La referencia de reposición no es una predicción. Para cargar historia comercial reproducible, usa:

```powershell
pnpm --filter @pharmacy-pos/backend db:reset:prediction -- --confirm-reset --as-of=$(Get-Date -Format yyyy-MM-dd) --seed=20260723
```

Después inicia las aplicaciones, ingresa como Superadmin y selecciona **Administración y análisis → Recalcular ahora**.
