
<?php
require_once __DIR__ . '/auth_temp.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'POST only'], 405);
}

$in = input();

$email = strtolower(trim($in['email'] ?? ''));
$pass = $in['password'] ?? '';

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $pass === '') {
    json_response(['error' => 'Please enter a valid email and password.'], 422);
}

$pdo = db();

$stmt = $pdo->prepare(
    'SELECT id, full_name, email, password_hash FROM users WHERE email = ?'
);

$stmt->execute([$email]);

$user = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$user || !password_verify($pass, $user['password_hash'])) {
    json_response(['error' => 'Incorrect email or password.'], 401);
}

session_regenerate_id(true);

$_SESSION['user_id'] = (int)$user['id'];

json_response([
    'ok' => true,
    'user' => [
        'user_id' => (int)$user['id'],
        'full_name' => $user['full_name'],
        'email' => $user['email']
    ]
]);
