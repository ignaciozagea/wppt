<?php
require __DIR__ . '/../includes/bootstrap.php';

// Solo disponible mientras no exista ningún administrador
if (admin_count() > 0) {
    redirect('login.php');
}

$errors = [];
$username = '';

if (is_post()) {
    check_csrf();
    $username = trim((string)($_POST['username'] ?? ''));
    $password = (string)($_POST['password'] ?? '');
    $password2 = (string)($_POST['password2'] ?? '');

    if (text_len($username) < 3 || text_len($username) > 50) {
        $errors[] = 'El usuario debe tener entre 3 y 50 caracteres.';
    }
    if (strlen($password) < 8) {
        $errors[] = 'La contraseña debe tener al menos 8 caracteres.';
    }
    if ($password !== $password2) {
        $errors[] = 'Las contraseñas no coinciden.';
    }

    if (!$errors) {
        $stmt = db()->prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)');
        $stmt->execute([$username, password_hash($password, PASSWORD_DEFAULT)]);
        session_regenerate_id(true);
        $_SESSION['admin_id'] = (int)db()->lastInsertId();
        $_SESSION['admin_name'] = $username;
        flash('ok', '¡Administrador creado! Empieza dando de alta las parejas.');
        redirect('equipos.php');
    }
}

page_header('Crear administrador', true);
?>
<div class="card auth-box">
    <h1>Bienvenido</h1>
    <p class="muted">Crea tu cuenta de administrador de <?= e(APP_NAME) ?>. Solo se pide la primera vez.</p>
    <?php if ($errors): ?>
        <div class="alert alert-error"><ul class="errors"><?php foreach ($errors as $err): ?><li><?= e($err) ?></li><?php endforeach; ?></ul></div>
    <?php endif; ?>
    <form method="post">
        <?= csrf_field() ?>
        <div class="field">
            <label for="username">Usuario</label>
            <input type="text" id="username" name="username" value="<?= e($username) ?>" required autofocus>
        </div>
        <div class="field">
            <label for="password">Contraseña <small>(mín. 8 caracteres)</small></label>
            <input type="password" id="password" name="password" required minlength="8">
        </div>
        <div class="field">
            <label for="password2">Repite la contraseña</label>
            <input type="password" id="password2" name="password2" required minlength="8">
        </div>
        <button class="btn btn-primary" type="submit">Crear administrador</button>
    </form>
</div>
<?php page_footer();
