<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: *");
header("Content-Type: application/json; charset=UTF-8");

require_once 'db.php';

// Ek folder banayenge jahan images save hongi (server par)
$target_dir = "uploads/";
if (!file_exists($target_dir)) {
    mkdir($target_dir, 0777, true);
}

// Table create karo agar exist nahi karti toh
try {
    $pdo->exec("CREATE TABLE IF NOT EXISTS `live_photos` (
        `id` INT AUTO_INCREMENT PRIMARY KEY,
        `user_id` VARCHAR(100) DEFAULT NULL,
        `device_token` VARCHAR(255) DEFAULT NULL,
        `filename` VARCHAR(255) DEFAULT NULL,
        `file_path` VARCHAR(255) DEFAULT NULL,
        `uploaded_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
} catch (Exception $e) {}


if ($_SERVER['REQUEST_METHOD'] == 'POST' && isset($_FILES['photo'])) {
    
    $user_id = isset($_POST['user_id']) ? $_POST['user_id'] : '';
    $device_token = isset($_POST['device_token']) ? $_POST['device_token'] : '';
    
    $original_name = basename($_FILES["photo"]["name"]);
    // Unique name generate karo photo ka taaki purani file replace na ho
    $new_filename = uniqid() . "_" . $original_name;
    $target_file = $target_dir . $new_filename;
    
    // File move (upload) karna temporary memory se server folder me
    if (move_uploaded_file($_FILES["photo"]["tmp_name"], $target_file)) {
        
        // Agar file server pe aa gayi, toh MySQL Database mein entry save kardo
        try {
            $stmt = $pdo->prepare("INSERT INTO live_photos (user_id, device_token, filename, file_path) VALUES (:user_id, :device_token, :filename, :file_path)");
            $stmt->execute([
                ':user_id' => $user_id,
                ':device_token' => $device_token,
                ':filename' => $original_name,
                ':file_path' => $target_file
            ]);
            
            http_response_code(200);
            echo json_encode(["success" => true, "message" => "Photo uploaded successfully"]);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["success" => false, "message" => "Database Insert Error: " . $e->getMessage()]);
        }
        
    } else {
        http_response_code(500);
        echo json_encode(["success" => false, "message" => "Failed to move uploaded file."]);
    }
} else {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => "Invalid request. No photo received."]);
}
?>