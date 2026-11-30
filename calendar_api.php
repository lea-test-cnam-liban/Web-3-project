<?php
declare(strict_types=1);

require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

const EVENT_COLORS = ['purple', 'pink', 'cyan', 'teal', 'orange'];
const EVENT_COLUMNS = 'id, title, event_date, start_time, end_time, all_day, color, location, notes';
const EVENT_ORDER = 'ORDER BY event_date, all_day DESC, start_time, id';

$uid    = current_user_id();
$action = (string) ($_GET['action'] ?? '');
$method = $_SERVER['REQUEST_METHOD'];
$input  = [];

if ($method === 'POST') {
    require_csrf();
    $decoded = json_decode(file_get_contents('php://input') ?: '', true);
    $input = is_array($decoded) ? $decoded : [];
}

function valid_date(string $s): bool
{
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', $s);
    return $d !== false && $d->format('Y-m-d') === $s;
}

function valid_time(?string $s): bool
{
    return $s === null || $s === '' || preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $s) === 1;
}

function shape(array $r): array
{
    return [
        'id'         => (int) $r['id'],
        'title'      => $r['title'],
        'event_date' => $r['event_date'],
        'start_time' => $r['start_time'] ? substr($r['start_time'], 0, 5) : null,
        'end_time'   => $r['end_time'] ? substr($r['end_time'], 0, 5) : null,
        'all_day'    => (bool) $r['all_day'],
        'color'      => $r['color'],
        'location'   => $r['location'],
        'notes'      => $r['notes'],
    ];
}

function events_between(PDO $pdo, int $uid, string $from, string $to): array
{
    $st = $pdo->prepare(
        'SELECT ' . EVENT_COLUMNS . ' FROM calendar_events
         WHERE user_id = ? AND event_date BETWEEN ? AND ? ' . EVENT_ORDER
    );
    $st->execute([$uid, $from, $to]);
    return array_map('shape', $st->fetchAll());
}

function upcoming_events(PDO $pdo, int $uid, string $from): array
{
    $st = $pdo->prepare(
        'SELECT ' . EVENT_COLUMNS . ' FROM calendar_events
         WHERE user_id = ? AND event_date >= ? ' . EVENT_ORDER . ' LIMIT 5'
    );
    $st->execute([$uid, $from]);
    return array_map('shape', $st->fetchAll());
}

try {
    $pdo = db('calendar');

    switch ($action) {

        case 'summary':
            $today = (string) ($_GET['today'] ?? '');
            if (!valid_date($today)) $today = date('Y-m-d');
            json_out([
                'csrf'         => csrf_token(),
                'today'        => $today,
                'today_events' => events_between($pdo, $uid, $today, $today),
                'upcoming'     => upcoming_events($pdo, $uid, $today),
            ]);

        case 'events':
            $from = (string) ($_GET['from'] ?? '');
            $to   = (string) ($_GET['to'] ?? '');
            if (!valid_date($from) || !valid_date($to) || $to < $from) fail(422, 'Invalid date range.');
            $days = (int) ((strtotime($to) - strtotime($from)) / 86400);
            if ($days > 62) fail(422, 'The date range is too large.');
            json_out(['events' => events_between($pdo, $uid, $from, $to)]);

        case 'save_event':
            if ($method !== 'POST') fail(405, 'Method not allowed.');

            $id       = isset($input['id']) ? (int) $input['id'] : 0;
            $title    = trim((string) ($input['title'] ?? ''));
            $date     = (string) ($input['event_date'] ?? '');
            $allDay   = (bool) ($input['all_day'] ?? false);
            $start    = isset($input['start_time']) ? (string) $input['start_time'] : null;
            $end      = isset($input['end_time']) ? (string) $input['end_time'] : null;
            $color    = (string) ($input['color'] ?? 'purple');
            $location = trim((string) ($input['location'] ?? ''));
            $notes    = trim((string) ($input['notes'] ?? ''));

            if ($title === '' || mb_strlen($title) > 120) fail(422, 'Give your event a title of up to 120 characters.');
            if (!valid_date($date)) fail(422, 'Choose a valid date.');
            if (!valid_time($start) || !valid_time($end)) fail(422, 'Choose valid times.');
            if (!in_array($color, EVENT_COLORS, true)) $color = 'purple';
            if (mb_strlen($location) > 120) fail(422, 'The location is too long.');
            if (mb_strlen($notes) > 1000) fail(422, 'The notes are too long.');

            if ($allDay) {
                $start = $end = null;
            } else {
                $start = $start !== '' ? $start : null;
                $end   = $end !== '' ? $end : null;
                if ($start !== null && $end !== null && $end < $start) fail(422, 'The end time must be after the start time.');
            }

            $values = [$title, $date, $start, $end, $allDay ? 1 : 0, $color,
                       $location !== '' ? $location : null, $notes !== '' ? $notes : null];

            if ($id > 0) {
                $own = $pdo->prepare('SELECT COUNT(*) FROM calendar_events WHERE id = ? AND user_id = ?');
                $own->execute([$id, $uid]);
                if (!$own->fetchColumn()) fail(404, 'That event no longer exists.');

                $pdo->prepare(
                    'UPDATE calendar_events SET title = ?, event_date = ?, start_time = ?, end_time = ?,
                     all_day = ?, color = ?, location = ?, notes = ? WHERE id = ? AND user_id = ?'
                )->execute([...$values, $id, $uid]);
            } else {
                $pdo->prepare(
                    'INSERT INTO calendar_events
                     (title, event_date, start_time, end_time, all_day, color, location, notes, user_id)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
                )->execute([...$values, $uid]);
                $id = (int) $pdo->lastInsertId();
            }

            $st = $pdo->prepare('SELECT ' . EVENT_COLUMNS . ' FROM calendar_events WHERE id = ? AND user_id = ?');
            $st->execute([$id, $uid]);
            json_out(['event' => shape($st->fetch())], 201);

        case 'delete_event':
            if ($method !== 'POST') fail(405, 'Method not allowed.');
            $id = (int) ($input['id'] ?? 0);
            $pdo->prepare('DELETE FROM calendar_events WHERE id = ? AND user_id = ?')->execute([$id, $uid]);
            json_out(['ok' => true]);

        default:
            fail(400, 'Unknown action.');
    }
} catch (Throwable $e) {
    error_log('[LifeGlow calendar] ' . $e->getMessage());
    fail(500, 'We could not complete that. Please try again in a moment.');
}