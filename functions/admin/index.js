import { requireAdmin } from '../../lib/auth.js';
import { html } from '../../lib/html.js';
import { getLeagues } from '../../lib/league.js';
import { APP_NAME, leagueCards, page } from '../../lib/views.js';

export async function onRequestGet(ctx) {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const db = ctx.env.DB;
  const [teamRow, pendingRow] = await db.batch([
    db.prepare('SELECT COUNT(*) AS n FROM teams'),
    db.prepare('SELECT COUNT(*) AS n FROM matches WHERE played = 0'),
  ]);
  const teamCount = teamRow.results[0].n;
  const pending = pendingRow.results[0].n;
  const leagues = await getLeagues(db);

  return page(ctx, 'Panel', html`
    <div class="page-head">
      <div>
        <h1>Hola, ${ctx.data.admin.username}</h1>
        <p>Panel de administración de ${APP_NAME}.</p>
      </div>
      <div class="actions">
        <a class="btn btn-ghost" href="/admin/equipos">+ Nueva pareja</a>
        <a class="btn btn-lime" href="/admin/ligas">+ Nueva liga</a>
      </div>
    </div>

    <div class="grid grid-cards">
      <a class="card stat league-card" href="/admin/equipos"><div class="n">${teamCount}</div><div class="l">Parejas</div></a>
      <a class="card stat league-card" href="/admin/ligas"><div class="n">${leagues.length}</div><div class="l">Ligas</div></a>
      <div class="card stat"><div class="n">${pending}</div><div class="l">Partidos pendientes</div></div>
    </div>

    <h2>Ligas</h2>
    ${leagues.length
      ? leagueCards(leagues, (l) => `/admin/liga?id=${l.id}`)
      : html`<div class="card empty">${teamCount < 2
          ? html`Primero <a href="/admin/equipos">da de alta al menos 2 parejas</a> y después crea una liga.`
          : html`Aún no hay ligas. <a href="/admin/ligas">Crea la primera</a>.`}</div>`}
  `, { admin: true });
}
