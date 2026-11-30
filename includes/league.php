<?php

/**
 * Calendario "todos contra todos" (método del círculo).
 * Devuelve una lista de jornadas; cada jornada es una lista de [local, visitante].
 * Con número impar de equipos, cada jornada descansa uno.
 */
function round_robin(array $teamIds): array
{
    $teams = array_values($teamIds);
    if (count($teams) % 2 === 1) {
        $teams[] = null; // descanso
    }
    $n = count($teams);
    $half = intdiv($n, 2);
    $rounds = [];

    for ($r = 0; $r < $n - 1; $r++) {
        $pairs = [];
        for ($i = 0; $i < $half; $i++) {
            $a = $teams[$i];
            $b = $teams[$n - 1 - $i];
            if ($a === null || $b === null) {
                continue;
            }
            // Alternar local/visitante para repartirlo de forma equilibrada
            $swap = $i === 0 ? ($r % 2 === 1) : ($i % 2 === 1);
            $pairs[] = $swap ? [$b, $a] : [$a, $b];
        }
        $rounds[] = $pairs;

        // Rotación: el primero queda fijo, el resto gira
        $fixed = array_shift($teams);
        array_unshift($teams, array_pop($teams));
        array_unshift($teams, $fixed);
    }

    return $rounds;
}

/** Número de jornadas por vuelta según el número de equipos. */
function rounds_per_leg(int $teamCount): int
{
    return $teamCount % 2 === 0 ? $teamCount - 1 : $teamCount;
}

/**
 * Genera los partidos de ida y vuelta de una liga. En la vuelta se invierte
 * local/visitante. Si hay fecha de inicio, cada jornada se separa $daysBetween días.
 */
function create_league_matches(PDO $pdo, int $leagueId, array $teamIds, ?string $startDate, int $daysBetween): void
{
    $rounds = round_robin($teamIds);
    $perLeg = count($rounds);
    $stmt = $pdo->prepare(
        'INSERT INTO matches (league_id, round, leg, home_team_id, away_team_id, match_date) VALUES (?, ?, ?, ?, ?, ?)'
    );

    foreach ([1, 2] as $leg) {
        foreach ($rounds as $i => $pairs) {
            $round = ($leg - 1) * $perLeg + $i + 1;
            $date = null;
            if ($startDate) {
                $date = (new DateTime($startDate))
                    ->modify('+' . (($round - 1) * $daysBetween) . ' days')
                    ->format('Y-m-d');
            }
            foreach ($pairs as [$home, $away]) {
                if ($leg === 2) {
                    [$home, $away] = [$away, $home];
                }
                $stmt->execute([$leagueId, $round, $leg, $home, $away, $date]);
            }
        }
    }
}

function get_league(int $id): ?array
{
    $stmt = db()->prepare('SELECT * FROM leagues WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->fetch() ?: null;
}

function get_leagues(): array
{
    return db()->query(
        'SELECT l.*,
            (SELECT COUNT(*) FROM league_teams lt WHERE lt.league_id = l.id) AS team_count,
            (SELECT COUNT(*) FROM matches m WHERE m.league_id = l.id) AS match_count,
            (SELECT COUNT(*) FROM matches m WHERE m.league_id = l.id AND m.played = 1) AS played_count
         FROM leagues l ORDER BY l.created_at DESC, l.id DESC'
    )->fetchAll();
}

/** Equipos de una liga indexados por id. */
function get_league_teams(int $leagueId): array
{
    $stmt = db()->prepare(
        'SELECT t.* FROM teams t JOIN league_teams lt ON lt.team_id = t.id WHERE lt.league_id = ? ORDER BY t.name'
    );
    $stmt->execute([$leagueId]);
    $teams = [];
    foreach ($stmt->fetchAll() as $t) {
        $teams[(int)$t['id']] = $t;
    }
    return $teams;
}

function get_matches(int $leagueId): array
{
    $stmt = db()->prepare('SELECT * FROM matches WHERE league_id = ? ORDER BY round, id');
    $stmt->execute([$leagueId]);
    return $stmt->fetchAll();
}

/** Sets jugados de un partido como lista de [juegos local, juegos visitante]. */
function match_sets(array $m): array
{
    $sets = [];
    for ($i = 1; $i <= 3; $i++) {
        if ($m["s{$i}_home"] !== null && $m["s{$i}_away"] !== null) {
            $sets[] = [(int)$m["s{$i}_home"], (int)$m["s{$i}_away"]];
        }
    }
    return $sets;
}

/** Devuelve 'home', 'away' o null si el partido no se ha jugado. */
function match_winner(array $m): ?string
{
    if (!(int)$m['played']) {
        return null;
    }
    $h = $a = 0;
    foreach (match_sets($m) as [$x, $y]) {
        $x > $y ? $h++ : $a++;
    }
    return $h > $a ? 'home' : 'away';
}

/**
 * Clasificación. Orden: puntos, diferencia de sets, diferencia de juegos,
 * sets ganados y, por último, nombre.
 */
function compute_standings(array $league, array $teams, array $matches): array
{
    $table = [];
    foreach ($teams as $id => $t) {
        $table[$id] = [
            'team' => $t, 'pj' => 0, 'pg' => 0, 'pp' => 0,
            'sf' => 0, 'sc' => 0, 'jf' => 0, 'jc' => 0, 'pts' => 0,
        ];
    }

    foreach ($matches as $m) {
        $winner = match_winner($m);
        if ($winner === null) {
            continue;
        }
        $h = (int)$m['home_team_id'];
        $a = (int)$m['away_team_id'];
        if (!isset($table[$h], $table[$a])) {
            continue;
        }
        foreach (match_sets($m) as [$x, $y]) {
            $table[$h]['jf'] += $x; $table[$h]['jc'] += $y;
            $table[$a]['jf'] += $y; $table[$a]['jc'] += $x;
            if ($x > $y) {
                $table[$h]['sf']++; $table[$a]['sc']++;
            } else {
                $table[$a]['sf']++; $table[$h]['sc']++;
            }
        }
        $table[$h]['pj']++;
        $table[$a]['pj']++;
        $w = $winner === 'home' ? $h : $a;
        $l = $winner === 'home' ? $a : $h;
        $table[$w]['pg']++;
        $table[$w]['pts'] += (int)$league['points_win'];
        $table[$l]['pp']++;
        $table[$l]['pts'] += (int)$league['points_loss'];
    }

    $rows = array_values($table);
    usort($rows, function ($x, $y) {
        return [$y['pts'], $y['sf'] - $y['sc'], $y['jf'] - $y['jc'], $y['sf'], $x['team']['name']]
            <=> [$x['pts'], $x['sf'] - $x['sc'], $x['jf'] - $x['jc'], $x['sf'], $y['team']['name']];
    });
    return $rows;
}
