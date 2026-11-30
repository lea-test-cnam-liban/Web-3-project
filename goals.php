<?php
require_once __DIR__ . '/../includes/auth.php';
date_default_timezone_set('Asia/Beirut');

$uid       = require_login();
$pdo       = db();
$in        = input();
$action    = $_GET['action'] ?? ($in['action'] ?? 'list');
$today     = date('Y-m-d');
$yesterday = date('Y-m-d', strtotime('-1 day'));

const GOAL_TYPES = ['hydration', 'calories', 'workout', 'mood', 'task', 'custom'];

function get_goal(PDO $pdo, int $id, int $uid): ?array {
    $s = $pdo->prepare('SELECT * FROM goal WHERE goal_id = ? AND user_id = ?');
    $s->execute([$id, $uid]);
    return $s->fetch() ?: null;
}

// A day counts for the streak when ALL active goals are completed that day.
function update_streak(PDO $pdo, int $uid, string $today, string $yesterday): void {
    $s = $pdo->prepare('SELECT COUNT(*) AS total, SUM(COALESCE(p.is_completed, 0)) AS done
                        FROM goal g
                        LEFT JOIN goal_progress p ON p.goal_id = g.goal_id AND p.progress_date = ?
                        WHERE g.user_id = ? AND g.is_active = 1');
    $s->execute([$today, $uid]);
    $r = $s->fetch();
    if ((int)$r['total'] === 0 || (int)$r['done'] < (int)$r['total']) return;

    $pdo->prepare('INSERT IGNORE INTO streak (user_id) VALUES (?)')->execute([$uid]);
    $q = $pdo->prepare('SELECT current_streak, longest_streak, last_completion_date FROM streak WHERE user_id = ?');
    $q->execute([$uid]);
    $st = $q->fetch();
    if ($st['last_completion_date'] === $today) return;   // already counted today

    $cur     = ($st['last_completion_date'] === $yesterday) ? (int)$st['current_streak'] + 1 : 1;
    $longest = max((int)$st['longest_streak'], $cur);
    $pdo->prepare('UPDATE streak SET current_streak = ?, longest_streak = ?, last_completion_date = ? WHERE user_id = ?')
        ->execute([$cur, $longest, $today, $uid]);
}

if ($action === 'list') {
    $s = $pdo->prepare('SELECT g.goal_id, g.title, g.goal_type, g.target_value, g.unit, g.is_active,
                               COALESCE(p.completed_value, 0) AS today_value,
                               COALESCE(p.is_completed, 0)    AS today_done
                        FROM goal g
                        LEFT JOIN goal_progress p ON p.goal_id = g.goal_id AND p.progress_date = ?
                        WHERE g.user_id = ?
                        ORDER BY g.is_active DESC, g.goal_id DESC');
    $s->execute([$today, $uid]);
    $goals = array_map(function ($g) {
        return [
            'goal_id'      => (int)$g['goal_id'],
            'title'        => $g['title'],
            'goal_type'    => $g['goal_type'],
            'target_value' => (float)$g['target_value'],
            'unit'         => $g['unit'],
            'is_active'    => (int)$g['is_active'],
            'today_value'  => (float)$g['today_value'],
            'today_done'   => (int)$g['today_done'],
        ];
    }, $s->fetchAll());

    $q = $pdo->prepare('SELECT current_streak, longest_streak, last_completion_date FROM streak WHERE user_id = ?');
    $q->execute([$uid]);
    $st = $q->fetch() ?: ['current_streak' => 0, 'longest_streak' => 0, 'last_completion_date' => null];
    $alive = in_array($st['last_completion_date'], [$today, $yesterday], true);   // streak broken after a missed day

    json_response(['goals' => $goals, 'streak' => [
        'current' => $alive ? (int)$st['current_streak'] : 0,
        'longest' => (int)$st['longest_streak'],
    ]]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(['error' => 'POST only'], 405);

if ($action === 'create') {
    $title  = trim($in['title'] ?? '');
    $type   = $in['goal_type'] ?? 'custom';
    $target = $in['target_value'] ?? '';
    $unit   = trim($in['unit'] ?? '') ?: null;
    if ($title === '' || mb_strlen($title) > 150)   json_response(['error' => 'Title is required (max 150 characters).'], 422);
    if (!in_array($type, GOAL_TYPES, true))         json_response(['error' => 'Invalid goal type.'], 422);
    if (!is_numeric($target) || (float)$target <= 0) json_response(['error' => 'Target must be a number greater than 0.'], 422);
    if ($unit !== null && mb_strlen($unit) > 30)    json_response(['error' => 'Unit is too long.'], 422);

    $pdo->prepare('INSERT INTO goal (user_id, title, goal_type, target_value, unit) VALUES (?,?,?,?,?)')
        ->execute([$uid, $title, $type, (float)$target, $unit]);
    json_response(['ok' => true], 201);
}

if ($action === 'log') {
    $id     = (int)($in['goal_id'] ?? 0);
    $amount = $in['amount'] ?? '';
    if (!is_numeric($amount) || (float)$amount <= 0) json_response(['error' => 'Enter an amount greater than 0.'], 422);
    $g = get_goal($pdo, $id, $uid);
    if (!$g)                json_response(['error' => 'Goal not found.'], 404);
    if (!$g['is_active'])   json_response(['error' => 'This goal is archived.'], 422);

    $sel = $pdo->prepare('SELECT progress_id, completed_value FROM goal_progress WHERE goal_id = ? AND progress_date = ?');
    $sel->execute([$id, $today]);
    $row  = $sel->fetch();
    $new  = ($row ? (float)$row['completed_value'] : 0.0) + (float)$amount;
    $done = $new >= (float)$g['target_value'] ? 1 : 0;

    if ($row) {
        $pdo->prepare('UPDATE goal_progress SET completed_value = ?, is_completed = ? WHERE progress_id = ?')
            ->execute([$new, $done, $row['progress_id']]);
    } else {
        $pdo->prepare('INSERT INTO goal_progress (goal_id, progress_date, completed_value, is_completed) VALUES (?,?,?,?)')
            ->execute([$id, $today, $new, $done]);
    }
    update_streak($pdo, $uid, $today, $yesterday);
    json_response(['ok' => true]);
}

if ($action === 'toggle') {
    $id = (int)($in['goal_id'] ?? 0);
    if (!get_goal($pdo, $id, $uid)) json_response(['error' => 'Goal not found.'], 404);
    $pdo->prepare('UPDATE goal SET is_active = ? WHERE goal_id = ? AND user_id = ?')
        ->execute([empty($in['is_active']) ? 0 : 1, $id, $uid]);
    json_response(['ok' => true]);
}

if ($action === 'delete') {
    $id = (int)($in['goal_id'] ?? 0);
    $pdo->prepare('DELETE FROM goal WHERE goal_id = ? AND user_id = ?')->execute([$id, $uid]);
    json_response(['ok' => true]);
}

json_response(['error' => 'Unknown action.'], 400);