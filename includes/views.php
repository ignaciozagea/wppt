<?php

function page_header(string $title, bool $adminNav = false): void
{
    $flashes = take_flashes();
    $base = BASE;
    ?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= e($title) ?> · <?= e(APP_NAME) ?></title>
    <link rel="stylesheet" href="<?= $base ?>assets/style.css">
    <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='44' fill='%23d4f53c'/><path d='M14 38c20 6 52 6 72 0M14 62c20-6 52-6 72 0' stroke='white' stroke-width='6' fill='none'/></svg>">
</head>
<body>
<header class="topbar">
    <div class="wrap topbar-inner">
        <a class="brand" href="<?= $base ?><?= $adminNav ? 'admin/index.php' : 'index.php' ?>">
            <span class="ball" aria-hidden="true"></span>
            <span class="brand-text">World Padel <strong>Paquetes Tour</strong></span>
        </a>
        <nav class="nav">
            <?php if ($adminNav && is_admin()): ?>
                <a href="index.php">Panel</a>
                <a href="equipos.php">Equipos</a>
                <a href="ligas.php">Ligas</a>
                <a href="../index.php" target="_blank">Ver web</a>
                <a href="logout.php?t=<?= e(csrf_token()) ?>" class="nav-muted">Salir</a>
            <?php else: ?>
                <a href="<?= $base ?>index.php">Ligas</a>
                <a href="<?= $base ?>admin/index.php" class="nav-muted"><?= is_admin() ? 'Panel admin' : 'Admin' ?></a>
            <?php endif; ?>
        </nav>
    </div>
</header>
<main class="wrap">
    <?php foreach ($flashes as [$type, $msg]): ?>
        <div class="alert alert-<?= e($type) ?>"><?= e($msg) ?></div>
    <?php endforeach; ?>
<?php
}

function page_footer(): void
{
    ?>
</main>
<footer class="footer wrap">© <?= date('Y') ?> <?= e(APP_NAME) ?></footer>
</body>
</html>
<?php
}

function team_cell(array $team): string
{
    $players = $team['player1'] . ' / ' . $team['player2'];
    $html = '<span class="team-name">' . e($team['name']) . '</span>';
    if ($team['name'] !== $players) {
        $html .= '<span class="team-players">' . e($players) . '</span>';
    }
    return $html;
}

function render_standings(array $rows): void
{
    if (!$rows) {
        echo '<p class="muted">Esta liga no tiene equipos.</p>';
        return;
    }
    ?>
    <div class="table-scroll">
    <table class="table standings">
        <thead>
        <tr>
            <th class="num">#</th>
            <th>Pareja</th>
            <th class="num" title="Partidos jugados">PJ</th>
            <th class="num" title="Partidos ganados">PG</th>
            <th class="num" title="Partidos perdidos">PP</th>
            <th class="num hide-sm" title="Sets a favor">SF</th>
            <th class="num hide-sm" title="Sets en contra">SC</th>
            <th class="num hide-sm" title="Juegos a favor">JF</th>
            <th class="num hide-sm" title="Juegos en contra">JC</th>
            <th class="num" title="Diferencia de juegos">±J</th>
            <th class="num pts">PTS</th>
        </tr>
        </thead>
        <tbody>
        <?php foreach ($rows as $i => $r): $diff = $r['jf'] - $r['jc']; ?>
            <tr class="<?= $i === 0 && $r['pj'] > 0 ? 'leader' : '' ?>">
                <td class="num pos"><?= $i + 1 ?></td>
                <td><?= team_cell($r['team']) ?></td>
                <td class="num"><?= $r['pj'] ?></td>
                <td class="num"><?= $r['pg'] ?></td>
                <td class="num"><?= $r['pp'] ?></td>
                <td class="num hide-sm"><?= $r['sf'] ?></td>
                <td class="num hide-sm"><?= $r['sc'] ?></td>
                <td class="num hide-sm"><?= $r['jf'] ?></td>
                <td class="num hide-sm"><?= $r['jc'] ?></td>
                <td class="num"><?= $diff > 0 ? '+' . $diff : $diff ?></td>
                <td class="num pts"><?= $r['pts'] ?></td>
            </tr>
        <?php endforeach; ?>
        </tbody>
    </table>
    </div>
    <p class="legend">Desempate: puntos, diferencia de sets, diferencia de juegos y sets ganados.</p>
    <?php
}

