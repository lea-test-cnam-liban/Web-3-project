<?php
session_start();
require __DIR__ . '/db.php';          // gives $pdo
require __DIR__ . '/ai_config.php';   // private: key, address, model
header('Content-Type: application/json; charset=utf-8');

function out(array $d, int $code = 200): void {
    http_response_code($code);
    echo json_encode($d, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['error' => 'POST only'], 405);

$uid = $_SESSION['user_id'] ?? 1;   // temporary, same as the other pages
$in  = json_decode(file_get_contents('php://input'), true) ?? [];

$msg = trim((string)($in['message'] ?? ''));
if ($msg === '' || mb_strlen($msg) > 500) {
    out(['error' => 'Write a message of up to 500 characters.'], 422);
}

// Keep the last 8 messages of the conversation
$history = [];
foreach (array_slice((array)($in['history'] ?? []), -8) as $h) {
    $role = $h['role'] ?? '';
    $text = trim((string)($h['content'] ?? ''));
    if (in_array($role, ['user', 'assistant'], true) && $text !== '') {
        $history[] = ['role' => $role, 'content' => mb_substr($text, 0, 1000)];
    }
}

// ---------- Today's data from the tracker ----------
$q = function (string $sql, array $p = []) use ($pdo) {
    try { $s = $pdo->prepare($sql); $s->execute($p); return $s; }
    catch (Throwable $e) { return null; }
};

$lines = [];

if ($s = $q('SELECT COALESCE(SUM(amount_ml),0) FROM water_logs WHERE user_id=? AND log_date=CURDATE()', [$uid])) {
    $ml = (int)$s->fetchColumn();
    $g  = 2000;
    if ($s2 = $q('SELECT goal_ml FROM water_goals WHERE user_id=?', [$uid])) $g = (int)($s2->fetchColumn() ?: 2000);
    $lines[] = "Water today: $ml ml (goal $g ml).";
}

if ($s = $q('SELECT COALESCE(SUM(duration_min),0), GROUP_CONCAT(DISTINCT workout_type) FROM workout_logs WHERE user_id=? AND log_date=CURDATE()', [$uid])) {
    [$min, $types] = $s->fetch(PDO::FETCH_NUM);
    $g = 45;
    if ($s2 = $q('SELECT goal_min FROM workout_goals WHERE user_id=?', [$uid])) $g = (int)($s2->fetchColumn() ?: 45);
    $lines[] = "Workout today: " . (int)$min . " min (goal $g min)" . ($types ? ", types: $types" : '') . '.';
}

if ($s = $q('SELECT COALESCE(SUM(calories),0) FROM food_entry WHERE user_id=? AND DATE(logged_at)=CURDATE()', [$uid])) {
    $lines[] = 'Calories eaten today: ' . (int)$s->fetchColumn() . ' kcal.';
}

if ($s = $q('SELECT status, COUNT(*) FROM task WHERE user_id=? GROUP BY status', [$uid])) {
    $c = $s->fetchAll(PDO::FETCH_KEY_PAIR);
    $done = (int)($c['completed'] ?? 0);
    $open = array_sum($c) - $done;
    $lines[] = "Tasks: $done done, $open still open.";
    if ($open && ($s2 = $q("SELECT title, due_date FROM task WHERE user_id=? AND status<>'completed' ORDER BY due_date IS NULL, due_date, task_id DESC LIMIT 5", [$uid]))) {
        foreach ($s2->fetchAll() as $t) {
            $lines[] = '- Open task: ' . $t['title'] . ($t['due_date'] ? ' (due ' . $t['due_date'] . ')' : '');
        }
    }
}

if ($s = $q('SELECT mood_level, energy_level FROM mood_checkins WHERE user_id=? AND checkin_date=CURDATE()', [$uid])) {
    if ($r = $s->fetch()) $lines[] = "Mood check-in today: mood {$r['mood_level']}/5, energy {$r['energy_level']}/5.";
}

if ($s = $q('SELECT current_streak FROM streak WHERE user_id=?', [$uid])) {
    $st = $s->fetchColumn();
    if ($st !== false) $lines[] = "Goal streak: $st days.";
}

// ---------- Instructions for the assistant ----------
$system = "You are LifeGlow Assistant, a friendly wellness and productivity coach inside a personal tracker app. "
  . "Give practical, encouraging suggestions: organizing the day, building habits, simple home workouts, hydration, balanced eating, sleep, and motivation. "
  . "Use the user's data below when it helps, and do not invent data that is not listed. "
  . "You are not a doctor. Never diagnose, prescribe, or give medical treatment advice, and do not suggest extreme diets or specific calorie restriction targets. "
  . "For symptoms or medical questions, say you cannot help with that and suggest a health professional. "
  . "If the user seems to be in crisis or mentions harming themselves, respond with care and encourage them to contact local emergency services or someone they trust. "
  . "Keep answers under 150 words, in plain text without markdown symbols (short lines starting with '-' are fine). "
  . "Reply in the same language the user writes in.";
if ($lines) $system .= "\n\nUser's data for today:\n" . implode("\n", $lines);

$messages = array_merge(
    [['role' => 'system', 'content' => $system]],
    $history,
    [['role' => 'user', 'content' => $msg]]
);

// ---------- Call the AI service ----------
$ch = curl_init(AI_BASE_URL . '/chat/completions');
curl_setopt_array($ch, [
    CURLOPT_POST           => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT        => 40,
    CURLOPT_HTTPHEADER     => [
        'Content-Type: application/json',
        'Authorization: Bearer ' . AI_API_KEY,
    ],
    CURLOPT_POSTFIELDS     => json_encode([
        'model'       => AI_MODEL,
        'messages'    => $messages,
        'max_tokens'  => 1200,
        'temperature' => 0.7,
    ]),
]);
$raw    = curl_exec($ch);
$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);

if ($raw === false) {
    error_log('[LifeGlow AI] cURL: ' . curl_error($ch));
    out(['error' => 'Could not reach the assistant. Please try again.'], 502);
}
if ($status === 429) out(['error' => 'The assistant is busy right now. Try again in a minute.'], 429);
if ($status !== 200) {
    error_log('[LifeGlow AI] HTTP ' . $status . ': ' . substr($raw, 0, 300));
    out(['error' => 'The assistant is not available right now.'], 502);
}

$data  = json_decode($raw, true);
$reply = trim((string)($data['choices'][0]['message']['content'] ?? ''));
if ($reply === '') out(['error' => 'The assistant gave an empty answer. Please try again.'], 502);

out(['reply' => $reply]);