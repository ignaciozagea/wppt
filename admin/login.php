<?php
require __DIR__ . '/../includes/bootstrap.php';

if (admin_count() === 0) {
    redirect('setup.php');
}
if (is_admin()) {
    redirect('index.php');
}

$error = '';
$username = '';

if (is_post()) {
    check_csrf();
    $username = trim((string)($_POST['username'] ?? ''));
    $password = (string)($_POST['password'] ?? '');

    $stmt = db()->prepare('SELECT * FROM admins WHERE username = ?');
    $stmt->execute([$username]);
    $admin = $stmt->fetch();

    if ($admin && password_verify($password, $admin['password_hash'])) {
        session_regenerate_id(true);
        $_SESSION['admin_id'] = (int)$admin['id'];
        $_SESSION['admin_name'] = $admin['username'];
        redirect('index.php');
    }
    $error = 'Usuario o contraseña incorrectos.';
    usleep(400000);
}

page_header('Acceso administrador', true);
?>
<div class="card auth-box">
    <h1>Acceso admin</h1>
    <p class="muted">Introduce tus credenciales de administrador.</p>
    <?php if ($error): ?><div class="alert alert-error"><?= e($error) ?></div><?php endif; ?>
    <form method="post">
        <?= csrf_field() ?>
        <div class="field">
            <label for="username">Usuario</label>
            <input type="text" id="username" name="username" value="<?= e($username) ?>" required autofocus>
        </div>
        <div class="field">
            <label for="password">Contraseña</label>
            <input type="password" id="password" name="password" required>
        </div>
        <button class="btn btn-primary" type="submit">Entrar</button>
    </form>
</div>
<?php page_footer();
