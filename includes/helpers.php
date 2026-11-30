<?php

function e($value): string
{
    return htmlspecialchars((string)$value, ENT_QUOTES, 'UTF-8');
}

function redirect(string $url): void
{
    header('Location: ' . $url);
    exit;
}

function flash(string $type, string $message): void
{
    $_SESSION['flash'][] = [$type, $message];
}

function take_flashes(): array
{
    $flashes = $_SESSION['flash'] ?? [];
    unset($_SESSION['flash']);
    return $flashes;
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf" value="' . e(csrf_token()) . '">';
}

function check_csrf(): void
{
    if (!hash_equals(csrf_token(), (string)($_POST['csrf'] ?? ''))) {
        http_response_code(400);
        exit('La sesión ha caducado. Vuelve atrás y recarga la página.');
    }
}

function is_admin(): bool
{
    return !empty($_SESSION['admin_id']);
}

function admin_count(): int
{
    return (int)db()->query('SELECT COUNT(*) FROM admins')->fetchColumn();
}

function require_admin(): void
{
    if (admin_count() === 0) {
        redirect('setup.php');
    }
    if (!is_admin()) {
        redirect('login.php');
    }
}

function is_post(): bool
{
    return $_SERVER['REQUEST_METHOD'] === 'POST';
}

function valid_date(string $value): bool
{
    $d = DateTime::createFromFormat('Y-m-d', $value);
    return $d !== false && $d->format('Y-m-d') === $value;
}

function format_date(?string $value): string
{
    if (!$value) {
        return 'Fecha por definir';
    }
    $d = DateTime::createFromFormat('Y-m-d', $value);
    if (!$d) {
        return $value;
    }
    $days = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    return $days[(int)$d->format('w')] . ' ' . $d->format('d/m/Y');
}

function text_len(string $s): int
{
    return function_exists('mb_strlen') ? mb_strlen($s) : strlen($s);
}
