<?php
require __DIR__ . '/includes/bootstrap.php';

$league = get_league((int)($_GET['id'] ?? 0));
if (!$league) {
    http_response_code(404);
    page_header('Liga no encontrada');
    echo '<div class="card empty">Liga no encontrada. <a href="index.php">Volver</a></div>';
    page_footer();
    exit;
}

$teams = get_league_teams((int)$league['id']);
$matches = get_matches((int)$league['id']);
$standings = compute_standings($league, $teams, $matches);
$tab = ($_GET['ver'] ?? '') === 'calendario' ? 'calendario' : 'clasificacion';

page_header($league['name']);
?>
<div class="page-head">
    <div>
        <h1><?= e($league['name']) ?></h1>
        <p><?= $league['season'] ? e($league['season']) . ' · ' : '' ?><?= count($teams) ?> parejas · Todos contra todos a doble vuelta</p>
    </div>
    <?php if (is_admin()): ?>
        <a class="btn btn-ghost" href="admin/liga.php?id=<?= (int)$league['id'] ?>">Gestionar</a>
    <?php endif; ?>
</div>

<nav class="tabs">
    <a href="?id=<?= (int)$league['id'] ?>" class="<?= $tab === 'clasificacion' ? 'active' : '' ?>">Clasificación</a>
    <a href="?id=<?= (int)$league['id'] ?>&ver=calendario" class="<?= $tab === 'calendario' ? 'active' : '' ?>">Calendario y resultados</a>
</nav>

<?php if ($tab === 'clasificacion'): ?>
    <div class="card">
        <?php render_standings($standings); ?>
        <p class="legend">Victoria: <?= (int)$league['points_win'] ?> pts · Derrota: <?= (int)$league['points_loss'] ?> pts</p>
    </div>
<?php else: ?>
    <?php render_calendar($teams, $matches); ?>
<?php endif; ?>
<?php page_footer();
