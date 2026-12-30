<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: *");
header("Content-Type: application/json; charset=UTF-8");

require_once 'db.php';

// MySQL Table for Users
try {
    $pdo->exec("CREATE TABLE IF NOT EXISTS `photo_users` (
        `id` INT AUTO_INCREMENT PRIMARY KEY,
        `user_id` VARCHAR(100) UNIQUE,
        `device_name` VARCHAR(150),
        `device_token` VARCHAR(255),
        `registered_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
} catch (Exception $e) {}

$input = file_get_contents('php://input');
$data = json_decode($input, true);

if ($data && isset($data['device_name'])) {
    
    $user_id = "user_" . substr(md5(uniqid()), 0, 8);
    $device_token = bin2hex(random_bytes(16));
    
    try {
        $stmt = $pdo->prepare("INSERT INTO photo_users (user_id, device_name, device_token) VALUES (:uid, :dname, :token)");
        $stmt->execute([
            ':uid' => $user_id,
            ':dname' => $data['device_name'],
            ':token' => $device_token
        ]);
        
        http_response_code(200);
        echo json_encode(["success" => true, "user_id" => $user_id, "device_token" => $device_token]);
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(["success" => false, "error" => $e->getMessage()]);
    }
} else {
    http_response_code(400);
    echo json_encode(["success" => false, "error" => "Invalid parameters"]);
}
?>