import { requireAdmin } from '../../lib/auth.js';
import { html } from '../../lib/html.js';
import { query, readForm, redirect, textLen, toId, toInt } from '../../lib/http.js';
import {
  computeStandings, getLeague, getLeagueTeams, getMatches, isValidDate, matchInserts, roundsPerLeg, shuffle,
} from '../../lib/league.js';
import { page, pageHead, renderCalendar, renderPodium, renderStandings } from '../../lib/views.js';

async function loadLeague(ctx) {
  const id = toId(query(ctx, 'id'));
  return id ? getLeague(ctx.env.DB, id) : null;
}

export async function onRequestGet(ctx) {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const league = await loadLeague(ctx);
  if (!league) return redirect(ctx, '/admin/ligas', ['error', 'Liga no encontrada.']);

  const db = ctx.env.DB;
  const id = league.id;
  const teams = await getLeagueTeams(db, id);
  const matches = await getMatches(db, id);
  const played = matches.filter((m) => m.played).length;
  const standings = computeStandings(league, teams, matches);

  return page(ctx, league.name, html`
    ${pageHead(league.name,
      `${league.season ? `${league.season} · ` : ''}${teams.size} parejas · ${roundsPerLeg(teams.size) * 2} jornadas · ${played}/${matches.length} partidos jugados`,
      html`<a class="btn btn-ghost" href="/liga?id=${id}" target="_blank">Ver página pública ↗</a>`)}

    <div class="section-head"><h2>Clasificación</h2></div>
    ${renderPodium(standings)}
    <div class="card card-flush">
      ${renderStandings(standings)}
    </div>

    <div class="section-head"><h2>Calendario</h2><span class="muted">Pulsa «Poner resultado» en cada partido</span></div>
    ${renderCalendar(teams, matches, { admin: true })}

    <div class="section-head"><h2>Ajustes</h2></div>
    <div class="grid grid-cards">
      <div class="card">
        <h3 style="margin-top:0">Datos de la liga</h3>
        <form method="post" action="/admin/liga?id=${id}">
          <input type="hidden" name="action" value="settings">
          <div class="field"><label>Nombre</label><input type="text" name="name" value="${league.name}" required maxlength="120"></div>
          <div class="field"><label>Temporada</label><input type="text" name="season" value="${league.season || ''}" maxlength="50"></div>
          <div class="row">
            <div class="field"><label>Pts victoria</label><input type="number" name="points_win" value="${league.points_win}" min="0" max="10"></div>
            <div class="field"><label>Pts derrota con 1 set</label><input type="number" name="points_loss_set" value="${league.points_loss_set}" min="0" max="10"></div>
            <div class="field"><label>Pts derrota sin set</label><input type="number" name="points_loss" value="${league.points_loss}" min="0" max="10"></div>
          </div>
          <p class="legend" style="margin:-6px 0 14px">Al cambiar los puntos, la clasificación se recalcula con todos los resultados.</p>
          <button class="btn btn-primary" type="submit">Guardar</button>
        </form>
      </div>

      <div class="card">
        <h3 style="margin-top:0">Regenerar calendario</h3>
        <p class="muted">Vuelve a sortear los enfrentamientos y recalcula las fechas. <strong>Se borrarán todos los resultados.</strong></p>
        <form method="post" action="/admin/liga?id=${id}" onsubmit="return confirm('Se borrarán todos los resultados de esta liga. ¿Continuar?')">
          <input type="hidden" name="action" value="regenerate">
          <div class="field"><label>Fecha 1ª jornada</label><input type="date" name="start_date" value="${league.start_date || ''}"></div>
          <div class="field"><label>Días entre jornadas</label><input type="number" name="days_between" value="${league.days_between}" min="1" max="60"></div>
          <button class="btn btn-danger" type="submit">Regenerar calendario</button>
        </form>
      </div>

      <div class="card">
        <h3 style="margin-top:0">Eliminar liga</h3>
        <p class="muted">Borra la liga, su calendario y sus resultados. Las parejas no se borran.</p>
        <form method="post" action="/admin/liga?id=${id}" onsubmit="return confirm('¿Eliminar definitivamente esta liga?')">
          <input type="hidden" name="action" value="delete">
          <button class="btn btn-danger" type="submit">Eliminar liga</button>
        </form>
      </div>
    </div>`, { admin: true });
}

export async function onRequestPost(ctx) {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const league = await loadLeague(ctx);
  if (!league) return redirect(ctx, '/admin/ligas', ['error', 'Liga no encontrada.']);

  const db = ctx.env.DB;
  const id = league.id;
  const back = `/admin/liga?id=${id}`;
  const f = await readForm(ctx.request);
  const action = f.str('action');

  if (action === 'settings') {
    const name = f.str('name');
    const season = f.str('season');
    const pw = toInt(f.str('points_win'), -1);
    const pls = toInt(f.str('points_loss_set'), -1);
    const pl = toInt(f.str('points_loss'), -1);
    if (!name || textLen(name) > 120 || textLen(season) > 50 || [pw, pls, pl].some((p) => p < 0 || p > 10)) {
      return redirect(ctx, back, ['error', 'Revisa los datos: nombre obligatorio y puntos entre 0 y 10.']);
    }
    await db.prepare('UPDATE leagues SET name = ?, season = ?, points_win = ?, points_loss_set = ?, points_loss = ? WHERE id = ?')
      .bind(name, season || null, pw, pls, pl, id).run();
    return redirect(ctx, back, ['ok', 'Datos de la liga actualizados.']);
  }

  if (action === 'regenerate') {
    const start = f.str('start_date');
    const days = toInt(f.str('days_between'), 0);
    if ((start && !isValidDate(start)) || days < 1 || days > 60) {
      return redirect(ctx, back, ['error', 'Fecha o días entre jornadas no válidos.']);
    }
    const ids = shuffle([...(await getLeagueTeams(db, id)).keys()]);
    // batch = una única transacción: o se aplica todo o nada
    await db.batch([
      db.prepare('DELETE FROM matches WHERE league_id = ?').bind(id),
      db.prepare('UPDATE leagues SET start_date = ?, days_between = ? WHERE id = ?').bind(start || null, days, id),
      ...matchInserts(db, id, ids, start || null, days),
    ]);
    return redirect(ctx, back, ['ok', 'Calendario regenerado.']);
  }

  if (action === 'delete') {
    await db.prepare('DELETE FROM leagues WHERE id = ?').bind(id).run();
    return redirect(ctx, '/admin/ligas', ['ok', `Liga «${league.name}» eliminada.`]);
  }

  return redirect(ctx, back);
}
