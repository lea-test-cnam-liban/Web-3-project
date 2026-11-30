<?php

session_start();
require_once __DIR__ . '/db.php';   // creates $pdo

function db(): PDO {
    global $pdo;
    return $pdo;
}

function require_login(): int {
    return (int) ($_SESSION['user_id'] ?? 1);
}

function input(): array {
    $d = json_decode(file_get_contents('php://input'), true);
    return is_array($d) ? $d : [];
}

function json_response($data, int $code = 200): void {
    http_response_code($code);
    header('Content-Type: application/json');
    echo json_encode($data);
    exit;
}