import { html, raw } from './html.js';
import { cookie, isSecure } from './http.js';
import { matchSets, matchWinner, roundsPerLeg } from './league.js';

export const APP_NAME = 'World Padel Paquetes Tour';
const FLASH_TYPES = new Set(['ok', 'error', 'info']);

const ICONS = {
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/></svg>',
};

/** Página completa con cabecera, mensajes y pie. */
export function page(ctx, title, body, { admin = false, status = 200, hero = '' } = {}) {
  const me = ctx.data.admin;
  const path = new URL(ctx.request.url).pathname;
  const flashes = (ctx.data.flashes || []).filter((f) => Array.isArray(f) && FLASH_TYPES.has(f[0]));
  const link = (href, label, exact = false) => {
    const active = exact ? path === href : path === href || path.startsWith(`${href}/`) || path.startsWith(href.replace(/s$/, ''));
    return html`<a href="${href}" class="${active ? 'active' : ''}">${label}</a>`;
  };

  const nav = admin && me
    ? html`${link('/admin', 'Panel', true)}
        ${link('/admin/equipos', 'Parejas')}
        ${link('/admin/ligas', 'Ligas')}
        <a href="/" target="_blank" class="nav-muted">Ver web ↗</a>
        <form method="post" action="/admin/logout" class="inline"><button type="submit" class="nav-link nav-muted">Salir</button></form>`
    : html`<a href="/" class="${path === '/' || path === '/liga' ? 'active' : ''}">Ligas</a>
        <a href="/admin" class="nav-cta">${me ? 'Panel admin' : 'Acceso admin'}</a>`;

  const doc = html`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0a1a3a">
  <title>${title} · ${APP_NAME}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap">
  <link rel="stylesheet" href="/style.css">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
</head>
<body class="${admin ? 'is-admin' : 'is-public'}">
<header class="topbar">
  <div class="wrap topbar-inner">
    <a class="brand" href="${admin ? '/admin' : '/'}">
      <span class="ball" aria-hidden="true"></span>
      <span class="brand-text"><span class="brand-top">World Padel</span><strong>Paquetes Tour</strong></span>
      ${admin ? html`<span class="brand-badge">Admin</span>` : ''}
    </a>
    <nav class="nav">${nav}</nav>
  </div>
</header>
${hero}
<main class="wrap main">
  ${flashes.map(([type, msg]) => html`<div class="alert alert-${type}" role="status"><span class="alert-icon">${raw(ICONS[type])}</span><span>${msg}</span></div>`)}
  ${body}
</main>
<footer class="footer">
  <div class="wrap footer-inner">
    <span class="footer-brand"><span class="ball ball-sm" aria-hidden="true"></span> ${APP_NAME}</span>
    <span>© ${new Date().getUTCFullYear()}</span>
  </div>
</footer>
</body>
</html>`;

  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8' });
  if (ctx.data.flashes && ctx.data.flashes.length) {
    headers.append('Set-Cookie', cookie('wppt_flash', '', { maxAge: 0, secure: isSecure(ctx) }));
  }
  return new Response(doc.s, { status, headers });
}

/** Cabecera grande con fondo de pista de pádel. */
export function hero({ kicker = '', title, subtitle = '', chips = [], actions = '', stats = [] }) {
  return html`<section class="hero court">
    <div class="wrap hero-inner">
      <div class="hero-text">
        ${kicker ? html`<span class="kicker">${kicker}</span>` : ''}
        <h1>${title}</h1>
        ${subtitle ? html`<p class="hero-sub">${subtitle}</p>` : ''}
        ${chips.length ? html`<div class="chips">${chips.map((c) => html`<span class="chip">${c}</span>`)}</div>` : ''}
        ${actions ? html`<div class="hero-actions">${actions}</div>` : ''}
      </div>
      ${stats.length ? html`<div class="hero-stats">${stats.map(([n, l]) => html`
        <div class="hero-stat"><span class="n">${n}</span><span class="l">${l}</span></div>`)}</div>` : ''}
    </div>
  </section>`;
}

export function pageHead(title, subtitle = '', actions = '') {
  return html`<div class="page-head">
    <div>
      <h1>${title}</h1>
      ${subtitle ? html`<p>${subtitle}</p>` : ''}
    </div>
    ${actions ? html`<div class="actions">${actions}</div>` : ''}
  </div>`;
}

export function errorList(errors) {
  if (!errors.length) return '';
  return html`<div class="alert alert-error" role="alert"><span class="alert-icon">${raw(ICONS.error)}</span>
    <ul class="errors">${errors.map((e) => html`<li>${e}</li>`)}</ul></div>`;
}

