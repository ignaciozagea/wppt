import { requireAdmin } from '../../lib/auth.js';
import { html } from '../../lib/html.js';
import { getLeagues } from '../../lib/league.js';
import { leagueCards, page, pageHead } from '../../lib/views.js';

export async function onRequestGet(ctx) {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const db = ctx.env.DB;
  const [teamRow, pendingRow, playedRow] = await db.batch([
    db.prepare('SELECT COUNT(*) AS n FROM teams'),
    db.prepare('SELECT COUNT(*) AS n FROM matches WHERE played = 0'),
    db.prepare('SELECT COUNT(*) AS n FROM matches WHERE played = 1'),
  ]);
  const teamCount = teamRow.results[0].n;
  const pending = pendingRow.results[0].n;
  const played = playedRow.results[0].n;
  const leagues = await getLeagues(db);

  const stat = (href, icon, n, label, tone) => html`
    <a class="stat-card tone-${tone}" href="${href}">
      <span class="stat-icon" aria-hidden="true">${icon}</span>
      <span class="stat-n">${n}</span>
      <span class="stat-l">${label}</span>
    </a>`;

  return page(ctx, 'Panel', html`
    ${pageHead(`Hola, ${ctx.data.admin.username} 👋`, 'Esto es lo que pasa en World Padel Paquetes Tour.', html`
      <a class="btn btn-ghost" href="/admin/equipos">+ Nueva pareja</a>
      <a class="btn btn-lime" href="/admin/ligas">+ Nueva liga</a>`)}

    <div class="stats-grid">
      ${stat('/admin/equipos', '👥', teamCount, 'Parejas', 'blue')}
      ${stat('/admin/ligas', '🏆', leagues.length, 'Ligas', 'lime')}
      ${stat('/admin/ligas', '🎾', played, 'Partidos jugados', 'green')}
      ${stat('/admin/ligas', '⏳', pending, 'Partidos pendientes', 'amber')}
    </div>

    <div class="section-head"><h2>Tus ligas</h2></div>
    ${leagues.length
      ? leagueCards(leagues, (l) => `/admin/liga?id=${l.id}`)
      : html`<div class="card empty">
          <span class="ball ball-lg" aria-hidden="true"></span>
          ${teamCount < 2
            ? html`<h3>Empieza por las parejas</h3><p class="muted">Da de alta al menos 2 parejas y después crea tu primera liga.</p>
                <a class="btn btn-primary" href="/admin/equipos">Añadir parejas</a>`
            : html`<h3>Aún no hay ligas</h3><p class="muted">Ya tienes ${teamCount} parejas. ¡Crea la primera liga!</p>
                <a class="btn btn-lime" href="/admin/ligas">Crear liga</a>`}
        </div>`}
  `, { admin: true });
}
