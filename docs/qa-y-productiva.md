# QA y productiva

- **QA** siempre tiene lo último. Usa una base de pruebas en Supabase con datos falsos, así que ahí se prueba sin tocar los datos reales.
- **Productiva** es la que usan los talleres. Solo cambia cuando decides lanzar una versión.

## Cómo fluye un cambio

1. Cada cambio llega como PR a la rama `qa`.
2. Al hacer merge, GitHub publica `qa` en el sitio de QA de Netlify. Ahí lo pruebas.
3. Para lanzar una versión, se abre un PR de `qa` a `main`. Al hacer merge, GitHub publica `main` en la productiva, como hasta hoy.

## Preparar QA una sola vez (lo hace Carlos)

Ninguna llave se pega en el chat, en el repo ni en un PR.

### 1. Base de pruebas en Supabase

1. En Supabase, crea un proyecto nuevo, por ejemplo `reparapp-qa`. El plan gratis alcanza.
2. Copia la estructura de la base real **sin datos**, para que QA quede igual a productiva. En tu computadora, con la [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) y Postgres instalados:
   - `supabase db dump --db-url "<conexión de productiva>" -f estructura.sql`
   - `psql "<conexión de QA>" -f estructura.sql`

   Las conexiones están en cada proyecto, en **Connect**. `db dump` copia solo la estructura, no los clientes ni los trabajos.
3. Si las fotos no suben en QA, ejecuta en la base de pruebas la parte del bucket de [SQL14](../sql/14_fotos_videos.sql) (desde `insert into storage.buckets` hasta las políticas `workshop_media_*`).
4. En **Authentication → URL Configuration** del proyecto de pruebas, pon como Site URL la dirección del sitio de QA del paso 2.
5. Para probar el cobro, instala ahí [SQL38](../sql/38_cobro_mercado_pago.sql) y sigue [cobro con Mercado Pago](cobro-mercado-pago.md) con las llaves de prueba.

### 2. Sitio de QA en Netlify

1. En Netlify crea un sitio nuevo vacío, por ejemplo `reparapp-qa`, sin conectarlo a GitHub: lo publica GitHub Actions.
2. En **Site configuration → Environment variables** de ese sitio agrega:
   - `EXPO_PUBLIC_DATA_MODE` = `supabase`
   - `EXPO_PUBLIC_SUPABASE_URL` = la dirección del proyecto de pruebas
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = la clave publicable del proyecto de pruebas
3. Copia el **Site ID** (en **Site configuration → General**).

### 3. GitHub

1. En el repositorio: **Settings → Secrets and variables → Actions → New repository secret**.
2. Nombre `NETLIFY_QA_SITE_ID`, valor: el Site ID del paso anterior. `NETLIFY_AUTH_TOKEN` ya existe y sirve para los dos sitios.
3. Avísame y creo la rama `qa` a partir de `main`. Desde ese momento los PR nuevos van a `qa`.

Mientras falte `NETLIFY_QA_SITE_ID`, la publicación de QA se salta sola y la productiva sigue igual.
