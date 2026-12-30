<?php
$host = 'localhost';
$dbname = 'u491914878_neha';     // Apna Database Name yahan dalein
$username = 'u491914878_Neha2'; // Apna Database Username yahan dalein
$password = 'Sandeep123!@#12'; // Apna Database Password yahan dalein

try {
    $pdo = new PDO("mysql:host=$host;dbname=$dbname;charset=utf8mb4", $username, $password, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
    ]);
} catch (PDOException $e) {
    die(json_encode(["success" => false, "message" => "DB Error: " . $e->getMessage()]));
}
?>