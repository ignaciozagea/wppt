<?php
require __DIR__ . '/../includes/bootstrap.php';
require_admin();

$pdo = db();
$league = get_league((int)($_GET['id'] ?? 0));
if (!$league) {
    flash('error', 'Liga no encontrada.');
    redirect('ligas.php');
}
$id = (int)$league['id'];

if (is_post()) {
    check_csrf();
    $action = $_POST['action'] ?? '';

    if ($action === 'settings') {
        $name = trim((string)($_POST['name'] ?? ''));
        $season = trim((string)($_POST['season'] ?? ''));
        $pw = (int)($_POST['points_win'] ?? 3);
        $pl = (int)($_POST['points_loss'] ?? 0);
        if ($name === '' || text_len($name) > 120 || text_len($season) > 50 || $pw < 0 || $pw > 10 || $pl < 0 || $pl > 10) {
            flash('error', 'Revisa los datos: nombre obligatorio y puntos entre 0 y 10.');
        } else {
            $pdo->prepare('UPDATE leagues SET name = ?, season = ?, points_win = ?, points_loss = ? WHERE id = ?')
                ->execute([$name, $season ?: null, $pw, $pl, $id]);
            flash('ok', 'Datos de la liga actualizados.');
        }
        redirect('liga.php?id=' . $id);
    }

    if ($action === 'regenerate') {
        $start = trim((string)($_POST['start_date'] ?? ''));
        $days = (int)($_POST['days_between'] ?? 7);
        if (($start !== '' && !valid_date($start)) || $days < 1 || $days > 60) {
            flash('error', 'Fecha o días entre jornadas no válidos.');
            redirect('liga.php?id=' . $id);
        }
        $ids = array_keys(get_league_teams($id));
        shuffle($ids);
        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM matches WHERE league_id = ?')->execute([$id]);
            $pdo->prepare('UPDATE leagues SET start_date = ?, days_between = ? WHERE id = ?')->execute([$start ?: null, $days, $id]);
            create_league_matches($pdo, $id, $ids, $start ?: null, $days);
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        flash('ok', 'Calendario regenerado.');
        redirect('liga.php?id=' . $id);
    }

    if ($action === 'delete') {
        $pdo->prepare('DELETE FROM leagues WHERE id = ?')->execute([$id]);
        flash('ok', "Liga «{$league['name']}» eliminada.");
        redirect('ligas.php');
    }
}

$teams = get_league_teams($id);
$matches = get_matches($id);
$standings = compute_standings($league, $teams, $matches);
$playedCount = count(array_filter($matches, fn($m) => (int)$m['played'] === 1));

page_header($league['name'], true);
?>
<div class="page-head">
    <div>
        <h1><?= e($league['name']) ?></h1>
        <p><?= $league['season'] ? e($league['season']) . ' · ' : '' ?><?= count($teams) ?> parejas · <?= rounds_per_leg(count($teams)) * 2 ?> jornadas · <?= $playedCount ?>/<?= count($matches) ?> partidos jugados</p>
    </div>
    <div class="actions">
        <a class="btn btn-ghost" href="../liga.php?id=<?= $id ?>" target="_blank">Ver página pública</a>
    </div>
</div>

<div class="card">
    <h2>Clasificación</h2>
    <?php render_standings($standings); ?>
</div>

<h2>Calendario</h2>
<?php render_calendar($teams, $matches, true); ?>

<h2 style="margin-top:32px">Ajustes</h2>
<div class="grid grid-cards">
    <div class="card">
        <h3 style="margin-top:0">Datos de la liga</h3>
        <form method="post">
            <?= csrf_field() ?>
            <input type="hidden" name="action" value="settings">
            <div class="field"><label>Nombre</label><input type="text" name="name" value="<?= e($league['name']) ?>" required maxlength="120"></div>
            <div class="field"><label>Temporada</label><input type="text" name="season" value="<?= e($league['season'] ?? '') ?>" maxlength="50"></div>
            <div class="row">
                <div class="field"><label>Pts victoria</label><input type="number" name="points_win" value="<?= (int)$league['points_win'] ?>" min="0" max="10"></div>
                <div class="field"><label>Pts derrota</label><input type="number" name="points_loss" value="<?= (int)$league['points_loss'] ?>" min="0" max="10"></div>
            </div>
            <button class="btn btn-primary" type="submit">Guardar</button>
        </form>
    </div>

    <div class="card">
        <h3 style="margin-top:0">Regenerar calendario</h3>
        <p class="muted">Vuelve a sortear los enfrentamientos y recalcula las fechas. <strong>Se borrarán todos los resultados.</strong></p>
        <form method="post" onsubmit="return confirm('Se borrarán todos los resultados de esta liga. ¿Continuar?')">
            <?= csrf_field() ?>
            <input type="hidden" name="action" value="regenerate">
            <div class="field"><label>Fecha 1ª jornada</label><input type="date" name="start_date" value="<?= e($league['start_date'] ?? '') ?>"></div>
            <div class="field"><label>Días entre jornadas</label><input type="number" name="days_between" value="<?= (int)$league['days_between'] ?>" min="1" max="60"></div>
            <button class="btn btn-danger" type="submit">Regenerar calendario</button>
        </form>
    </div>

    <div class="card">
        <h3 style="margin-top:0">Eliminar liga</h3>
        <p class="muted">Borra la liga, su calendario y sus resultados. Las parejas no se borran.</p>
        <form method="post" onsubmit="return confirm('¿Eliminar definitivamente esta liga?')">
            <?= csrf_field() ?>
            <input type="hidden" name="action" value="delete">
            <button class="btn btn-danger" type="submit">Eliminar liga</button>
        </form>
    </div>
</div>
<?php page_footer();
