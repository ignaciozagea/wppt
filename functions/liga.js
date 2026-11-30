import { html } from '../lib/html.js';
import { query, toId } from '../lib/http.js';
import { computeStandings, getLeague, getLeagueTeams, getMatches } from '../lib/league.js';
import { page, renderCalendar, renderStandings } from '../lib/views.js';

export async function onRequestGet(ctx) {
  const db = ctx.env.DB;
  const id = toId(query(ctx, 'id'));
  const league = id ? await getLeague(db, id) : null;
  if (!league) {
    return page(ctx, 'Liga no encontrada', html`<div class="card empty">Liga no encontrada. <a href="/">Volver</a></div>`, { status: 404 });
  }

  const teams = await getLeagueTeams(db, id);
  const matches = await getMatches(db, id);
  const tab = query(ctx, 'ver') === 'calendario' ? 'calendario' : 'clasificacion';

  return page(ctx, league.name, html`
    <div class="page-head">
      <div>
        <h1>${league.name}</h1>
        <p>${league.season ? `${league.season} · ` : ''}${teams.size} parejas · Todos contra todos a doble vuelta</p>
      </div>
      ${ctx.data.admin ? html`<a class="btn btn-ghost" href="/admin/liga?id=${id}">Gestionar</a>` : ''}
    </div>

    <nav class="tabs">
      <a href="/liga?id=${id}" class="${tab === 'clasificacion' ? 'active' : ''}">Clasificación</a>
      <a href="/liga?id=${id}&amp;ver=calendario" class="${tab === 'calendario' ? 'active' : ''}">Calendario y resultados</a>
    </nav>

    ${tab === 'clasificacion'
      ? html`<div class="card">
          ${renderStandings(computeStandings(league, teams, matches))}
          <p class="legend">Victoria: ${league.points_win} pts · Derrota: ${league.points_loss} pts</p>
        </div>`
      : renderCalendar(teams, matches)}
  `);
}
