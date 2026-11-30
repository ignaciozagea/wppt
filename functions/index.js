import { html } from '../lib/html.js';
import { getLeagues } from '../lib/league.js';
import { leagueCards, page } from '../lib/views.js';

export async function onRequestGet(ctx) {
  const leagues = await getLeagues(ctx.env.DB);
  return page(ctx, 'Ligas', html`
    <div class="page-head">
      <div>
        <h1>Ligas</h1>
        <p>Clasificaciones y calendarios de World Padel Paquetes Tour.</p>
      </div>
    </div>
    ${leagues.length
      ? leagueCards(leagues, (l) => `/liga?id=${l.id}`)
      : html`<div class="card empty">Todavía no hay ligas creadas.</div>`}
  `);
}
