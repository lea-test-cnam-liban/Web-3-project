<?php
declare(strict_types=1);

const DB_HOST = '127.0.0.1';
const DB_NAME = 'lifeglow';
const DB_USER = 'root';
const DB_PASS = '';
const APP_TIMEZONE = 'Asia/Beirut';

date_default_timezone_set(APP_TIMEZONE);

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
    session_start();
}

function db(string $name = DB_NAME): PDO
{
    static $pool = [];
    if (!isset($pool[$name])) {
        $pool[$name] = new PDO(
            'mysql:host=' . DB_HOST . ';dbname=' . $name . ';charset=utf8mb4',
            DB_USER, DB_PASS,
            [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ]
        );
    }
    return $pool[$name];
}

function json_out(array $data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit;
}

function fail(int $status, string $message): void
{
    json_out(['error' => $message], $status);
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function require_csrf(): void
{
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($sent) || !hash_equals(csrf_token(), $sent)) {
        fail(403, 'Your session expired. Please refresh the page.');
    }
}

/**
 * Replace this with your real login check.
 * It should return the id of the signed-in user, or stop the request.
 */
function current_user_id(): int
{
    return (int) ($_SESSION['user_id'] ?? 1); // demo user from the SQL seed
}