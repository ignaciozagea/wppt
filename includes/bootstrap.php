<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

if (session_status() !== PHP_SESSION_ACTIVE) {
    session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
    session_start();
}

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/league.php';
require_once __DIR__ . '/views.php';

// Ruta relativa a la raíz de la app (las páginas de admin están un nivel más abajo)
define('BASE', basename(dirname($_SERVER['SCRIPT_FILENAME'])) === 'admin' ? '../' : '');
