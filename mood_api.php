<?php
declare(strict_types=1);

require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$uid    = current_user_id();
$action = (string) ($_GET['action'] ?? '');
$method = $_SERVER['REQUEST_METHOD'];
$input  = [];

if ($method === 'POST') {
    require_csrf();
    $decoded = json_decode(file_get_contents('php://input') ?: '', true);
    $input = is_array($decoded) ? $decoded : [];
}


function compute_streak(array $dates, string $today): int
{
    $set = array_flip($dates);
    $d = new DateTimeImmutable($today);
    if (!isset($set[$d->format('Y-m-d')])) {
        $d = $d->modify('-1 day'); 
    }
    $n = 0;
    while (isset($set[$d->format('Y-m-d')])) {
        $n++;
        $d = $d->modify('-1 day');
    }
    return $n;
}

function journal_entries(PDO $pdo, int $uid): array
{
    $st = $pdo->prepare(
        'SELECT id, prompt, content, created_at FROM mood_journal_entries
         WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 20'
    );
    $st->execute([$uid]);
    return array_map(static fn($r) => [
        'id' => (int) $r['id'], 'prompt' => $r['prompt'],
        'content' => $r['content'], 'created_at' => $r['created_at'],
    ], $st->fetchAll());
}

function build_summary(PDO $pdo, int $uid): array
{
    $today = date('Y-m-d');
    $name = '';
    try {
        $st = $pdo->prepare('SELECT first_name FROM users WHERE id = ?');
        $st->execute([$uid]);
        $name = (string) ($st->fetchColumn() ?: '');
    } catch (Throwable $e) { /* users table not set up yet */ }

    $st = $pdo->prepare(
        'SELECT id, mood_level, energy_level, note FROM mood_checkins
         WHERE user_id = ? AND checkin_date = ?'
    );
    $st->execute([$uid, $today]);
    $row = $st->fetch();
    $todayData = null;
    if ($row) {
        $f = $pdo->prepare('SELECT feeling_id FROM mood_checkin_feelings WHERE checkin_id = ?');
        $f->execute([$row['id']]);
        $todayData = [
            'mood_level'   => (int) $row['mood_level'],
            'energy_level' => (int) $row['energy_level'],
            'note'         => $row['note'],
            'feelings'     => array_map('intval', $f->fetchAll(PDO::FETCH_COLUMN)),
        ];
    }

    $st = $pdo->prepare(
        'SELECT checkin_date FROM mood_checkins WHERE user_id = ? ORDER BY checkin_date DESC LIMIT 400'
    );
    $st->execute([$uid]);
    $streak = compute_streak($st->fetchAll(PDO::FETCH_COLUMN), $today);

    $start = (new DateTimeImmutable($today))->modify('-6 days')->format('Y-m-d');
    $st = $pdo->prepare(
        'SELECT checkin_date, mood_level FROM mood_checkins WHERE user_id = ? AND checkin_date >= ?'
    );
    $st->execute([$uid, $start]);
    $byDate = array_column($st->fetchAll(), 'mood_level', 'checkin_date');

    $week = [];
    $sum = 0;
    $count = 0;
    for ($i = 6; $i >= 0; $i--) {
        $d = (new DateTimeImmutable($today))->modify("-$i days");
        $key = $d->format('Y-m-d');
        $level = isset($byDate[$key]) ? (int) $byDate[$key] : null;
        if ($level) { $sum += $level; $count++; }
        $week[] = ['label' => $d->format('D'), 'mood_level' => $level, 'is_today' => $i === 0];
    }

    $since = (new DateTimeImmutable($today))->modify('-29 days')->format('Y-m-d');
    $st = $pdo->prepare(
        'SELECT f.name FROM mood_checkin_feelings cf
         JOIN mood_checkins c ON c.id = cf.checkin_id
         JOIN mood_feelings f ON f.id = cf.feeling_id
         WHERE c.user_id = ? AND c.checkin_date >= ?
         GROUP BY f.id, f.name ORDER BY COUNT(*) DESC, f.name LIMIT 3'
    );
    $st->execute([$uid, $since]);
    $top = $st->fetchAll(PDO::FETCH_COLUMN);

    $feelings = $pdo->query('SELECT id, name FROM mood_feelings ORDER BY sort_order, name')->fetchAll();

    return [
        'csrf'             => csrf_token(),
        'user_name'        => $name,
        'today'            => $todayData,
        'checked_in_today' => $todayData !== null,
        'streak'           => $streak,
        'week'             => $week,
        'week_average'     => $count ? round($sum / $count, 1) : null,
        'top_feelings'     => $top,
        'feelings'         => array_map(static fn($r) => ['id' => (int) $r['id'], 'name' => $r['name']], $feelings),
    ];
}

