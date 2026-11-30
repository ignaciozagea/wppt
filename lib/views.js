import { html } from './html.js';
import { cookie, isSecure } from './http.js';
import { matchSets, matchWinner, roundsPerLeg } from './league.js';

export const APP_NAME = 'World Padel Paquetes Tour';
const FLASH_TYPES = new Set(['ok', 'error', 'info']);

/** Página completa con cabecera, mensajes y pie. */
export function page(ctx, title, body, { admin = false, status = 200 } = {}) {
  const me = ctx.data.admin;
  const flashes = (ctx.data.flashes || []).filter((f) => Array.isArray(f) && FLASH_TYPES.has(f[0]));

  const nav = admin && me
    ? html`<a href="/admin">Panel</a>
        <a href="/admin/equipos">Parejas</a>
        <a href="/admin/ligas">Ligas</a>
        <a href="/" target="_blank">Ver web</a>
        <form method="post" action="/admin/logout" class="inline"><button type="submit" class="nav-link nav-muted">Salir</button></form>`
    : html`<a href="/">Ligas</a>
        <a href="/admin" class="nav-muted">${me ? 'Panel admin' : 'Admin'}</a>`;

  const doc = html`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · ${APP_NAME}</title>
  <link rel="stylesheet" href="/style.css">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
</head>
<body>
<header class="topbar">
  <div class="wrap topbar-inner">
    <a class="brand" href="${admin ? '/admin' : '/'}">
      <span class="ball" aria-hidden="true"></span>
      <span class="brand-text">World Padel <strong>Paquetes Tour</strong></span>
    </a>
    <nav class="nav">${nav}</nav>
  </div>
</header>
<main class="wrap">
  ${flashes.map(([type, msg]) => html`<div class="alert alert-${type}">${msg}</div>`)}
  ${body}
</main>
<footer class="footer wrap">© ${new Date().getUTCFullYear()} ${APP_NAME}</footer>
</body>
</html>`;

  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8' });
  if (ctx.data.flashes && ctx.data.flashes.length) {
    headers.append('Set-Cookie', cookie('wppt_flash', '', { maxAge: 0, secure: isSecure(ctx) }));
  }
  return new Response(doc.s, { status, headers });
}

export function errorList(errors) {
  if (!errors.length) return '';
  return html`<div class="alert alert-error"><ul class="errors">${errors.map((e) => html`<li>${e}</li>`)}</ul></div>`;
}

export function formatDate(value) {
  if (!value) return 'Fecha por definir';
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return value;
  const days = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const [y, m, dd] = value.split('-');
  return `${days[d.getUTCDay()]} ${dd}/${m}/${y}`;
}

export function teamCell(team) {
  const players = `${team.player1} / ${team.player2}`;
  return html`<span class="team-name">${team.name}</span>${team.name !== players ? html`<span class="team-players">${players}</span>` : ''}`;
}

export function leagueCards(leagues, hrefFor) {
  return html`<div class="grid grid-cards">${leagues.map((l) => {
    const pct = l.match_count ? Math.round((l.played_count / l.match_count) * 100) : 0;
    return html`<a class="card league-card" href="${hrefFor(l)}">
      <h3>${l.name}</h3>
      <div class="muted">${l.season ? `${l.season} · ` : ''}${l.team_count} parejas</div>
      <div class="progress"><span style="width: ${pct}%"></span></div>
      <small class="muted">${l.played_count}/${l.match_count} partidos jugados</small>
    </a>`;
  })}</div>`;
}

