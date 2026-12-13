# Respaldo y recuperación: gate de infraestructura

La exportación JSON de Inicio es una copia de consulta. **No usarla para restaurar la base ni presentarla como respaldo completo.**

## Antes de operar con datos reales

El propietario de la infraestructura debe confirmar el mecanismo y retención disponibles en su proyecto. Las capacidades dependen de la configuración y plan de Supabase; consultar la [guía oficial de backups](https://supabase.com/docs/guides/platform/backups). Los objetos de Storage requieren protección separada; un respaldo de la base no conserva sus bytes.

Lista de cierre:

1. Identificar destino, alcance y responsable del respaldo; mantener credenciales fuera de la app y el repositorio.
2. Verificar que la copia contiene esquemas, datos, permisos y funciones requeridos, sin filas omitidas por filtros de acceso. [Precaución oficial con RLS y backups](https://www.postgresql.org/docs/current/ddl-rowsecurity.html).
3. Inventariar y proteger archivos de Storage y configuración necesaria por separado.
4. Restaurar **en un entorno aislado**, nunca sobre el proyecto activo para ensayar.
5. Comprobar relaciones, versiones, presupuestos, recibos y restricciones con identidades de prueba; reconciliar cantidades y archivos.
6. Registrar resultado y procedimiento de recuperación; no declarar recuperación lista por descargar un archivo.

No se aplicó ni ejecutó respaldo/restauración remoto desde esta tarea. Las pruebas desechables locales no acreditan este gate.

## Reconciliar los archivos del respaldo

Ejecutar sobre dos copias aisladas y estables (sin escrituras simultáneas). La raíz de cada copia debe conservar la misma estructura de buckets y claves. Guardar el manifiesto fuera de ambas raíces y tratarlo como privado: incluye nombres de objetos.

```powershell
node tools/verify-storage-backup.mjs inventory RUTA_ORIGEN | Set-Content RUTA_MANIFIESTO -Encoding utf8NoBOM
node tools/verify-storage-backup.mjs verify RUTA_RESTAURADA RUTA_MANIFIESTO
```

Una comparación correcta exige cero faltantes, extras y diferencias de tamaño o SHA-256. Este control comprueba archivos descargados, no los permisos del bucket, la relación con la BD ni la exportación del proveedor. No sustituye la relectura del objeto desde la app con una cuenta autorizada.

## Contrastar el catálogo antes y después

Usar [verificar_restauracion_catalogo.sql](../sql/templates/verificar_restauracion_catalogo.sql) en origen y destino aislados con la misma versión mayor de PostgreSQL. Compara conteos y huellas de políticas, funciones y atributos de relaciones. No imprime filas ni definiciones. Las diferencias requieren inspección: una huella igual no verifica Auth, Storage operativo ni toda la configuración. El [ensayo local](../.atl/backup-media-restore-20261118/run.mjs) comprueba igualdad tras restaurar y detecta una política retirada deliberadamente de la copia desechable.

## Ensayo con dos Supabase locales

El 18/11 se restauró en un segundo Supabase local, sin enlazar ninguno a la nube. Origen con el esquema de Trabajos hasta SQL36; destino con configuración equivalente salvo identificador y puertos. Se respaldaron esquemas de la app, usuarios e identidades ficticios de Auth, roles de aplicación, configuración/políticas del bucket y bytes por separado.

- El entorno de destino solo se usó en loopback. La restauración inicial heredó privilegios predeterminados: la comparación encontró 486 privilegios adicionales de relación o función. Al retirarlos, el permiso de columna necesario para finalizar multimedia también había desaparecido. Se reaplicaron desde el origen los permisos de columna exactos y se compararon los 203 privilegios resultantes. No abrir un destino al tráfico hasta reconciliar tanto las ACL de objeto como las de columna y comprobar el acceso efectivo.
- Coincidieron 289 políticas, 86 funciones, 62 relaciones, roles internos, configuración de bucket y los 664 bytes de una foto ficticia. Dos cuentas conservaron su identidad. El propietario pudo descargar la foto; la cuenta ajena y la anónima no. La recepción se reejecutó con su clave original y devolvió el mismo trabajo; finalizar el adjunto de nuevo mantuvo su estado sin duplicarlo.
- Este ensayo valida el mecanismo en infraestructura aislada. No acredita retención o configuración del servicio hospedado, secretos de proveedores, ni que exista un respaldo periódico de producción. No se exportó ni restauró el proyecto activo.

## Propuesta de respaldo periódico hospedado

Pendiente de confirmar destino, custodio y método de ejecución; no hay programación activa. Propuesta inicial: un respaldo diario, 7 copias diarias y un ensayo mensual de restauración en destino aislado. Ajustar frecuencia y retención según cuánto dato se pueda perder y cuánto tarde el ensayo completo; no prometer esos objetivos hasta medirlos.

Cada ciclo debe guardar en un destino privado y cifrado, fuera del proyecto activo, el dump de BD/Auth permitido, roles y configuración recuperable sin secretos, y una exportación separada de los objetos de Storage. Registrar inicio y fin de cada parte, conteos, tamaños y huellas. Si hay cambios entre la copia de BD y de Storage, reconciliar faltantes o versiones: no dar el ciclo por correcto solo porque ambos archivos existen. Usar únicamente el alcance y destino autorizados, sin compartir enlaces públicos ni versionar copias o manifiestos.

La ficha de operación solo conserva fecha, etapa, duración, totales y categoría de fallo. Evitar correos, tokens, cabeceras, payloads, rutas privadas y objetos en los informes. Un ciclo fallido genera una alerta operativa sin esos campos; no borrar la última copia válida para liberar espacio.
