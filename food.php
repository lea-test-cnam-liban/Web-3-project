<?php

require_once __DIR__ . '/../includes/auth.php';
date_default_timezone_set('Asia/Beirut');

$uid    = require_login();
$pdo    = db();
$in     = input();
$action = $_GET['action'] ?? ($in['action'] ?? 'list');
$today  = date('Y-m-d');

function valid_date($d): bool {
    $x = DateTime::createFromFormat('Y-m-d', (string)$d);
    return $x && $x->format('Y-m-d') === $d;
}

if ($action === 'list') {
    $date = $_GET['date'] ?? $today;
    if (!valid_date($date)) json_response(['error' => 'Invalid date.'], 422);
    $next = date('Y-m-d', strtotime($date . ' +1 day'));

    $s = $pdo->prepare('SELECT food_id, food_name, quantity, calories, logged_at
                        FROM food_entry
                        WHERE user_id = ? AND logged_at >= ? AND logged_at < ?
                        ORDER BY logged_at, food_id');
    $s->execute([$uid, $date, $next]);
    $entries = array_map(function ($e) {
        return [
            'food_id'   => (int)$e['food_id'],
            'food_name' => $e['food_name'],
            'quantity'  => $e['quantity'],
            'calories'  => (int)$e['calories'],
            'time'      => substr($e['logged_at'], 11, 5),
        ];
    }, $s->fetchAll());

    // Daily calorie target comes from the user's active "calories" goal (Goals page), if any.
    $g = $pdo->prepare("SELECT target_value FROM goal
                        WHERE user_id = ? AND goal_type = 'calories' AND is_active = 1
                        ORDER BY goal_id DESC LIMIT 1");
    $g->execute([$uid]);
    $goal = $g->fetchColumn();

    json_response([
        'date'    => $date,
        'entries' => $entries,
        'total'   => array_sum(array_column($entries, 'calories')),
        'goal'    => $goal === false ? null : (float)$goal,
    ]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(['error' => 'POST only'], 405);

if ($action === 'create') {
    $name = trim($in['food_name'] ?? '');
    $qty  = trim($in['quantity'] ?? '') ?: null;
    $cal  = $in['calories'] ?? '';
    $date = trim($in['date'] ?? '') ?: $today;

    if ($name === '' || mb_strlen($name) > 120)        json_response(['error' => 'Food name is required (max 120 characters).'], 422);
    if ($qty !== null && mb_strlen($qty) > 50)         json_response(['error' => 'Quantity is too long (max 50 characters).'], 422);
    if (!is_numeric($cal) || $cal < 0 || $cal > 20000) json_response(['error' => 'Calories must be a number between 0 and 20000.'], 422);
    if (!valid_date($date) || $date > $today)          json_response(['error' => 'Invalid date.'], 422);

    $pdo->prepare('INSERT INTO food_entry (user_id, food_name, quantity, calories, logged_at) VALUES (?,?,?,?,?)')
        ->execute([$uid, $name, $qty, (int)round((float)$cal), $date . ' ' . date('H:i:s')]);
    json_response(['ok' => true], 201);
}

if ($action === 'delete') {
    $id = (int)($in['food_id'] ?? 0);
    $pdo->prepare('DELETE FROM food_entry WHERE food_id = ? AND user_id = ?')->execute([$id, $uid]);
    json_response(['ok' => true]);
}

json_response(['error' => 'Unknown action.'], 400);