try {
       $pdo = db();

    switch ($action) {

        case 'summary':
            json_out(build_summary($pdo, $uid));

        case 'journal':
            json_out(['entries' => journal_entries($pdo, $uid)]);

        case 'save_checkin':
            if ($method !== 'POST') fail(405, 'Method not allowed.');
            $mood   = (int) ($input['mood_level'] ?? 0);
            $energy = (int) ($input['energy_level'] ?? 0);
            $note   = trim((string) ($input['note'] ?? ''));
            $ids    = array_values(array_unique(array_map('intval', (array) ($input['feelings'] ?? []))));

            if ($mood < 1 || $mood > 5 || $energy < 1 || $energy > 5) {
                fail(422, 'Choose how you feel and set your energy level.');
            }
            if (mb_strlen($note) > 500) fail(422, 'Your note is too long. Keep it under 500 characters.');
            if (count($ids) > 5) fail(422, 'Choose up to 5 feelings.');

            $today = date('Y-m-d');
            $pdo->beginTransaction();
            $pdo->prepare(
                'INSERT INTO mood_checkins (user_id, checkin_date, mood_level, energy_level, note)
                 VALUES (?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE mood_level = VALUES(mood_level),
                   energy_level = VALUES(energy_level), note = VALUES(note)'
            )->execute([$uid, $today, $mood, $energy, $note !== '' ? $note : null]);

            $st = $pdo->prepare('SELECT id FROM mood_checkins WHERE user_id = ? AND checkin_date = ?');
            $st->execute([$uid, $today]);
            $checkinId = (int) $st->fetchColumn();

            $pdo->prepare('DELETE FROM mood_checkin_feelings WHERE checkin_id = ?')->execute([$checkinId]);
            $ins = $pdo->prepare(
                'INSERT INTO mood_checkin_feelings (checkin_id, feeling_id)
                 SELECT ?, id FROM mood_feelings WHERE id = ?'
            );
            foreach ($ids as $fid) {
                $ins->execute([$checkinId, $fid]);
            }
            $pdo->commit();

            json_out(build_summary($pdo, $uid));

        case 'save_journal':
            if ($method !== 'POST') fail(405, 'Method not allowed.');
            $content = trim((string) ($input['content'] ?? ''));
            $prompt  = trim((string) ($input['prompt'] ?? ''));
            if ($content === '') fail(422, 'Write a few words before saving.');
            if (mb_strlen($content) > 5000) fail(422, 'Your entry is too long. Keep it under 5000 characters.');

            $pdo->prepare('INSERT INTO mood_journal_entries (user_id, prompt, content) VALUES (?, ?, ?)')
                ->execute([$uid, $prompt !== '' ? mb_substr($prompt, 0, 255) : null, $content]);
            json_out(['entries' => journal_entries($pdo, $uid)], 201);

        case 'delete_journal':
            if ($method !== 'POST') fail(405, 'Method not allowed.');
            $id = (int) ($input['id'] ?? 0);
            $pdo->prepare('DELETE FROM mood_journal_entries WHERE id = ? AND user_id = ?')->execute([$id, $uid]);
            json_out(['entries' => journal_entries($pdo, $uid)]);

        default:
            fail(400, 'Unknown action.');
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[LifeGlow mood] ' . $e->getMessage());
    fail(500, 'We could not complete that. Please try again in a moment.');
}