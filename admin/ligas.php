<?php
require __DIR__ . '/../includes/bootstrap.php';
require_admin();

$pdo = db();
$errors = [];
$form = [
    'name' => '', 'season' => '', 'start_date' => '', 'days_between' => 7,
    'points_win' => 3, 'points_loss' => 0, 'team_ids' => [], 'shuffle' => true,
];

if (is_post()) {
    check_csrf();
    $form = [
        'name' => trim((string)($_POST['name'] ?? '')),
        'season' => trim((string)($_POST['season'] ?? '')),
        'start_date' => trim((string)($_POST['start_date'] ?? '')),
        'days_between' => (int)($_POST['days_between'] ?? 7),
        'points_win' => (int)($_POST['points_win'] ?? 3),
        'points_loss' => (int)($_POST['points_loss'] ?? 0),
        'team_ids' => array_values(array_unique(array_map('intval', (array)($_POST['team_ids'] ?? [])))),
        'shuffle' => !empty($_POST['shuffle']),
    ];

    if ($form['name'] === '' || text_len($form['name']) > 120) {
        $errors[] = 'El nombre de la liga es obligatorio (máx. 120 caracteres).';
    }
    if (text_len($form['season']) > 50) {
        $errors[] = 'La temporada no puede superar 50 caracteres.';
    }
    if ($form['start_date'] !== '' && !valid_date($form['start_date'])) {
        $errors[] = 'La fecha de inicio no es válida.';
    }
    if ($form['days_between'] < 1 || $form['days_between'] > 60) {
        $errors[] = 'Los días entre jornadas deben estar entre 1 y 60.';
    }
    if ($form['points_win'] < 0 || $form['points_win'] > 10 || $form['points_loss'] < 0 || $form['points_loss'] > 10) {
        $errors[] = 'Los puntos por victoria/derrota deben estar entre 0 y 10.';
    }

    // Solo equipos que existen
    $validIds = [];
    if ($form['team_ids']) {
        $in = implode(',', array_fill(0, count($form['team_ids']), '?'));
        $stmt = $pdo->prepare("SELECT id FROM teams WHERE id IN ($in)");
        $stmt->execute($form['team_ids']);
        $validIds = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
    }
    if (count($validIds) < 2) {
        $errors[] = 'Selecciona al menos 2 parejas.';
    }

    if (!$errors) {
        $ids = $validIds;
        if ($form['shuffle']) {
            shuffle($ids);
        }
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                'INSERT INTO leagues (name, season, start_date, days_between, points_win, points_loss) VALUES (?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $form['name'], $form['season'] ?: null, $form['start_date'] ?: null,
                $form['days_between'], $form['points_win'], $form['points_loss'],
            ]);
            $leagueId = (int)$pdo->lastInsertId();

            $lt = $pdo->prepare('INSERT INTO league_teams (league_id, team_id) VALUES (?, ?)');
            foreach ($ids as $id) {
                $lt->execute([$leagueId, $id]);
            }
            create_league_matches($pdo, $leagueId, $ids, $form['start_date'] ?: null, $form['days_between']);
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        $n = count($ids);
        flash('ok', "Liga creada: {$n} parejas, " . (rounds_per_leg($n) * 2) . ' jornadas y ' . ($n * ($n - 1)) . ' partidos.');
        redirect('liga.php?id=' . $leagueId);
    }
}

$teams = $pdo->query('SELECT * FROM teams ORDER BY name')->fetchAll();
$leagues = get_leagues();

page_header('Ligas', true);
?>
<div class="page-head">
    <div>
        <h1>Ligas</h1>
        <p>Crea una liga: todos contra todos a doble vuelta (ida y vuelta).</p>
    </div>
</div>