export function formatDate(value) {
  if (!value) return 'Fecha por definir';
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return value;
  const days = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function initials(team) {
  const first = (s) => [...String(s).trim()][0] || '';
  return (first(team.player1) + first(team.player2)).toUpperCase();
}

export function avatar(team) {
  return html`<span class="avatar" style="--h:${(team.id * 47) % 360}" aria-hidden="true">${initials(team)}</span>`;
}

export function teamCell(team, { withAvatar = true } = {}) {
  const players = `${team.player1} / ${team.player2}`;
  return html`<span class="team">
    ${withAvatar ? avatar(team) : ''}
    <span class="team-text">
      <span class="team-name">${team.name}</span>
      ${team.name !== players ? html`<span class="team-players">${players}</span>` : ''}
    </span>
  </span>`;
}

export function leagueCards(leagues, hrefFor) {
  return html`<div class="grid grid-cards">${leagues.map((l) => {
    const pct = l.match_count ? Math.round((l.played_count / l.match_count) * 100) : 0;
    const status = pct === 100 ? 'Finalizada' : l.played_count ? 'En juego' : 'Por empezar';
    return html`<a class="league-card" href="${hrefFor(l)}">
      <div class="league-card-top court">
        <span class="status status-${pct === 100 ? 'done' : l.played_count ? 'live' : 'soon'}">${status}</span>
        <span class="league-card-ball ball" aria-hidden="true"></span>
      </div>
      <div class="league-card-body">
        <h3>${l.name}</h3>
        <div class="muted">${l.season ? `${l.season} · ` : ''}${l.team_count} parejas · ${roundsPerLeg(l.team_count) * 2} jornadas</div>
        <div class="progress-row">
          <div class="progress"><span style="width: ${pct}%"></span></div>
          <strong>${pct}%</strong>
        </div>
        <small class="muted">${l.played_count} de ${l.match_count} partidos jugados</small>
      </div>
      <span class="league-card-go" aria-hidden="true">→</span>
    </a>`;
  })}</div>`;
}

const MEDALS = ['gold', 'silver', 'bronze'];

/** Podio con los tres primeros (solo cuando ya hay partidos jugados). */
export function renderPodium(rows) {
  if (!rows.length || rows[0].pj === 0) return '';
  const top = rows.slice(0, 3);
  const order = top.length === 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : [top[0]];
  return html`<div class="podium podium-${top.length}">${order.map((r) => {
    const pos = top.indexOf(r);
    return html`<div class="podium-step step-${pos + 1}">
      <div class="podium-card">
        <span class="medal medal-${MEDALS[pos]}">${pos + 1}</span>
        ${avatar(r.team)}
        <span class="podium-name">${r.team.name}</span>
        <span class="podium-pts"><strong>${r.pts}</strong> pts</span>
        <span class="podium-rec">${r.pg}G · ${r.pp}P</span>
      </div>
      <div class="podium-base"></div>
    </div>`;
  })}</div>`;
}

export function renderStandings(rows) {
  if (!rows.length) return html`<p class="muted">Esta liga no tiene equipos.</p>`;
  return html`<div class="table-scroll">
  <table class="table standings">
    <thead><tr>
      <th class="num">#</th><th>Pareja</th>
      <th class="num" title="Partidos jugados">PJ</th>
      <th class="num hide-xs" title="Partidos ganados">PG</th>
      <th class="num hide-xs" title="Partidos perdidos">PP</th>
      <th class="num hide-sm" title="Sets a favor - en contra">Sets</th>
      <th class="num hide-sm" title="Juegos a favor - en contra">Juegos</th>
      <th class="num hide-xs" title="Diferencia de juegos">±J</th>
      <th class="hide-sm" title="Últimos 5 partidos">Racha</th>
      <th class="num pts">PTS</th>
    </tr></thead>
    <tbody>${rows.map((r, i) => {
      const diff = r.jf - r.jc;
      const medal = r.pj > 0 && i < 3 ? `pos-${MEDALS[i]}` : '';
      return html`<tr>
        <td class="num"><span class="pos ${medal}">${i + 1}</span></td>
        <td>${teamCell(r.team)}</td>
        <td class="num">${r.pj}</td><td class="num hide-xs">${r.pg}</td><td class="num hide-xs">${r.pp}</td>
        <td class="num hide-sm">${r.sf}-${r.sc}</td>
        <td class="num hide-sm">${r.jf}-${r.jc}</td>
        <td class="num hide-xs ${diff > 0 ? 'pos-diff' : diff < 0 ? 'neg-diff' : ''}">${diff > 0 ? `+${diff}` : diff}</td>
        <td class="hide-sm"><span class="form">${r.form.length
          ? r.form.slice(-5).map((f) => html`<span class="form-dot form-${f}" title="${f === 'G' ? 'Ganado' : 'Perdido'}">${f}</span>`)
          : html`<span class="muted">—</span>`}</span></td>
        <td class="num"><span class="pts-badge">${r.pts}</span></td>
      </tr>`;
    })}</tbody>
  </table>
  </div>
  <p class="legend">Desempate: puntos, diferencia de sets, diferencia de juegos y sets ganados.</p>`;
}

/** Marcador de un partido, al estilo de la tele: cada pareja con sus juegos por set. */
function scoreboard(m, home, away, { admin, showDate }) {
  const w = matchWinner(m);
  const sets = matchSets(m);
  const row = (team, side) => {
    const isWin = w === side;
    return html`<div class="sb-row ${isWin ? 'win' : ''} ${w && !isWin ? 'lose' : ''}">
      ${teamCell(team)}
      <div class="sb-sets">${w
        ? sets.map(([h, a]) => {
            const mine = side === 'home' ? h : a;
            const theirs = side === 'home' ? a : h;
            return html`<span class="sb-set ${mine > theirs ? 'won' : ''}">${mine}</span>`;
          })
        : ''}${isWin ? html`<span class="sb-check" title="Ganador">✓</span>` : ''}</div>
    </div>`;
  };
  return html`<article class="sb ${w ? 'is-played' : 'is-pending'}">
    ${row(home, 'home')}
    ${row(away, 'away')}
    <footer class="sb-foot">
      <span class="sb-state">${w ? html`<span class="dot dot-ok"></span> Finalizado` : html`<span class="dot"></span> Pendiente`}${showDate ? html` · ${formatDate(m.match_date)}` : ''}</span>
      ${admin ? html`<a class="btn btn-sm ${w ? 'btn-ghost' : 'btn-primary'}" href="/admin/partido?id=${m.id}">${w ? 'Editar' : 'Poner resultado'}</a>` : ''}
    </footer>
  </article>`;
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
  const nextRound = [...byRound].find(([, list]) => list.some((m) => !m.played))?.[0] ?? null;

  const pills = html`<nav class="round-nav" aria-label="Jornadas">
    ${[...byRound].map(([round, list]) => {
      const done = list.every((m) => m.played);
      return html`<a href="#jornada-${round}" class="round-pill ${done ? 'done' : ''} ${round === nextRound ? 'next' : ''}" title="Jornada ${round}${done ? ' (completada)' : ''}">${round}</a>`;
    })}
    <span class="round-nav-legend"><span class="round-pill done mini"></span> jugada <span class="round-pill next mini"></span> próxima</span>
  </nav>`;

  const out = [pills];
  let currentLeg = 0;
  for (const [round, list] of byRound) {
    const leg = list[0].leg;
    if (leg !== currentLeg) {
      currentLeg = leg;
      out.push(html`<h3 class="leg-title"><span>${leg === 1 ? 'Primera vuelta' : 'Segunda vuelta'}</span><small>${leg === 1 ? 'Ida' : 'Vuelta'}</small></h3>`);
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
    const complete = played === list.length;

    out.push(html`<section class="round ${round === nextRound ? 'is-next' : ''}" id="jornada-${round}">
      <header class="round-head">
        <div class="round-title">
          <span class="round-num">${round}</span>
          <div>
            <h4>Jornada ${round}</h4>
            <span class="round-sub">${leg === 1 ? round : round - perLeg}ª de ${leg === 1 ? 'ida' : 'vuelta'}${sharedDate !== null ? ` · ${formatDate(sharedDate)}` : ''}</span>
          </div>
        </div>
        <span class="round-badge ${complete ? 'complete' : round === nextRound ? 'next' : ''}">${complete ? '✓ Completada' : round === nextRound ? 'Próxima' : `${played}/${list.length} jugados`}</span>
      </header>
      <div class="sb-grid">${list.map((m) => {
        const home = teams.get(m.home_team_id);
        const away = teams.get(m.away_team_id);
        return home && away ? scoreboard(m, home, away, { admin, showDate: sharedDate === null }) : '';
      })}</div>
      ${resting.length ? html`<p class="resting">☕ Descansa: <strong>${resting.map((t) => t.name).join(', ')}</strong></p>` : ''}
    </section>`);
  }
  return html`${out}`;
}
