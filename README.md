# World Padel Paquetes Tour

Aplicación web para gestionar ligas de pádel por parejas.

- El administrador da de alta las parejas (equipos de 2 jugadores).
- Crea ligas con calendario automático **todos contra todos a doble vuelta** (ida y vuelta, con descanso si el número de parejas es impar).
- Introduce los resultados por sets (incluido super tie-break) y la clasificación se calcula sola.
- Web pública con clasificación, calendario y resultados.

## Requisitos
- PHP 8.1 o superior con PDO MySQL
- MySQL / MariaDB (por ejemplo, XAMPP)

## Instalación
1. Copia la carpeta en `htdocs` (por ejemplo, `C:\xampp\htdocs\WPPT`).
2. Revisa los datos de conexión en `includes/config.php`.
3. Abre `http://localhost/WPPT/admin/` y crea el usuario administrador.
   La base de datos `wppt` y sus tablas se crean automáticamente.

## Estructura
| Ruta | Descripción |
|---|---|
| `index.php`, `liga.php` | Web pública (ligas, clasificación, calendario) |
| `admin/` | Panel de administración (parejas, ligas, resultados) |
| `includes/` | Configuración, base de datos y lógica (calendario y clasificación) |
| `assets/style.css` | Estilos |