<div class="grid grid-2">
    <div class="card">
        <h2>Nueva liga</h2>
        <?php if ($errors): ?>
            <div class="alert alert-error"><ul class="errors"><?php foreach ($errors as $err): ?><li><?= e($err) ?></li><?php endforeach; ?></ul></div>
        <?php endif; ?>

        <?php if (count($teams) < 2): ?>
            <div class="alert alert-info">Necesitas al menos 2 parejas. <a href="equipos.php">Añádelas aquí</a>.</div>
        <?php else: ?>
        <form method="post" id="league-form">
            <?= csrf_field() ?>
            <div class="field">
                <label for="name">Nombre de la liga</label>
                <input type="text" id="name" name="name" value="<?= e($form['name']) ?>" required maxlength="120" placeholder="Ej.: Liga Invierno">
            </div>
            <div class="field">
                <label for="season">Temporada <small>(opcional)</small></label>
                <input type="text" id="season" name="season" value="<?= e($form['season']) ?>" maxlength="50" placeholder="Ej.: 2026/27">
            </div>
            <div class="row">
                <div class="field">
                    <label for="start_date">Fecha 1ª jornada <small>(opcional)</small></label>
                    <input type="date" id="start_date" name="start_date" value="<?= e($form['start_date']) ?>">
                </div>
                <div class="field">
                    <label for="days_between">Días entre jornadas</label>
                    <input type="number" id="days_between" name="days_between" value="<?= (int)$form['days_between'] ?>" min="1" max="60">
                </div>
            </div>
            <div class="row">
                <div class="field">
                    <label for="points_win">Puntos por victoria</label>
                    <input type="number" id="points_win" name="points_win" value="<?= (int)$form['points_win'] ?>" min="0" max="10">
                </div>
                <div class="field">
                    <label for="points_loss">Puntos por derrota</label>
                    <input type="number" id="points_loss" name="points_loss" value="<?= (int)$form['points_loss'] ?>" min="0" max="10">
                </div>
            </div>

            <div class="field">
                <label>Parejas participantes <small id="sel-count"></small></label>
                <div class="actions" style="margin-bottom:8px">
                    <button type="button" class="btn btn-sm btn-ghost" data-select="all">Todas</button>
                    <button type="button" class="btn btn-sm btn-ghost" data-select="none">Ninguna</button>
                </div>
                <div class="checklist">
                    <?php foreach ($teams as $t): ?>
                        <label>
                            <input type="checkbox" name="team_ids[]" value="<?= (int)$t['id'] ?>" <?= in_array((int)$t['id'], $form['team_ids'], true) ? 'checked' : '' ?>>
                            <span><?= team_cell($t) ?></span>
                        </label>
                    <?php endforeach; ?>
                </div>
            </div>
            <div class="field">
                <label class="check-inline"><input type="checkbox" name="shuffle" value="1" <?= $form['shuffle'] ? 'checked' : '' ?>> Sortear el orden de los enfrentamientos</label>
            </div>
            <p class="muted" id="summary"></p>
            <button class="btn btn-lime" type="submit">Crear liga y generar calendario</button>
        </form>
        <script>
            (function () {
                const form = document.getElementById('league-form');
                const boxes = form.querySelectorAll('input[name="team_ids[]"]');
                const summary = document.getElementById('summary');
                const count = document.getElementById('sel-count');
                function update() {
                    const n = [...boxes].filter(b => b.checked).length;
                    count.textContent = '(' + n + ' seleccionadas)';
                    if (n < 2) { summary.textContent = 'Selecciona al menos 2 parejas.'; return; }
                    const perLeg = n % 2 === 0 ? n - 1 : n;
                    summary.textContent = 'Se generarán ' + perLeg * 2 + ' jornadas (' + perLeg + ' de ida + ' + perLeg +
                        ' de vuelta) y ' + n * (n - 1) + ' partidos.' + (n % 2 ? ' Como el número es impar, cada jornada descansa una pareja.' : '');
                }
                boxes.forEach(b => b.addEventListener('change', update));
                form.querySelectorAll('[data-select]').forEach(btn => btn.addEventListener('click', () => {
                    boxes.forEach(b => b.checked = btn.dataset.select === 'all');
                    update();
                }));
                update();
            })();
        </script>
        <?php endif; ?>
    </div>

    <div class="card">
        <h2>Ligas creadas (<?= count($leagues) ?>)</h2>
        <?php if (!$leagues): ?>
            <p class="muted">Todavía no hay ligas.</p>
        <?php else: ?>
            <div class="table-scroll">
            <table class="table">
                <thead><tr><th>Liga</th><th class="num">Parejas</th><th>Jugados</th><th></th></tr></thead>
                <tbody>
                <?php foreach ($leagues as $l): ?>
                    <tr>
                        <td><span class="team-name"><?= e($l['name']) ?></span><span class="team-players"><?= e($l['season'] ?? '') ?></span></td>
                        <td class="num"><?= (int)$l['team_count'] ?></td>
                        <td><?= (int)$l['played_count'] ?>/<?= (int)$l['match_count'] ?></td>
                        <td><a class="btn btn-sm btn-ghost" href="liga.php?id=<?= (int)$l['id'] ?>">Gestionar</a></td>
                    </tr>
                <?php endforeach; ?>
                </tbody>
            </table>
            </div>
        <?php endif; ?>
    </div>
</div>
<?php page_footer();
