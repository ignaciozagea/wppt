import { requireAdmin } from '../../lib/auth.js';
import { html, raw } from '../../lib/html.js';
import { readForm, redirect, textLen, toId, toInt } from '../../lib/http.js';
import { getLeagues, isValidDate, leagueTeamInserts, matchInserts, roundsPerLeg, shuffle } from '../../lib/league.js';
import { errorList, page, teamCell } from '../../lib/views.js';

const DEFAULTS = {
  name: '', season: '', start_date: '', days_between: 7,
  points_win: 3, points_loss_set: 1, points_loss: 0, team_ids: [], shuffle: true,
};

const SCRIPT = raw(`<script>
(function () {
  const form = document.getElementById('league-form');
  if (!form) return;
  const boxes = form.querySelectorAll('input[name="team_ids"]');
  const summary = document.getElementById('summary');
  const count = document.getElementById('sel-count');
  function update() {
    const n = [...boxes].filter(b => b.checked).length;
    count.textContent = '(' + n + ' seleccionadas)';
    if (n < 2) { summary.textContent = 'Selecciona al menos 2 parejas.'; return; }
    const perLeg = n % 2 === 0 ? n - 1 : n;
    summary.textContent = 'Se generarán ' + perLeg * 2 + ' jornadas (' + perLeg + ' de ida + ' + perLeg +
      ' de vuelta) y ' + n * (n - 1) + ' partidos.' + (n % 2 ? ' Como el número es impar, cada jornada descansa una pareja.' : '');
  }
  boxes.forEach(b => b.addEventListener('change', update));
  form.querySelectorAll('[data-select]').forEach(btn => btn.addEventListener('click', () => {
    boxes.forEach(b => { b.checked = btn.dataset.select === 'all'; });
    update();
  }));
  update();
})();
</script>`);

async function view(ctx, form = DEFAULTS, errors = []) {
  const db = ctx.env.DB;
  const { results: teams } = await db.prepare('SELECT * FROM teams ORDER BY name COLLATE NOCASE').all();
  const leagues = await getLeagues(db);
  const selected = new Set(form.team_ids);

  return page(ctx, 'Ligas', html`
    <div class="page-head">
      <div>
        <h1>Ligas</h1>
        <p>Crea una liga: todos contra todos a doble vuelta (ida y vuelta).</p>
      </div>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <h2>Nueva liga</h2>
        ${errorList(errors)}
        ${teams.length < 2
          ? html`<div class="alert alert-info">Necesitas al menos 2 parejas. <a href="/admin/equipos">Añádelas aquí</a>.</div>`
          : html`
        <form method="post" action="/admin/ligas" id="league-form">
          <div class="field">
            <label for="name">Nombre de la liga</label>
            <input type="text" id="name" name="name" value="${form.name}" required maxlength="120" placeholder="Ej.: Liga Invierno">
          </div>
          <div class="field">
            <label for="season">Temporada <small>(opcional)</small></label>
            <input type="text" id="season" name="season" value="${form.season}" maxlength="50" placeholder="Ej.: 2026/27">
          </div>
          <div class="row">
            <div class="field">
              <label for="start_date">Fecha 1ª jornada <small>(opcional)</small></label>
              <input type="date" id="start_date" name="start_date" value="${form.start_date}">
            </div>
            <div class="field">
              <label for="days_between">Días entre jornadas</label>
              <input type="number" id="days_between" name="days_between" value="${form.days_between}" min="1" max="60">
            </div>
          </div>
          <div class="row">
            <div class="field">
              <label for="points_win">Pts victoria</label>
              <input type="number" id="points_win" name="points_win" value="${form.points_win}" min="0" max="10">
            </div>
            <div class="field">
              <label for="points_loss_set">Pts derrota con 1 set</label>
              <input type="number" id="points_loss_set" name="points_loss_set" value="${form.points_loss_set}" min="0" max="10">
            </div>
            <div class="field">
              <label for="points_loss">Pts derrota sin set</label>
              <input type="number" id="points_loss" name="points_loss" value="${form.points_loss}" min="0" max="10">
            </div>
          </div>
          <div class="field">
            <label>Parejas participantes <small id="sel-count"></small></label>
            <div class="actions" style="margin-bottom:8px">
              <button type="button" class="btn btn-sm btn-ghost" data-select="all">Todas</button>
              <button type="button" class="btn btn-sm btn-ghost" data-select="none">Ninguna</button>
            </div>
            <div class="checklist">${teams.map((t) => html`
              <label>
                <input type="checkbox" name="team_ids" value="${t.id}" ${selected.has(t.id) ? 'checked' : ''}>
                <span>${teamCell(t)}</span>
              </label>`)}
            </div>
          </div>
          <div class="field">
            <label class="check-inline"><input type="checkbox" name="shuffle" value="1" ${form.shuffle ? 'checked' : ''}> Sortear el orden de los enfrentamientos</label>
          </div>
          <p class="muted" id="summary"></p>
          <button class="btn btn-lime" type="submit">Crear liga y generar calendario</button>
        </form>
        ${SCRIPT}`}
      </div>

      <div class="card">
        <h2>Ligas creadas (${leagues.length})</h2>
        ${!leagues.length ? html`<p class="muted">Todavía no hay ligas.</p>` : html`
          <div class="table-scroll">
          <table class="table">
            <thead><tr><th>Liga</th><th class="num">Parejas</th><th>Jugados</th><th></th></tr></thead>
            <tbody>${leagues.map((l) => html`
              <tr>
                <td><span class="team-name">${l.name}</span><span class="team-players">${l.season || ''}</span></td>
                <td class="num">${l.team_count}</td>
                <td>${l.played_count}/${l.match_count}</td>
                <td><a class="btn btn-sm btn-ghost" href="/admin/liga?id=${l.id}">Gestionar</a></td>
              </tr>`)}
            </tbody>
          </table>
          </div>`}
      </div>
    </div>`, { admin: true });
}

