# Amigo Invisible

Sorteos de amigo invisible para la familia y otros grupos. Sin anuncios ni cuentas para participar.

- **Organizador:** entra a `/admin` con una clave, arma los grupos y sortea.
- **Participantes:** abren `/s/…`, eligen su nombre y ven su resultado **una sola vez**.

## Usarla en tu compu

Necesitás Node 22 y pnpm. La base es local (PGlite, en `.data/`), así que no hay que instalar nada más.

1. Instalá las dependencias:

   ```bash
   pnpm install
   ```

2. Generá las claves. **La clave de admin se muestra una sola vez:** guardala en tu gestor de contraseñas.

   ```bash
   pnpm setup:keys
   ```

3. Iniciá la app y entrá a <http://localhost:3000/admin>:

   ```bash
   pnpm dev
   ```

## Publicarla

Usá **otra base y otras claves**, distintas de las de tu compu.

1. **Neon:** creá un proyecto y copiá las dos URLs de conexión: **con pool** para la app y **directa** para las migraciones.
2. **Tablas:** creá un archivo `.env.migrate` (Git lo ignora) con la URL **directa** y corré la migración:

   ```text
   DATABASE_URL=postgresql://…
   ```

   ```bash
   pnpm db:migrate
   ```

3. **Claves de producción:** generalas con este comando y guardá la clave de admin y `RESULTS_KEY` en tu gestor de contraseñas.

   ```bash
   pnpm setup:keys --print
   ```

4. **GitHub y Vercel:** importá el repo en Vercel. Puede ser público, porque las claves no van en el código. Dejá activada la protección para forks (*Git Fork Protection*). Antes de publicar, cargá `DATABASE_URL` (con pool), `ADMIN_KEY_HASH`, `SESSION_SECRET` y `RESULTS_KEY` **solo en Production**. La clave de admin no se carga.
5. Si usás un dominio propio, agregá también `APP_URL`.
6. Activá la verificación en dos pasos en GitHub, Vercel y Neon.

Los deploys de preview no funcionan si no les cargás **otra** base y **otras** claves. Nunca uses ahí las de producción.

### Antes de compartir el link

1. Creá un grupo de prueba con 3 nombres y completá todo el flujo desde un celular.
2. Mandate el link por WhatsApp y **esperá a que aparezca la imagen antes de enviarlo**. WhatsApp puede guardar una vista previa vieja.
3. Recién después creá el sorteo real. La v1 no permite borrar grupos: el de prueba queda en el panel.

## Claves

| Variable | Para qué sirve | Si la cambiás |
|---|---|---|
| `ADMIN_KEY_HASH` | Comprobar la clave de admin | Cambia la clave y se cierran todas las sesiones |
| `SESSION_SECRET` | Firmar las sesiones | Se cierran todas las sesiones |
| `RESULTS_KEY` | Cifrar los resultados | **No se pueden leer los resultados anteriores** |

**No cambies ni pierdas `RESULTS_KEY` con un sorteo activo.** Si perdés la clave de admin, corré `pnpm setup:keys --print` y reemplazá **solo** `ADMIN_KEY_HASH`. Después volvé a publicar. Si alguien descubrió la clave, cambiá también `SESSION_SECRET`. Los deploys viejos conservan las claves anteriores: borralos o protegelos en Vercel.

## Qué protege y qué no

- **Resultados:** el navegador recibe solo el resultado de quien toca "Abrir mi regalo". El panel no los muestra.
- **Base de datos:** guarda cifrado el ID de la persona que le tocó a cada uno. Cada resultado está atado a su sorteo y participante.
- **Un solo uso:** lo controla el servidor. Si se corta la conexión, la misma pestaña puede reintentar durante 2 minutos.
- **Rehabilitar:** deja un aviso permanente en la lista y en el panel.
- **Quien tenga el link** puede revelar por alguien que todavía no lo hizo. No hay código ni PIN.
- **Quien administre Vercel** puede acceder a la clave o cambiar el código y, con acceso a la base, descifrar los resultados. Si eso te incluye, tenés que confiar en vos 😄

## Tests

```bash
pnpm test
```

```bash
pnpm test:e2e
```

Los tests de punta a punta usan Google Chrome, claves falsas y una base en memoria. Cerrá `pnpm dev` antes de correrlos.

PGlite usa una sola conexión: los tests de pedidos simultáneos comprueban el resultado, pero no los bloqueos entre varias conexiones de Postgres.

## Cambiar la base

Editá `src/db/schema.ts` y generá la migración. Se aplica sola en tu compu al reiniciar la app. En producción, corré `pnpm db:migrate`.

```bash
pnpm db:generate
```
