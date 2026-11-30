<?php

function db(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    try {
        $pdo = new PDO(
            'mysql:host=' . DB_HOST . ';charset=utf8mb4',
            DB_USER,
            DB_PASS,
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]
        );
    } catch (PDOException $e) {
        http_response_code(500);
        exit('No se puede conectar con MySQL. Comprueba que MySQL está arrancado en XAMPP y revisa includes/config.php.');
    }

    $pdo->exec('CREATE DATABASE IF NOT EXISTS `' . DB_NAME . '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    $pdo->exec('USE `' . DB_NAME . '`');
    install_schema($pdo);

    return $pdo;
}

function install_schema(PDO $pdo): void
{
    if ($pdo->query("SHOW TABLES LIKE 'matches'")->fetchColumn()) {
        return;
    }

    $pdo->exec("CREATE TABLE IF NOT EXISTS admins (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB");

    $pdo->exec("CREATE TABLE IF NOT EXISTS teams (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        player1 VARCHAR(100) NOT NULL,
        player2 VARCHAR(100) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB");

    $pdo->exec("CREATE TABLE IF NOT EXISTS leagues (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        season VARCHAR(50) NULL,
        start_date DATE NULL,
        days_between INT NOT NULL DEFAULT 7,
        points_win INT NOT NULL DEFAULT 3,
        points_loss INT NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB");

    $pdo->exec("CREATE TABLE IF NOT EXISTS league_teams (
        league_id INT NOT NULL,
        team_id INT NOT NULL,
        PRIMARY KEY (league_id, team_id),
        CONSTRAINT fk_lt_league FOREIGN KEY (league_id) REFERENCES leagues(id) ON DELETE CASCADE,
        CONSTRAINT fk_lt_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB");

    $pdo->exec("CREATE TABLE IF NOT EXISTS matches (
        id INT AUTO_INCREMENT PRIMARY KEY,
        league_id INT NOT NULL,
        round INT NOT NULL,
        leg TINYINT NOT NULL,
        home_team_id INT NOT NULL,
        away_team_id INT NOT NULL,
        match_date DATE NULL,
        s1_home TINYINT UNSIGNED NULL, s1_away TINYINT UNSIGNED NULL,
        s2_home TINYINT UNSIGNED NULL, s2_away TINYINT UNSIGNED NULL,
        s3_home TINYINT UNSIGNED NULL, s3_away TINYINT UNSIGNED NULL,
        played TINYINT(1) NOT NULL DEFAULT 0,
        INDEX idx_league_round (league_id, round),
        CONSTRAINT fk_m_league FOREIGN KEY (league_id) REFERENCES leagues(id) ON DELETE CASCADE,
        CONSTRAINT fk_m_home FOREIGN KEY (home_team_id) REFERENCES teams(id) ON DELETE RESTRICT,
        CONSTRAINT fk_m_away FOREIGN KEY (away_team_id) REFERENCES teams(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB");
}
