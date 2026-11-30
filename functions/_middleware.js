import { ensureSchema } from '../lib/db.js';
import { parseCookies } from '../lib/http.js';
import { loadSession } from '../lib/auth.js';

const plain = (text, status) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

export async function onRequest(ctx) {
  const { request, env } = ctx;

  if (!env.DB) {
    return plain(
      'Falta la base de datos.\n\nEn Cloudflare: Workers & Pages > este proyecto > Settings > Bindings > Add > D1 database,\n' +
      'nombre de la variable: DB. Después vuelve a desplegar (Deployments > Retry deployment).',
      500
    );
  }

  // Protección CSRF: los formularios solo se aceptan desde esta misma web
  if (request.method === 'POST') {
    const origin = request.headers.get('Origin');
    if ((origin && origin !== new URL(request.url).origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
      return plain('Petición no permitida.', 403);
    }
  }

  try {
    await ensureSchema(env.DB);
    const cookies = parseCookies(request);
    let flashes = [];
    try {
      flashes = JSON.parse(cookies.wppt_flash || '[]');
      if (!Array.isArray(flashes)) flashes = [];
    } catch {
      flashes = [];
    }
    ctx.data.cookies = cookies;
    ctx.data.flashes = flashes;
    ctx.data.admin = await loadSession(env.DB, cookies.wppt_session);
    return await ctx.next();
  } catch (err) {
    console.error(err);
    return plain('Se ha producido un error. Inténtalo de nuevo en unos segundos.', 500);
  }
}
