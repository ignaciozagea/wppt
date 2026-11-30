# World Padel Paquetes Tour

Aplicación web para gestionar ligas de pádel por parejas, preparada para **Cloudflare Pages + D1**.

- El administrador da de alta las parejas (equipos de 2 jugadores).
- Crea ligas con calendario automático **todos contra todos a doble vuelta** (ida y vuelta, con descanso si el número de parejas es impar).
- Introduce los resultados por sets (incluido super tie-break) y la clasificación se calcula sola.
- Web pública con clasificación, calendario y resultados.

## Despliegue en Cloudflare Pages

1. **Crear la base de datos D1**: en el panel de Cloudflare, *Storage & Databases > D1 > Create database*, con el nombre `wppt`.
   No hace falta crear tablas: la app las crea sola la primera vez.
2. **Crear el proyecto de Pages** conectado a este repositorio de GitHub:
   - Framework preset: `None`
   - Build command: *(vacío)*
   - Build output directory: `public`
3. **Vincular la base de datos**: en el proyecto, *Settings > Bindings > Add > D1 database*:
   - Variable name: `DB`
   - D1 database: `wppt`
4. **Volver a desplegar** (*Deployments > ... > Retry deployment*) para que se aplique el vínculo.
5. Abre `https://<tu-proyecto>.pages.dev/admin` y crea el usuario administrador.

Cada `git push` a `main` vuelve a publicar la web automáticamente.

## Probar en local

Requiere Node.js:

```
npx wrangler pages dev public --d1 DB=wppt-local --compatibility-date 2026-07-01
```

y abre http://127.0.0.1:8788. Los datos locales se guardan en `.wrangler/` (no se suben a GitHub).

## Estructura

| Ruta | Descripción |
|---|---|
| `public/` | Archivos estáticos (estilos, icono, página 404) |
| `functions/` | Páginas (Cloudflare Pages Functions): `/`, `/liga`, `/admin/...` |
| `functions/_middleware.js` | Sesión de admin, creación de tablas y protección CSRF |
| `lib/` | Lógica compartida: calendario, clasificación, base de datos, sesiones y vistas |

La versión anterior en PHP + MySQL está guardada en la etiqueta `v1-php`.