function render_result(array $m): string
{
    $winner = match_winner($m);
    if ($winner === null) {
        return '<span class="pending">Pendiente</span>';
    }
    $parts = [];
    foreach (match_sets($m) as [$h, $a]) {
        $parts[] = '<span class="set">' . $h . '-' . $a . '</span>';
    }
    return '<span class="score">' . implode('', $parts) . '</span>';
}

/** Calendario agrupado por jornadas, separando ida y vuelta. */
function render_calendar(array $teams, array $matches, bool $admin = false): void
{
    if (!$matches) {
        echo '<p class="muted">No hay partidos en el calendario.</p>';
        return;
    }
    $byRound = [];
    foreach ($matches as $m) {
        $byRound[(int)$m['round']][] = $m;
    }
    $perLeg = rounds_per_leg(count($teams));
    $currentLeg = 0;

    foreach ($byRound as $round => $list) {
        $leg = (int)$list[0]['leg'];
        if ($leg !== $currentLeg) {
            $currentLeg = $leg;
            echo '<h3 class="leg-title">' . ($leg === 1 ? 'Primera vuelta (ida)' : 'Segunda vuelta (vuelta)') . '</h3>';
        }
        $playing = [];
        $dates = [];
        foreach ($list as $m) {
            $playing[(int)$m['home_team_id']] = true;
            $playing[(int)$m['away_team_id']] = true;
            $dates[$m['match_date'] ?? ''] = true;
        }
        $resting = array_diff_key($teams, $playing);
        $roundDate = count($dates) === 1 ? array_key_first($dates) : null;
        $played = count(array_filter($list, fn($m) => (int)$m['played'] === 1));
        ?>
        <section class="round card" id="jornada-<?= $round ?>">
            <header class="round-head">
                <h4>Jornada <?= $round ?> <span class="round-sub">(<?= $leg === 1 ? $round : $round - $perLeg ?>ª de <?= $leg === 1 ? 'ida' : 'vuelta' ?>)</span></h4>
                <span class="round-meta">
                    <?php if ($roundDate !== null): ?><?= e(format_date($roundDate ?: null)) ?> · <?php endif; ?>
                    <?= $played ?>/<?= count($list) ?> jugados
                </span>
            </header>
            <ul class="matches">
                <?php foreach ($list as $m):
                    $home = $teams[(int)$m['home_team_id']] ?? null;
                    $away = $teams[(int)$m['away_team_id']] ?? null;
                    if (!$home || !$away) continue;
                    $w = match_winner($m);
                    ?>
                    <li class="match <?= $w ? 'is-played' : '' ?>">
                        <div class="side home <?= $w === 'home' ? 'win' : '' ?>"><?= team_cell($home) ?></div>
                        <div class="result">
                            <?= render_result($m) ?>
                            <?php if ($roundDate === null): ?><span class="m-date"><?= e(format_date($m['match_date'])) ?></span><?php endif; ?>
                        </div>
                        <div class="side away <?= $w === 'away' ? 'win' : '' ?>"><?= team_cell($away) ?></div>
                        <?php if ($admin): ?>
                            <a class="btn btn-sm <?= $w ? 'btn-ghost' : 'btn-primary' ?> m-edit" href="partido.php?id=<?= (int)$m['id'] ?>"><?= $w ? 'Editar' : 'Resultado' ?></a>
                        <?php endif; ?>
                    </li>
                <?php endforeach; ?>
            </ul>
            <?php if ($resting): ?>
                <p class="resting">Descansa: <?= e(implode(', ', array_column($resting, 'name'))) ?></p>
            <?php endif; ?>
        </section>
        <?php
    }
}
