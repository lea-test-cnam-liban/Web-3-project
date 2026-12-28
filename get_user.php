
<?php
require_once __DIR__ . '/auth_temp.php';

$userId = require_login();

$pdo = db();

$stmt = $pdo->prepare(
    'SELECT full_name FROM users WHERE id = ?'
);

$stmt->execute([$userId]);

$user = $stmt->fetch();

if (!$user) {
    json_response(['error' => 'User not found'], 404);
}

json_response([
    'ok' => true,
    'full_name' => $user['full_name']
]);
