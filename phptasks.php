<?php
// One endpoint for the Tasks feature.
//   GET  api/tasks.php?action=list
//   POST api/tasks.php  {action:"create", title, description?, due_date?, priority?}
//   POST api/tasks.php  {action:"update", task_id, status?, title?, description?, due_date?, priority?}
//   POST api/tasks.php  {action:"delete", task_id}
require_once __DIR__ . '/../includes/auth.php';

$uid    = require_login();
$pdo    = db();
$in     = input();
$action = $_GET['action'] ?? ($in['action'] ?? 'list');

const PRIORITIES = ['low', 'medium', 'high'];
const STATUSES   = ['pending', 'in_progress', 'completed'];

function valid_date($d): bool {
    $x = DateTime::createFromFormat('Y-m-d', (string)$d);
    return $x && $x->format('Y-m-d') === $d;
}

function get_task(PDO $pdo, int $id, int $uid): ?array {
    $s = $pdo->prepare('SELECT * FROM task WHERE task_id = ? AND user_id = ?');
    $s->execute([$id, $uid]);
    return $s->fetch() ?: null;
}

if ($action === 'list') {
    $s = $pdo->prepare("SELECT task_id, title, description, due_date, priority, status
                        FROM task WHERE user_id = ?
                        ORDER BY status = 'completed', due_date IS NULL, due_date, task_id DESC");
    $s->execute([$uid]);
    json_response(['tasks' => $s->fetchAll()]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(['error' => 'POST only'], 405);

if ($action === 'create') {
    $title = trim($in['title'] ?? '');
    $desc  = trim($in['description'] ?? '') ?: null;
    $due   = trim($in['due_date'] ?? '') ?: null;
    $prio  = $in['priority'] ?? 'medium';
    if ($title === '' || mb_strlen($title) > 150) json_response(['error' => 'Title is required (max 150 characters).'], 422);
    if (!in_array($prio, PRIORITIES, true))       json_response(['error' => 'Invalid priority.'], 422);
    if ($due !== null && !valid_date($due))       json_response(['error' => 'Invalid date.'], 422);

    $pdo->prepare('INSERT INTO task (user_id, title, description, due_date, priority) VALUES (?,?,?,?,?)')
        ->execute([$uid, $title, $desc, $due, $prio]);
    json_response(['ok' => true, 'task' => get_task($pdo, (int)$pdo->lastInsertId(), $uid)], 201);
}

if ($action === 'update') {
    $id = (int)($in['task_id'] ?? 0);
    if (!get_task($pdo, $id, $uid)) json_response(['error' => 'Task not found.'], 404);

    $set = []; $vals = [];
    if (isset($in['status'])) {
        if (!in_array($in['status'], STATUSES, true)) json_response(['error' => 'Invalid status.'], 422);
        $set[] = 'status = ?'; $vals[] = $in['status'];
    }
    if (isset($in['priority'])) {
        if (!in_array($in['priority'], PRIORITIES, true)) json_response(['error' => 'Invalid priority.'], 422);
        $set[] = 'priority = ?'; $vals[] = $in['priority'];
    }
    if (isset($in['title'])) {
        $t = trim($in['title']);
        if ($t === '' || mb_strlen($t) > 150) json_response(['error' => 'Invalid title.'], 422);
        $set[] = 'title = ?'; $vals[] = $t;
    }
    if (array_key_exists('description', $in)) { $set[] = 'description = ?'; $vals[] = trim((string)$in['description']) ?: null; }
    if (array_key_exists('due_date', $in)) {
        $d = trim((string)$in['due_date']) ?: null;
        if ($d !== null && !valid_date($d)) json_response(['error' => 'Invalid date.'], 422);
        $set[] = 'due_date = ?'; $vals[] = $d;
    }
    if (!$set) json_response(['error' => 'Nothing to update.'], 422);

    $vals[] = $id; $vals[] = $uid;
    $pdo->prepare('UPDATE task SET ' . implode(', ', $set) . ' WHERE task_id = ? AND user_id = ?')->execute($vals);
    json_response(['ok' => true, 'task' => get_task($pdo, $id, $uid)]);
}

if ($action === 'delete') {
    $id = (int)($in['task_id'] ?? 0);
    $pdo->prepare('DELETE FROM task WHERE task_id = ? AND user_id = ?')->execute([$id, $uid]);
    json_response(['ok' => true]);
}

json_response(['error' => 'Unknown action.'], 400);