/**
 * Calendario "todos contra todos" (método del círculo).
 * Devuelve una lista de jornadas; cada jornada es una lista de [local, visitante].
 * Con número impar de equipos, cada jornada descansa uno.
 */
export function roundRobin(teamIds) {
  const teams = [...teamIds];
  if (teams.length % 2 === 1) teams.push(null); // descanso
  const n = teams.length;
  const half = n / 2;
  const rounds = [];

  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < half; i++) {
      const a = teams[i];
      const b = teams[n - 1 - i];
      if (a === null || b === null) continue;
      // Alternar local/visitante para repartirlo de forma equilibrada
      const swap = i === 0 ? r % 2 === 1 : i % 2 === 1;
      pairs.push(swap ? [b, a] : [a, b]);
    }
    rounds.push(pairs);
    // Rotación: el primero queda fijo, el resto gira
    teams.splice(1, 0, teams.pop());
  }
  return rounds;
}

export const roundsPerLeg = (teamCount) => (teamCount % 2 === 0 ? teamCount - 1 : teamCount);

export function isValidDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function int(v) {
  if (!Number.isInteger(v)) throw new Error('Valor entero no válido');
  return String(v);
}

/**
 * Sentencias para insertar los partidos de ida y vuelta (la vuelta invierte local/visitante).
 * Se usa un único INSERT con todas las filas: todos los valores son enteros validados y
 * fechas generadas por addDays, así que es seguro y no gasta el límite de consultas de D1.
 */
export function matchInserts(db, leagueId, teamIds, startDate, daysBetween) {
  const rounds = roundRobin(teamIds);
  const perLeg = rounds.length;
  const rows = [];
  for (const leg of [1, 2]) {
    rounds.forEach((pairs, i) => {
      const round = (leg - 1) * perLeg + i + 1;
      const date = startDate ? `'${addDays(startDate, (round - 1) * daysBetween)}'` : 'NULL';
      for (let [home, away] of pairs) {
        if (leg === 2) [home, away] = [away, home];
        rows.push(`(${int(leagueId)}, ${round}, ${leg}, ${int(home)}, ${int(away)}, ${date})`);
      }
    });
  }
  if (!rows.length) return [];
  return [db.prepare(
    `INSERT INTO matches (league_id, round, leg, home_team_id, away_team_id, match_date) VALUES ${rows.join(', ')}`
  )];
}

export function leagueTeamInserts(db, leagueId, teamIds) {
  if (!teamIds.length) return [];
  const rows = teamIds.map((t) => `(${int(leagueId)}, ${int(t)})`);
  return [db.prepare(`INSERT INTO league_teams (league_id, team_id) VALUES ${rows.join(', ')}`)];
}

export function getLeague(db, id) {
  return db.prepare('SELECT * FROM leagues WHERE id = ?').bind(id).first();
}

export async function getLeagues(db) {
  const { results } = await db.prepare(
    `SELECT l.*,
       (SELECT COUNT(*) FROM league_teams lt WHERE lt.league_id = l.id) AS team_count,
       (SELECT COUNT(*) FROM matches m WHERE m.league_id = l.id) AS match_count,
       (SELECT COUNT(*) FROM matches m WHERE m.league_id = l.id AND m.played = 1) AS played_count
     FROM leagues l ORDER BY l.created_at DESC, l.id DESC`
  ).all();
  return results;
}

/** Equipos de una liga: Map id -> equipo, ordenados por nombre. */
export async function getLeagueTeams(db, leagueId) {
  const { results } = await db.prepare(
    `SELECT t.* FROM teams t JOIN league_teams lt ON lt.team_id = t.id
     WHERE lt.league_id = ? ORDER BY t.name COLLATE NOCASE`
  ).bind(leagueId).all();
  return new Map(results.map((t) => [t.id, t]));
}

export async function getMatches(db, leagueId) {
  const { results } = await db.prepare('SELECT * FROM matches WHERE league_id = ? ORDER BY round, id').bind(leagueId).all();
  return results;
}

/** Sets jugados como lista de [juegos local, juegos visitante]. */
export function matchSets(m) {
  const sets = [];
  for (let i = 1; i <= 3; i++) {
    if (m[`s${i}_home`] !== null && m[`s${i}_away`] !== null) {
      sets.push([m[`s${i}_home`], m[`s${i}_away`]]);
    }
  }
  return sets;
}

/** 'home', 'away' o null si no se ha jugado. */
export function matchWinner(m) {
  if (!m.played) return null;
  let h = 0;
  let a = 0;
  for (const [x, y] of matchSets(m)) x > y ? h++ : a++;
  return h > a ? 'home' : 'away';
}

/**
 * Clasificación. Orden: puntos, diferencia de sets, diferencia de juegos,
 * sets ganados y, por último, nombre.
 */
export function computeStandings(league, teams, matches) {
  const table = new Map();
  for (const [id, team] of teams) {
    table.set(id, { team, pj: 0, pg: 0, pp: 0, sf: 0, sc: 0, jf: 0, jc: 0, pts: 0, form: [] });
  }
  for (const m of matches) {
    const winner = matchWinner(m);
    const h = table.get(m.home_team_id);
    const a = table.get(m.away_team_id);
    if (!winner || !h || !a) continue;
    let homeSets = 0;
    let awaySets = 0;
    for (const [x, y] of matchSets(m)) {
      h.jf += x; h.jc += y;
      a.jf += y; a.jc += x;
      if (x > y) { h.sf++; a.sc++; homeSets++; } else { a.sf++; h.sc++; awaySets++; }
    }
    h.pj++;
    a.pj++;
    const [w, l, loserSets] = winner === 'home' ? [h, a, awaySets] : [a, h, homeSets];
    w.pg++;
    w.pts += league.points_win;
    w.form.push('G');
    l.pp++;
    // Perder ganando un set puntúa distinto que perder sin ganar ninguno
    l.pts += loserSets > 0 ? league.points_loss_set : league.points_loss;
    l.form.push('P');
  }
  return [...table.values()].sort((x, y) =>
    (y.pts - x.pts)
    || ((y.sf - y.sc) - (x.sf - x.sc))
    || ((y.jf - y.jc) - (x.jf - x.jc))
    || (y.sf - x.sf)
    || x.team.name.localeCompare(y.team.name, 'es')
  );
}