export async function onRequestGet(ctx) {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;
  return view(ctx);
}

export async function onRequestPost(ctx) {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const db = ctx.env.DB;
  const f = await readForm(ctx.request);
  const form = {
    name: f.str('name'),
    season: f.str('season'),
    start_date: f.str('start_date'),
    days_between: toInt(f.str('days_between'), 7),
    points_win: toInt(f.str('points_win'), 3),
    points_loss_set: toInt(f.str('points_loss_set'), 1),
    points_loss: toInt(f.str('points_loss'), 0),
    team_ids: [...new Set(f.all('team_ids').map(toId).filter(Boolean))],
    shuffle: f.has('shuffle'),
  };

  const errors = [];
  if (!form.name || textLen(form.name) > 120) errors.push('El nombre de la liga es obligatorio (máx. 120 caracteres).');
  if (textLen(form.season) > 50) errors.push('La temporada no puede superar 50 caracteres.');
  if (form.start_date && !isValidDate(form.start_date)) errors.push('La fecha de inicio no es válida.');
  if (form.days_between < 1 || form.days_between > 60) errors.push('Los días entre jornadas deben estar entre 1 y 60.');
  if ([form.points_win, form.points_loss_set, form.points_loss].some((p) => p < 0 || p > 10)) errors.push('Los puntos deben estar entre 0 y 10.');

  // Solo parejas que existen
  let ids = [];
  if (form.team_ids.length) {
    const { results } = await db.prepare(`SELECT id FROM teams WHERE id IN (${form.team_ids.join(',')})`).all();
    ids = results.map((r) => r.id);
  }
  if (ids.length < 2) errors.push('Selecciona al menos 2 parejas.');
  if (errors.length) return view(ctx, form, errors);

  if (form.shuffle) ids = shuffle(ids);
  const res = await db.prepare(
    `INSERT INTO leagues (name, season, start_date, days_between, points_win, points_loss_set, points_loss)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(form.name, form.season || null, form.start_date || null, form.days_between,
    form.points_win, form.points_loss_set, form.points_loss).run();
  const leagueId = res.meta.last_row_id;

  try {
    await db.batch([
      ...leagueTeamInserts(db, leagueId, ids),
      ...matchInserts(db, leagueId, ids, form.start_date || null, form.days_between),
    ]);
  } catch (err) {
    await db.prepare('DELETE FROM leagues WHERE id = ?').bind(leagueId).run();
    throw err;
  }

  const n = ids.length;
  return redirect(ctx, `/admin/liga?id=${leagueId}`,
    ['ok', `Liga creada: ${n} parejas, ${roundsPerLeg(n) * 2} jornadas y ${n * (n - 1)} partidos.`]);
}
