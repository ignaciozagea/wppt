<?php
require __DIR__ . '/../includes/bootstrap.php';
require_admin();

$pdo = db();
$errors = [];
$form = ['id' => 0, 'name' => '', 'player1' => '', 'player2' => ''];

if (is_post()) {
    check_csrf();
    $action = $_POST['action'] ?? '';

    if ($action === 'save') {
        $form = [
            'id' => (int)($_POST['id'] ?? 0),
            'name' => trim((string)($_POST['name'] ?? '')),
            'player1' => trim((string)($_POST['player1'] ?? '')),
            'player2' => trim((string)($_POST['player2'] ?? '')),
        ];
        if ($form['player1'] === '' || $form['player2'] === '') {
            $errors[] = 'Indica el nombre de los dos jugadores de la pareja.';
        }
        foreach (['name' => 'El nombre de la pareja', 'player1' => 'El jugador 1', 'player2' => 'El jugador 2'] as $k => $label) {
            if (text_len($form[$k]) > 100) {
                $errors[] = "$label no puede superar 100 caracteres.";
            }
        }
        if (!$errors) {
            $name = $form['name'] !== '' ? $form['name'] : $form['player1'] . ' / ' . $form['player2'];
            if ($form['id'] > 0) {
                $stmt = $pdo->prepare('UPDATE teams SET name = ?, player1 = ?, player2 = ? WHERE id = ?');
                $stmt->execute([$name, $form['player1'], $form['player2'], $form['id']]);
                flash('ok', "Pareja «{$name}» actualizada.");
            } else {
                $stmt = $pdo->prepare('INSERT INTO teams (name, player1, player2) VALUES (?, ?, ?)');
                $stmt->execute([$name, $form['player1'], $form['player2']]);
                flash('ok', "Pareja «{$name}» añadida.");
            }
            redirect('equipos.php');
        }
    }

    if ($action === 'delete') {
        $id = (int)($_POST['id'] ?? 0);
        try {
            $pdo->prepare('DELETE FROM teams WHERE id = ?')->execute([$id]);
            flash('ok', 'Pareja eliminada.');
        } catch (PDOException $e) {
            flash('error', 'No se puede eliminar: esta pareja participa en alguna liga. Elimina antes la liga.');
        }
        redirect('equipos.php');
    }
}

if (!$errors && isset($_GET['edit'])) {
    $stmt = $pdo->prepare('SELECT * FROM teams WHERE id = ?');
    $stmt->execute([(int)$_GET['edit']]);
    if ($row = $stmt->fetch()) {
        $form = ['id' => (int)$row['id'], 'name' => $row['name'], 'player1' => $row['player1'], 'player2' => $row['player2']];
        if ($row['name'] === $row['player1'] . ' / ' . $row['player2']) {
            $form['name'] = '';
        }
    }
}

$teams = $pdo->query(
    'SELECT t.*, (SELECT COUNT(*) FROM league_teams lt WHERE lt.team_id = t.id) AS leagues
     FROM teams t ORDER BY t.name'
)->fetchAll();

page_header('Parejas', true);
?>
<div class="page-head">
    <div>
        <h1>Parejas</h1>
        <p>Cada equipo está formado por una pareja de jugadores.</p>
    </div>
</div>

<div class="grid grid-2">
    <div class="card">
        <h2><?= $form['id'] ? 'Editar pareja' : 'Nueva pareja' ?></h2>
        <?php if ($errors): ?>
            <div class="alert alert-error"><ul class="errors"><?php foreach ($errors as $err): ?><li><?= e($err) ?></li><?php endforeach; ?></ul></div>
        <?php endif; ?>
        <form method="post">
            <?= csrf_field() ?>
            <input type="hidden" name="action" value="save">
            <input type="hidden" name="id" value="<?= (int)$form['id'] ?>">
            <div class="field">
                <label for="player1">Jugador 1</label>
                <input type="text" id="player1" name="player1" value="<?= e($form['player1']) ?>" required maxlength="100" autofocus>
            </div>
            <div class="field">
                <label for="player2">Jugador 2</label>
                <input type="text" id="player2" name="player2" value="<?= e($form['player2']) ?>" required maxlength="100">
            </div>
            <div class="field">
                <label for="name">Nombre de la pareja <small>(opcional)</small></label>
                <input type="text" id="name" name="name" value="<?= e($form['name']) ?>" maxlength="100" placeholder="Si lo dejas vacío: Jugador 1 / Jugador 2">
            </div>
            <div class="actions">
                <button class="btn btn-primary" type="submit"><?= $form['id'] ? 'Guardar cambios' : 'Añadir pareja' ?></button>
                <?php if ($form['id']): ?><a class="btn btn-ghost" href="equipos.php">Cancelar</a><?php endif; ?>
            </div>
        </form>
    </div>

    <div class="card">
        <h2>Parejas registradas (<?= count($teams) ?>)</h2>
        <?php if (!$teams): ?>
            <p class="muted">Aún no hay parejas. Añade la primera con el formulario.</p>
        <?php else: ?>
            <div class="table-scroll">
            <table class="table">
                <thead><tr><th>Pareja</th><th class="num">Ligas</th><th></th></tr></thead>
                <tbody>
                <?php foreach ($teams as $t): ?>
                    <tr>
                        <td><?= team_cell($t) ?></td>
                        <td class="num"><?= (int)$t['leagues'] ?></td>
                        <td>
                            <div class="actions" style="justify-content:flex-end">
                                <a class="btn btn-sm btn-ghost" href="?edit=<?= (int)$t['id'] ?>">Editar</a>
                                <form method="post" class="inline" onsubmit="return confirm('¿Eliminar esta pareja?')">
                                    <?= csrf_field() ?>
                                    <input type="hidden" name="action" value="delete">
                                    <input type="hidden" name="id" value="<?= (int)$t['id'] ?>">
                                    <button class="btn btn-sm btn-danger" type="submit" <?= $t['leagues'] ? 'disabled title="Participa en una liga"' : '' ?>>Borrar</button>
                                </form>
                            </div>
                        </td>
                    </tr>
                <?php endforeach; ?>
                </tbody>
            </table>
            </div>
        <?php endif; ?>
    </div>
</div>
<?php page_footer();
