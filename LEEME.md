# Cómo suena Colombia · publicación

Sitio 100 % estático (HTML, JS, JSON, MP3, JPG). No tiene servidor, base de datos, login ni formularios.

## Publicar en Cloudflare (igual que Bogotá en 3D)
1. Crea un repositorio nuevo en GitHub (por ejemplo `interfasestudio/como-suena-colombia`) y sube **solo** esta carpeta: `web/`, `wrangler.jsonc`, `.gitignore` y este archivo.
2. Conéctalo en Cloudflare → Workers → Create → Import a repository. El comando de despliegue es `npx wrangler deploy`.
3. Abre la URL `*.workers.dev` y revisa que cargue el mapa, suene un animal y se abran las áreas protegidas.

## Seguridad: lo que ya trae el sitio
- `web/_headers`: política de seguridad de contenido (solo carga archivos del propio sitio), bloqueo de que otra página meta el visor dentro de la suya, `nosniff`, HTTPS obligatorio y bloqueo de que otros sitios incrusten tus sonidos y fotos.
- `web/.well-known/security.txt`: correo para reportar fallos de seguridad.
- Sin claves, tokens ni contraseñas en el código.

## Tareas para ti (a mano)
- Activa la verificación en dos pasos (2FA) en GitHub y en Cloudflare.
- No pegues tokens en el chat ni en archivos. Si alguna vez se publicó uno, anúlalo y crea otro.
- En GitHub: Settings → Branches → protege la rama `main` (sin force-push ni borrado).
- Revisa en GitHub → Settings → Applications qué apps tienen acceso al repositorio; deja solo Cloudflare.
- Si más adelante usas un dominio propio: en Cloudflare activa Bot Fight Mode, una regla de límite de peticiones y Hotlink Protection.