export function renderStandings(rows) {
  if (!rows.length) return html`<p class="muted">Esta liga no tiene equipos.</p>`;
  return html`<div class="table-scroll">
  <table class="table standings">
    <thead><tr>
      <th class="num">#</th><th>Pareja</th>
      <th class="num" title="Partidos jugados">PJ</th>
      <th class="num" title="Partidos ganados">PG</th>
      <th class="num" title="Partidos perdidos">PP</th>
      <th class="num hide-sm" title="Sets a favor">SF</th>
      <th class="num hide-sm" title="Sets en contra">SC</th>
      <th class="num hide-sm" title="Juegos a favor">JF</th>
      <th class="num hide-sm" title="Juegos en contra">JC</th>
      <th class="num" title="Diferencia de juegos">±J</th>
      <th class="num pts">PTS</th>
    </tr></thead>
    <tbody>${rows.map((r, i) => {
      const diff = r.jf - r.jc;
      return html`<tr class="${i === 0 && r.pj > 0 ? 'leader' : ''}">
        <td class="num pos">${i + 1}</td>
        <td>${teamCell(r.team)}</td>
        <td class="num">${r.pj}</td><td class="num">${r.pg}</td><td class="num">${r.pp}</td>
        <td class="num hide-sm">${r.sf}</td><td class="num hide-sm">${r.sc}</td>
        <td class="num hide-sm">${r.jf}</td><td class="num hide-sm">${r.jc}</td>
        <td class="num">${diff > 0 ? `+${diff}` : diff}</td>
        <td class="num pts">${r.pts}</td>
      </tr>`;
    })}</tbody>
  </table>
  </div>
  <p class="legend">Desempate: puntos, diferencia de sets, diferencia de juegos y sets ganados.</p>`;
}

function renderResult(m) {
  if (!matchWinner(m)) return html`<span class="pending">Pendiente</span>`;
  return html`<span class="score">${matchSets(m).map(([h, a]) => html`<span class="set">${h}-${a}</span>`)}</span>`;
}

/** Calendario por jornadas, separando ida y vuelta. */
export function renderCalendar(teams, matches, { admin = false } = {}) {
  if (!matches.length) return html`<p class="muted">No hay partidos en el calendario.</p>`;

  const byRound = new Map();
  for (const m of matches) {
    if (!byRound.has(m.round)) byRound.set(m.round, []);
    byRound.get(m.round).push(m);
  }
  const perLeg = roundsPerLeg(teams.size);
  let currentLeg = 0;
  const out = [];

  for (const [round, list] of byRound) {
    const leg = list[0].leg;
    if (leg !== currentLeg) {
      currentLeg = leg;
      out.push(html`<h3 class="leg-title">${leg === 1 ? 'Primera vuelta (ida)' : 'Segunda vuelta (vuelta)'}</h3>`);
    }
    const playing = new Set();
    const dates = new Set();
    for (const m of list) {
      playing.add(m.home_team_id);
      playing.add(m.away_team_id);
      dates.add(m.match_date ?? '');
    }
    const resting = [...teams.values()].filter((t) => !playing.has(t.id));
    const sharedDate = dates.size === 1 ? [...dates][0] : null;
    const played = list.filter((m) => m.played).length;

    out.push(html`<section class="round card" id="jornada-${round}">
      <header class="round-head">
        <h4>Jornada ${round} <span class="round-sub">(${leg === 1 ? round : round - perLeg}ª de ${leg === 1 ? 'ida' : 'vuelta'})</span></h4>
        <span class="round-meta">${sharedDate !== null ? `${formatDate(sharedDate)} · ` : ''}${played}/${list.length} jugados</span>
      </header>
      <ul class="matches">${list.map((m) => {
        const home = teams.get(m.home_team_id);
        const away = teams.get(m.away_team_id);
        if (!home || !away) return '';
        const w = matchWinner(m);
        return html`<li class="match ${w ? 'is-played' : ''}">
          <div class="side home ${w === 'home' ? 'win' : ''}">${teamCell(home)}</div>
          <div class="result">
            ${renderResult(m)}
            ${sharedDate === null ? html`<span class="m-date">${formatDate(m.match_date)}</span>` : ''}
          </div>
          <div class="side away ${w === 'away' ? 'win' : ''}">${teamCell(away)}</div>
          ${admin ? html`<a class="btn btn-sm ${w ? 'btn-ghost' : 'btn-primary'} m-edit" href="/admin/partido?id=${m.id}">${w ? 'Editar' : 'Resultado'}</a>` : ''}
        </li>`;
      })}</ul>
      ${resting.length ? html`<p class="resting">Descansa: ${resting.map((t) => t.name).join(', ')}</p>` : ''}
    </section>`);
  }
  return html`${out}`;
}
