<?php
require __DIR__ . '/../includes/bootstrap.php';
require_admin();

$pdo = db();
$teamCount = (int)$pdo->query('SELECT COUNT(*) FROM teams')->fetchColumn();
$leagues = get_leagues();
$pending = (int)$pdo->query('SELECT COUNT(*) FROM matches WHERE played = 0')->fetchColumn();

page_header('Panel', true);
?>
<div class="page-head">
    <div>
        <h1>Hola, <?= e($_SESSION['admin_name'] ?? 'admin') ?></h1>
        <p>Panel de administración de <?= e(APP_NAME) ?>.</p>
    </div>
    <div class="actions">
        <a class="btn btn-ghost" href="equipos.php">+ Nueva pareja</a>
        <a class="btn btn-lime" href="ligas.php">+ Nueva liga</a>
    </div>
</div>

<div class="grid grid-cards">
    <a class="card stat league-card" href="equipos.php"><div class="n"><?= $teamCount ?></div><div class="l">Parejas</div></a>
    <a class="card stat league-card" href="ligas.php"><div class="n"><?= count($leagues) ?></div><div class="l">Ligas</div></a>
    <div class="card stat"><div class="n"><?= $pending ?></div><div class="l">Partidos pendientes</div></div>
</div>

<h2>Ligas</h2>
<?php if (!$leagues): ?>
    <div class="card empty">
        <?php if ($teamCount < 2): ?>
            Primero <a href="equipos.php">da de alta al menos 2 parejas</a> y después crea una liga.
        <?php else: ?>
            Aún no hay ligas. <a href="ligas.php">Crea la primera</a>.
        <?php endif; ?>
    </div>
<?php else: ?>
    <div class="grid grid-cards">
        <?php foreach ($leagues as $l):
            $pct = $l['match_count'] ? round($l['played_count'] / $l['match_count'] * 100) : 0; ?>
            <a class="card league-card" href="liga.php?id=<?= (int)$l['id'] ?>">
                <h3><?= e($l['name']) ?></h3>
                <div class="muted"><?= $l['season'] ? e($l['season']) . ' · ' : '' ?><?= (int)$l['team_count'] ?> parejas</div>
                <div class="progress"><span style="width: <?= $pct ?>%"></span></div>
                <small class="muted"><?= (int)$l['played_count'] ?>/<?= (int)$l['match_count'] ?> partidos jugados</small>
            </a>
        <?php endforeach; ?>
    </div>
<?php endif; ?>
<?php page_footer();
