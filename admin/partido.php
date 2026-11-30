<?php
require __DIR__ . '/../includes/bootstrap.php';
require_admin();

$pdo = db();
$stmt = $pdo->prepare('SELECT * FROM matches WHERE id = ?');
$stmt->execute([(int)($_GET['id'] ?? 0)]);
$match = $stmt->fetch();
if (!$match) {
    flash('error', 'Partido no encontrado.');
    redirect('ligas.php');
}
$league = get_league((int)$match['league_id']);
$teams = get_league_teams((int)$league['id']);
$home = $teams[(int)$match['home_team_id']];
$away = $teams[(int)$match['away_team_id']];
$back = 'liga.php?id=' . (int)$league['id'] . '#jornada-' . (int)$match['round'];

$errors = [];
$values = [];
for ($i = 1; $i <= 3; $i++) {
    $values["s{$i}_home"] = $match["s{$i}_home"] === null ? '' : (string)$match["s{$i}_home"];
    $values["s{$i}_away"] = $match["s{$i}_away"] === null ? '' : (string)$match["s{$i}_away"];
}
$values['match_date'] = $match['match_date'] ?? '';

if (is_post()) {
    check_csrf();
    $action = $_POST['action'] ?? 'save';

    if ($action === 'clear') {
        $pdo->prepare('UPDATE matches SET s1_home = NULL, s1_away = NULL, s2_home = NULL, s2_away = NULL,
            s3_home = NULL, s3_away = NULL, played = 0 WHERE id = ?')->execute([(int)$match['id']]);
        flash('ok', 'Resultado borrado.');
        redirect($back);
    }

    foreach ($values as $k => $_) {
        $values[$k] = trim((string)($_POST[$k] ?? ''));
    }
    if ($values['match_date'] !== '' && !valid_date($values['match_date'])) {
        $errors[] = 'La fecha no es válida.';
    }

    // Validar sets
    $sets = [];
    for ($i = 1; $i <= 3; $i++) {
        $h = $values["s{$i}_home"];
        $a = $values["s{$i}_away"];
        if ($h === '' && $a === '') {
            $sets[$i] = null;
            continue;
        }
        if ($h === '' || $a === '') {
            $errors[] = "Set {$i}: faltan los juegos de una de las parejas.";
        } elseif (!ctype_digit($h) || !ctype_digit($a) || (int)$h > 99 || (int)$a > 99) {
            $errors[] = "Set {$i}: los juegos deben ser números entre 0 y 99.";
        } elseif ((int)$h === (int)$a) {
            $errors[] = "Set {$i}: un set no puede terminar en empate.";
        } else {
            $sets[$i] = [(int)$h, (int)$a];
            continue;
        }
        $sets[$i] = null;
    }

    $hasAny = $values['s1_home'] . $values['s1_away'] . $values['s2_home'] . $values['s2_away'] . $values['s3_home'] . $values['s3_away'] !== '';
    $played = 0;
    if (!$errors && $hasAny) {
        if ($sets[1] === null || $sets[2] === null) {
            $errors[] = 'Introduce al menos el 1er y 2º set.';
        } else {
            $hw = ($sets[1][0] > $sets[1][1] ? 1 : 0) + ($sets[2][0] > $sets[2][1] ? 1 : 0);
            if ($hw === 1 && $sets[3] === null) {
                $errors[] = 'Van 1-1 en sets: falta el 3er set (o super tie-break).';
            } elseif ($hw !== 1 && $sets[3] !== null) {
                $errors[] = 'El partido se decidió en dos sets: deja el 3er set vacío.';
            } else {
                $played = 1;
            }
        }
    }

    if (!$errors) {
        $p = fn($i, $side) => $sets[$i] === null ? null : $sets[$i][$side];
        $pdo->prepare('UPDATE matches SET match_date = ?, s1_home = ?, s1_away = ?, s2_home = ?, s2_away = ?,
            s3_home = ?, s3_away = ?, played = ? WHERE id = ?')->execute([
            $values['match_date'] ?: null,
            $p(1, 0), $p(1, 1), $p(2, 0), $p(2, 1), $p(3, 0), $p(3, 1),
            $played, (int)$match['id'],
        ]);
        flash('ok', $played ? 'Resultado guardado.' : 'Partido actualizado.');
        redirect($back);
    }
}

page_header('Resultado', true);
?>
<div class="page-head">
    <div>
        <h1>Jornada <?= (int)$match['round'] ?></h1>
        <p><?= e($league['name']) ?> · <?= (int)$match['leg'] === 1 ? 'Ida' : 'Vuelta' ?></p>
    </div>
    <a class="btn btn-ghost" href="<?= e($back) ?>">← Volver al calendario</a>
</div>

<div class="card" style="max-width:620px">
    <div class="versus">
        <div><?= team_cell($home) ?><small class="muted">Local</small></div>
        <div class="vs">VS</div>
        <div><?= team_cell($away) ?><small class="muted">Visitante</small></div>
    </div>

    <?php if ($errors): ?>
        <div class="alert alert-error"><ul class="errors"><?php foreach ($errors as $err): ?><li><?= e($err) ?></li><?php endforeach; ?></ul></div>
    <?php endif; ?>

    <form method="post">
        <?= csrf_field() ?>
        <input type="hidden" name="action" value="save">
        <table class="sets-table">
            <thead><tr><th></th><th>Set 1</th><th>Set 2</th><th>Set 3</th></tr></thead>
            <tbody>
            <tr>
                <td><?= e($home['name']) ?></td>
                <?php for ($i = 1; $i <= 3; $i++): ?>
                    <td><input type="number" min="0" max="99" name="s<?= $i ?>_home" value="<?= e($values["s{$i}_home"]) ?>" <?= $i === 1 ? 'autofocus' : '' ?>></td>
                <?php endfor; ?>
            </tr>
            <tr>
                <td><?= e($away['name']) ?></td>
                <?php for ($i = 1; $i <= 3; $i++): ?>
                    <td><input type="number" min="0" max="99" name="s<?= $i ?>_away" value="<?= e($values["s{$i}_away"]) ?>"></td>
                <?php endfor; ?>
            </tr>
            </tbody>
        </table>
        <p class="legend" style="text-align:center;margin-bottom:16px">El 3er set solo si van 1-1. Si es super tie-break, pon los puntos (ej. 10-8).</p>

        <div class="field" style="max-width:220px">
            <label for="match_date">Fecha del partido</label>
            <input type="date" id="match_date" name="match_date" value="<?= e($values['match_date']) ?>">
        </div>

        <div class="actions">
            <button class="btn btn-primary" type="submit">Guardar</button>
            <a class="btn btn-ghost" href="<?= e($back) ?>">Cancelar</a>
        </div>
    </form>

    <?php if ((int)$match['played']): ?>
        <form method="post" style="margin-top:14px" onsubmit="return confirm('¿Borrar el resultado de este partido?')">
            <?= csrf_field() ?>
            <input type="hidden" name="action" value="clear">
            <button class="btn btn-sm btn-danger" type="submit">Borrar resultado</button>
        </form>
    <?php endif; ?>
</div>
<?php page_footer();
