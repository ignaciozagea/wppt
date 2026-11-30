import { requireAdmin } from '../../lib/auth.js';
import { html } from '../../lib/html.js';
import { query, readForm, redirect, toId } from '../../lib/http.js';
import { getLeague, getLeagueTeams, isValidDate } from '../../lib/league.js';
import { errorList, page, teamCell } from '../../lib/views.js';

const FIELDS = ['s1_home', 's1_away', 's2_home', 's2_away', 's3_home', 's3_away'];

async function load(ctx) {
  const db = ctx.env.DB;
  const id = toId(query(ctx, 'id'));
  const match = id ? await db.prepare('SELECT * FROM matches WHERE id = ?').bind(id).first() : null;
  if (!match) return null;
  const league = await getLeague(db, match.league_id);
  const teams = await getLeagueTeams(db, league.id);
  return {
    match,
    league,
    home: teams.get(match.home_team_id),
    away: teams.get(match.away_team_id),
    back: `/admin/liga?id=${league.id}#jornada-${match.round}`,
  };
}

function view(ctx, { match, league, home, away, back }, values, errors = []) {
  const setInputs = (side) => [1, 2, 3].map((i) => html`
    <td><input type="number" min="0" max="99" name="s${i}_${side}" value="${values[`s${i}_${side}`]}" ${i === 1 && side === 'home' ? 'autofocus' : ''}></td>`);

  return page(ctx, 'Resultado', html`
    <div class="page-head">
      <div>
        <h1>Jornada ${match.round}</h1>
        <p>${league.name} · ${match.leg === 1 ? 'Ida' : 'Vuelta'}</p>
      </div>
      <a class="btn btn-ghost" href="${back}">← Volver al calendario</a>
    </div>

    <div class="card" style="max-width:620px">
      <div class="versus">
        <div>${teamCell(home)}<small class="muted">Local</small></div>
        <div class="vs">VS</div>
        <div>${teamCell(away)}<small class="muted">Visitante</small></div>
      </div>

      ${errorList(errors)}

      <form method="post" action="/admin/partido?id=${match.id}">
        <input type="hidden" name="action" value="save">
        <table class="sets-table">
          <thead><tr><th></th><th>Set 1</th><th>Set 2</th><th>Set 3</th></tr></thead>
          <tbody>
            <tr><td>${home.name}</td>${setInputs('home')}</tr>
            <tr><td>${away.name}</td>${setInputs('away')}</tr>
          </tbody>
        </table>
        <p class="legend" style="text-align:center;margin-bottom:16px">El 3er set solo si van 1-1. Si es super tie-break, pon los puntos (ej. 10-8).</p>

        <div class="field" style="max-width:220px">
          <label for="match_date">Fecha del partido</label>
          <input type="date" id="match_date" name="match_date" value="${values.match_date}">
        </div>

        <div class="actions">
          <button class="btn btn-primary" type="submit">Guardar</button>
          <a class="btn btn-ghost" href="${back}">Cancelar</a>
        </div>
      </form>

      ${match.played ? html`
        <form method="post" action="/admin/partido?id=${match.id}" style="margin-top:14px" onsubmit="return confirm('¿Borrar el resultado de este partido?')">
          <input type="hidden" name="action" value="clear">
          <button class="btn btn-sm btn-danger" type="submit">Borrar resultado</button>
        </form>` : ''}
    </div>`, { admin: true });
}

export async function onRequestGet(ctx) {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const data = await load(ctx);
  if (!data) return redirect(ctx, '/admin/ligas', ['error', 'Partido no encontrado.']);

  const values = { match_date: data.match.match_date || '' };
  for (const k of FIELDS) values[k] = data.match[k] === null ? '' : String(data.match[k]);
  return view(ctx, data, values);
}

export async function onRequestPost(ctx) {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const data = await load(ctx);
  if (!data) return redirect(ctx, '/admin/ligas', ['error', 'Partido no encontrado.']);

  const db = ctx.env.DB;
  const f = await readForm(ctx.request);

  if (f.str('action') === 'clear') {
    await db.prepare(
      `UPDATE matches SET s1_home = NULL, s1_away = NULL, s2_home = NULL, s2_away = NULL,
       s3_home = NULL, s3_away = NULL, played = 0 WHERE id = ?`
    ).bind(data.match.id).run();
    return redirect(ctx, data.back, ['ok', 'Resultado borrado.']);
  }

  const values = { match_date: f.str('match_date') };
  for (const k of FIELDS) values[k] = f.str(k);

  const errors = [];
  if (values.match_date && !isValidDate(values.match_date)) errors.push('La fecha no es válida.');

  // Validar cada set
  const sets = {};
  for (const i of [1, 2, 3]) {
    const h = values[`s${i}_home`];
    const a = values[`s${i}_away`];
    sets[i] = null;
    if (h === '' && a === '') continue;
    if (h === '' || a === '') errors.push(`Set ${i}: faltan los juegos de una de las parejas.`);
    else if (!/^\d{1,2}$/.test(h) || !/^\d{1,2}$/.test(a)) errors.push(`Set ${i}: los juegos deben ser números entre 0 y 99.`);
    else if (Number(h) === Number(a)) errors.push(`Set ${i}: un set no puede terminar en empate.`);
    else sets[i] = [Number(h), Number(a)];
  }

  const hasAny = FIELDS.some((k) => values[k] !== '');
  let played = 0;
  if (!errors.length && hasAny) {
    if (!sets[1] || !sets[2]) {
      errors.push('Introduce al menos el 1er y 2º set.');
    } else {
      const homeWins = (sets[1][0] > sets[1][1] ? 1 : 0) + (sets[2][0] > sets[2][1] ? 1 : 0);
      if (homeWins === 1 && !sets[3]) errors.push('Van 1-1 en sets: falta el 3er set (o super tie-break).');
      else if (homeWins !== 1 && sets[3]) errors.push('El partido se decidió en dos sets: deja el 3er set vacío.');
      else played = 1;
    }
  }
  if (errors.length) return view(ctx, data, values, errors);

  const v = (i, side) => (sets[i] ? sets[i][side] : null);
  await db.prepare(
    `UPDATE matches SET match_date = ?, s1_home = ?, s1_away = ?, s2_home = ?, s2_away = ?,
     s3_home = ?, s3_away = ?, played = ? WHERE id = ?`
  ).bind(values.match_date || null, v(1, 0), v(1, 1), v(2, 0), v(2, 1), v(3, 0), v(3, 1), played, data.match.id).run();

  return redirect(ctx, data.back, ['ok', played ? 'Resultado guardado.' : 'Partido actualizado.']);
}
