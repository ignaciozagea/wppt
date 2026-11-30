import { html } from '../lib/html.js';
import { query, toId } from '../lib/http.js';
import { computeStandings, getLeague, getLeagueTeams, getMatches, roundsPerLeg } from '../lib/league.js';
import { hero, page, renderCalendar, renderPodium, renderStandings } from '../lib/views.js';

export async function onRequestGet(ctx) {
  const db = ctx.env.DB;
  const id = toId(query(ctx, 'id'));
  const league = id ? await getLeague(db, id) : null;
  if (!league) {
    return page(ctx, 'Liga no encontrada', html`<div class="card empty">
      <h3>Liga no encontrada</h3><p><a class="btn btn-primary" href="/">Ver todas las ligas</a></p></div>`, { status: 404 });
  }

  const teams = await getLeagueTeams(db, id);
  const matches = await getMatches(db, id);
  const standings = computeStandings(league, teams, matches);
  const played = matches.filter((m) => m.played).length;
  const pct = matches.length ? Math.round((played / matches.length) * 100) : 0;
  const tab = query(ctx, 'ver') === 'calendario' ? 'calendario' : 'clasificacion';

  return page(ctx, league.name, html`
    <nav class="tabs" aria-label="Secciones de la liga">
      <a href="/liga?id=${id}" class="${tab === 'clasificacion' ? 'active' : ''}">🏆 Clasificación</a>
      <a href="/liga?id=${id}&amp;ver=calendario" class="${tab === 'calendario' ? 'active' : ''}">📅 Calendario<span class="hide-xs"> y resultados</span></a>
    </nav>

    ${tab === 'clasificacion'
      ? html`
        ${renderPodium(standings)}
        <div class="card card-flush">
          ${renderStandings(standings)}
        </div>
        <p class="legend center">Victoria: ${league.points_win} pts · Derrota ganando un set: ${league.points_loss_set} pts · Derrota sin ganar set: ${league.points_loss} pts</p>`
      : renderCalendar(teams, matches)}
  `, {
    hero: hero({
      kicker: league.season || 'Liga',
      title: league.name,
      subtitle: 'Todos contra todos a doble vuelta',
      chips: [`${teams.size} parejas`, `${roundsPerLeg(teams.size) * 2} jornadas`, `${pct}% jugado`],
      actions: ctx.data.admin ? html`<a class="btn btn-lime" href="/admin/liga?id=${id}">Gestionar liga</a>` : '',
      stats: [[played, 'Jugados'], [matches.length - played, 'Pendientes']],
    }),
  });
}
