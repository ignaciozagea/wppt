<?php
require __DIR__ . '/includes/bootstrap.php';

$leagues = get_leagues();

page_header('Ligas');
?>
<div class="page-head">
    <div>
        <h1>Ligas</h1>
        <p>Clasificaciones y calendarios de World Padel Paquetes Tour.</p>
    </div>
</div>

<?php if (!$leagues): ?>
    <div class="card empty">Todavía no hay ligas creadas.</div>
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
