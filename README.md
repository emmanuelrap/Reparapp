# Gestión de trabajos y seguimiento

Aplicación para negocios de servicios, con especialización inicial en talleres mecánicos: clientes, vehículos, trabajos, materiales, pagos, seguimiento, garantías y comunicación.

**Plataforma:** React Native + Expo + TypeScript + React Native Paper.  
**Datos y acceso:** Supabase. **Uso:** Android y administración desde navegador.

## App publicada

Versión web: <https://reparapp-772.netlify.app>

- Cada `push` a `main` ejecuta las pruebas y publica en Netlify ([workflow](.github/workflows/ci.yml)).
- El build web usa las variables públicas configuradas en Netlify (nunca credenciales privadas).
- Las rutas internas caen a `index.html` mediante `apps/mobile/public/_redirects`.

## Documentación

| Necesidad | Documento |
| --- | --- |
| Ver funciones actuales y sugerencias para después | [Guía de funcionalidades](docs/funcionalidades.md) |
| Ver qué falta y seguir su cierre | [Lista de pendientes](docs/pendientes.md) |
| Encontrar rápidamente las guías | [Índice de documentación](docs/README.md) |
| Entender el funcionamiento con diagramas | [Manual de procesos](sql/PROCESOS.md) |
| Consultar funciones, reglas y límites | [Alcance funcional](docs/product-scope.md) |
| Generar PDF y consultar reportes | [Documentos y reportes](docs/customer-documents-contract.md) |
| Compartir seguimiento privado con el cliente | [Enlaces privados](docs/customer-tracking-contract.md) |
| Seguir los pasos de cada operación | [Flujos funcionales](docs/functional-flows.md) |
| Ubicar formularios y navegación | [Pantallas](docs/mobile-navigation.md) |
| Entender cuentas, trabajadores y planes | [Acceso y cuentas](docs/access-and-onboarding.md) |
| Activar confirmación y recuperación por correo | [Configuración de correos Auth](docs/auth-email-setup.md) |
| Consultar arquitectura y datos | [Diseño Supabase](docs/supabase-data-design.md) |
| Implementar recepción y edición | [Contrato técnico](docs/first-slice-contract.md) |
| Instalar los archivos disponibles | [Guía SQL](sql/README.md) |
| Verificar procesos con registros persistidos | [Verificación de BD](docs/database-validation.md) |
| Consultar criterios y escenarios | [Escenarios](docs/acceptance-scenarios.md) |
| Consultar implementación y evidencia | [Plan técnico](docs/implementation-plan.md) |
| Ejecutar la app en el entorno disponible | [Guía de ejecución](apps/mobile/README.md) |
| Revisar la propuesta visual y de movimiento | [Propuesta de diseño](docs/design/propuesta-visual.html) |

## Programación y mantenimiento

Comenzar por [AGENTS.md](AGENTS.md) y el [flujo de desarrollo](docs/development-workflow.md). La especificación define el funcionamiento; el plan técnico registra qué existe, qué falta y qué se ha verificado.

- Mantener una fuente propietaria para cada regla.
- Separar plantillas de catálogos y operaciones concretas.
- Conservar movimientos e historial; no sobrescribir antecedentes.
- Validar el backend mediante registros en PostgreSQL y sesiones autorizadas.
- Mantener credenciales administrativas fuera de la app, documentos y repositorio.

## Referencias de producto

[Patrones de alternativas existentes](docs/competitor-benchmark.md) y [parámetros operativos del taller](docs/pilot-validation.md). Estas referencias no cambian automáticamente reglas ni condiciones comerciales.
