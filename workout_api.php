<?php
session_start();
require 'db.php';
header('Content-Type: application/json');

$uid = $_SESSION['user_id'] ?? 1;
$method = $_SERVER['REQUEST_METHOD'];

$types = ['Abs', 'Arms', 'Back', 'Legs', 'Full body', 'Cardio', 'Stretching', 'Weight loss'];

try {
    if ($method === 'GET') {
        $stmt = $pdo->prepare(
            'SELECT id, workout_type, duration_min, note, created_at FROM workout_logs
             WHERE user_id = ? AND log_date = CURDATE()
             ORDER BY id DESC'
        );
        $stmt->execute([$uid]);
        $logs = $stmt->fetchAll();
        $total = array_sum(array_column($logs, 'duration_min'));

        $stmt = $pdo->prepare('SELECT goal_min FROM workout_goals WHERE user_id = ?');
        $stmt->execute([$uid]);
        $goal = (int) ($stmt->fetchColumn() ?: 45);

        $stmt = $pdo->prepare(
            'SELECT log_date, SUM(duration_min) AS total FROM workout_logs
             WHERE user_id = ? AND log_date >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
             GROUP BY log_date'
        );
        $stmt->execute([$uid]);
        $week = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);

        echo json_encode(['total' => $total, 'goal' => $goal, 'logs' => $logs, 'week' => $week]);

    } elseif ($method === 'POST') {
        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        if (isset($data['goal_min'])) {
            $goal = (int) $data['goal_min'];
            if ($goal < 5 || $goal > 600) {
                http_response_code(422);
                echo json_encode(['error' => 'Goal must be between 5 and 600 minutes']);
                exit;
            }
            $stmt = $pdo->prepare(
                'INSERT INTO workout_goals (user_id, goal_min) VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE goal_min = VALUES(goal_min)'
            );
            $stmt->execute([$uid, $goal]);
            echo json_encode(['ok' => true]);
            exit;
        }

        $type = $data['workout_type'] ?? '';
        $minutes = (int) ($data['duration_min'] ?? 0);
        $note = mb_substr(trim($data['note'] ?? ''), 0, 255);

        if (!in_array($type, $types, true) || $minutes < 1 || $minutes > 600) {
            http_response_code(422);
            echo json_encode(['error' => 'Invalid workout']);
            exit;
        }
        $stmt = $pdo->prepare(
            'INSERT INTO workout_logs (user_id, workout_type, duration_min, note, log_date)
             VALUES (?, ?, ?, ?, CURDATE())'
        );
        $stmt->execute([$uid, $type, $minutes, $note !== '' ? $note : null]);
        echo json_encode(['ok' => true]);

    } elseif ($method === 'DELETE') {
        $id = (int) ($_GET['id'] ?? 0);
        $stmt = $pdo->prepare('DELETE FROM workout_logs WHERE id = ? AND user_id = ?');
        $stmt->execute([$id, $uid]);
        echo json_encode(['ok' => true]);
    }
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database error']);
}