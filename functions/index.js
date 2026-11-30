import { html } from '../lib/html.js';
import { getLeagues } from '../lib/league.js';
import { hero, leagueCards, page } from '../lib/views.js';

export async function onRequestGet(ctx) {
  const db = ctx.env.DB;
  const leagues = await getLeagues(db);
  const teams = await db.prepare('SELECT COUNT(DISTINCT team_id) AS n FROM league_teams').first();
  const played = leagues.reduce((sum, l) => sum + l.played_count, 0);

  return page(ctx, 'Ligas', html`
    <div class="section-head">
      <h2>Ligas</h2>
      <span class="muted">${leagues.length} ${leagues.length === 1 ? 'liga' : 'ligas'}</span>
    </div>
    ${leagues.length
      ? leagueCards(leagues, (l) => `/liga?id=${l.id}`)
      : html`<div class="card empty">
          <span class="ball ball-lg" aria-hidden="true"></span>
          <h3>Todavía no hay ligas</h3>
          <p class="muted">Muy pronto podrás seguir aquí las clasificaciones y los resultados.</p>
        </div>`}
  `, {
    hero: hero({
      kicker: 'Temporada en juego',
      title: 'World Padel Paquetes Tour',
      subtitle: 'Clasificaciones, calendario y resultados de todas nuestras ligas de pádel por parejas.',
      stats: [[leagues.length, 'Ligas'], [teams.n, 'Parejas'], [played, 'Partidos jugados']],
    }),
  });
}
