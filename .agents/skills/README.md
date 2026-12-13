# Skills locales del proyecto

Estas seis skills aportan instrucciones y referencias para desarrollar la aplicación. Están instaladas únicamente en `C:\desarrollo\automatizacion\.agents\skills`; no son dependencias de la app ni conexiones a cuentas.

## Selección

| Skill | Uso | Fuente |
| --- | --- | --- |
| `supabase-postgres-best-practices` | Esquema, SQL, índices y RLS | [Supabase](https://github.com/supabase/agent-skills) |
| `supabase` | Auth, Storage, integración y diagnóstico | [Supabase](https://github.com/supabase/agent-skills) |
| `expo-data-fetching` | Consultas, errores, carga y recuperación de red | [Expo](https://github.com/expo/skills) |
| `react-navigation` | Navegación, encabezados y áreas seguras | [Callstack](https://github.com/callstackincubator/agent-skills) |
| `mobile-design` | UX móvil, formularios y accesibilidad | [RubenGlez, comunitaria](https://github.com/RubenGlez/mobile-design) |
| `expo-design-system` | Tema y componentes visuales consistentes | [Expo](https://github.com/expo/skills) |

Las skills de pruebas y rendimiento se reservan para un corte posterior; no forman parte de esta instalación.

## Uso por la IA

La entrada del proyecto y la compatibilidad con Paper, React Navigation y el flujo SQL están en [AGENTS.md](../../AGENTS.md). Cada `SKILL.md` conserva las instrucciones originales; abrir solo las referencias necesarias para el trabajo.

Codex descubre skills locales desde `.agents/skills` del directorio de trabajo. Para descubrimiento automático, abrir la raíz `C:\desarrollo\automatizacion` como proyecto. Un chat situado en otra carpeta puede leerlas mediante los enlaces de `AGENTS.md`, pero no se debe asumir que aparecerán en su selector. [Documentación oficial](https://learn.chatgpt.com/docs/build-skills#where-codex-loads-local-skills).

## Procedencia y mantenimiento

[sources.json](sources.json) registra repositorio, revisión exacta, ruta de origen, fecha y hashes SHA-256 de los archivos instalados. Las copias no se actualizan automáticamente y no se ejecutaron sus scripts, ejemplos o comandos de feedback.

Para actualizar, revisar los cambios de origen y comprobar la compatibilidad del proyecto antes de sustituir archivos. Después, actualizar el manifiesto y regenerar el índice local `.atl/skill-registry.md`. No sobrescribir adaptaciones o trabajo existente sin revisión.
