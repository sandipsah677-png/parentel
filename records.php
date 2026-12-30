<?php
require_once 'db.php';

$dbError = isset($GLOBALS['db_error']) ? $GLOBALS['db_error'] : null;
$devices = [];
$records = [];
$selectedDevice = isset($_GET['device_id']) ? $_GET['device_id'] : '';

if (!$dbError) {
    try {
        $pdo->exec("SET NAMES utf8mb4");
        $pdo->exec("ALTER TABLE `sms_records` MODIFY `id` INT NOT NULL AUTO_INCREMENT");
    } catch (Exception $ex) {
        // Ignore if already configured
    }

    try {
        $devicesStmt = $pdo->query("SELECT device_id, device_name, COUNT(*) as total_sms, MAX(created_at) as last_backup FROM sms_records GROUP BY device_id, device_name ORDER BY last_backup DESC");
        $devices = $devicesStmt->fetchAll();

        if ($selectedDevice != '') {
            $stmt = $pdo->prepare("SELECT * FROM sms_records WHERE device_id = :device_id ORDER BY created_at DESC, id DESC LIMIT 1000");
            $stmt->execute([':device_id' => $selectedDevice]);
        } else {
            $stmt = $pdo->query("SELECT * FROM sms_records ORDER BY created_at DESC, id DESC LIMIT 1000");
        }
        $records = $stmt->fetchAll();
    } catch (Exception $e) {
        $dbError = $e->getMessage();
    }
}

function formatSmsDate($rawDate) {
    if (is_numeric($rawDate) && strlen($rawDate) >= 10) {
        $ts = (int)($rawDate / 1000);
        return date('Y-m-d H:i:s', $ts);
    }
    return $rawDate ? $rawDate : 'N/A';
}

if (isset($_GET['ajax']) && $_GET['ajax'] == '1') {
    if ($dbError) {
        echo '<tr><td colspan="7" style="text-align:center; padding:30px; color:#ef4444;">Database Error: ' . htmlspecialchars($dbError) . '</td></tr>';
        exit;
    }
    if (count($records) == 0) {
        echo '<tr><td colspan="7" style="text-align:center; padding:30px; color:#94a3b8;">No SMS records found.</td></tr>';
        exit;
    }
    $index = 0;
    foreach ($records as $row) {
        $isSent = (strtolower($row['type']) == 'sent' || $row['type'] == '2');
        $isNewest = ($index === 0);
        $index++;
        $formattedDate = formatSmsDate($row['date']);
        ?>
        <tr class="<?php echo $isNewest ? 'newest-row' : ''; ?>">
            <td>
                <?php echo htmlspecialchars($row['id']); ?>
                <?php if ($isNewest): ?>
                    <span class="badge-new">NEW</span>
                <?php endif; ?>
            </td>
            <td>
                <?php if ($isSent): ?>
                    <span class="type-sent">📤 SENT</span>
                <?php else: ?>
                    <span class="type-received">📥 RECEIVED</span>
                <?php endif; ?>
            </td>
            <td>
                <span class="device-tag">
                    <?php echo htmlspecialchars($row['device_name'] ? $row['device_name'] : $row['device_id']); ?>
                </span>
            </td>
            <td><strong><?php echo htmlspecialchars($row['address']); ?></strong></td>
            <td class="sms-body"><strong><?php echo htmlspecialchars($row['body']); ?></strong></td>
            <td class="date-col"><?php echo htmlspecialchars($formattedDate); ?></td>
            <td class="date-col"><?php echo htmlspecialchars($row['created_at']); ?></td>
        </tr>
        <?php
    }
    exit;
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Real-Time Customer SMS Dashboard</title>
    <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: #f1f5f9; margin: 0; padding: 20px; color: #1e293b; }
        .header { display: flex; justify-content: space-between; align-items: center; background: #ffffff; padding: 15px 25px; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); margin-bottom: 20px; }
        .header h2 { margin: 0; color: #0f172a; display: flex; align-items: center; gap: 12px; }
        
        .live-indicator { display: inline-flex; align-items: center; gap: 6px; background: #dcfce7; color: #15803d; padding: 4px 12px; border-radius: 20px; font-size: 13px; font-weight: 600; }
        .pulse-dot { width: 8px; height: 8px; background: #22c55e; border-radius: 50%; animation: pulse 1.5s infinite; }
        @keyframes pulse { 0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.7); } 70% { transform: scale(1); box-shadow: 0 0 0 8px rgba(34, 197, 94, 0); } 100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(34, 197, 94, 0); } }

        .filter-box { display: flex; align-items: center; gap: 10px; }
        select { padding: 8px 14px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 14px; outline: none; background: #fff; }
        .btn-filter { padding: 8px 16px; background: #2563eb; color: #fff; border: none; border-radius: 8px; cursor: pointer; text-decoration: none; font-size: 14px; }

        .device-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 15px; margin-bottom: 20px; }
        .card { background: #ffffff; padding: 15px 20px; border-radius: 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); border-left: 5px solid #3b82f6; text-decoration: none; color: inherit; }
        .card.active { border-left-color: #10b981; background: #f0fdf4; }
        .card h4 { margin: 0 0 6px 0; color: #1e293b; font-size: 16px; }
        .card p { margin: 2px 0; font-size: 12px; color: #64748b; }
        .card .badge { display: inline-block; background: #dbeafe; color: #1e40af; font-size: 12px; padding: 3px 8px; border-radius: 12px; font-weight: bold; margin-top: 6px; }

        .error-banner { background: #fee2e2; color: #991b1b; padding: 15px 20px; border-radius: 8px; margin-bottom: 20px; font-weight: 500; }

        table { width: 100%; border-collapse: collapse; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); }
        th, td { padding: 12px 18px; text-align: left; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
        th { background: #1e293b; color: #f8fafc; font-weight: 600; }
        tr:hover { background: #f8fafc; }

        .newest-row { background-color: #fef08a !important; }
        .badge-new { background: #ef4444; color: #ffffff; font-size: 10px; font-weight: bold; padding: 2px 6px; border-radius: 4px; margin-left: 5px; }

        .device-tag { background: #e0e7ff; color: #3730a3; padding: 4px 8px; border-radius: 6px; font-size: 12px; font-weight: 600; }
        .type-received { background: #dcfce7; color: #15803d; padding: 4px 10px; border-radius: 12px; font-size: 11px; font-weight: bold; }
        .type-sent { background: #dbeafe; color: #1d4ed8; padding: 4px 10px; border-radius: 12px; font-size: 11px; font-weight: bold; }
        .date-col { font-size: 12px; color: #64748b; }
        .sms-body { font-size: 15px; color: #0f172a; }
    </style>
</head>
<body>

    <div class="header">
        <h2>
            📱 Customer SMS Dashboard
            <span class="live-indicator"><span class="pulse-dot"></span> LIVE AUTO-SYNC ON</span>
        </h2>
        <div class="filter-box">
            <form method="GET" action="records.php" style="margin:0; display:flex; gap:10px;">
                <select name="device_id" id="deviceSelect" onchange="this.form.submit()">
                    <option value="">-- All Customers / Devices --</option>
                    <?php foreach ($devices as $dev): ?>
                        <option value="<?php echo htmlspecialchars($dev['device_id']); ?>" <?php if ($selectedDevice == $dev['device_id']) echo 'selected'; ?>>
                            <?php echo htmlspecialchars($dev['device_name'] ? $dev['device_name'] : $dev['device_id']); ?> (<?php echo $dev['total_sms']; ?> SMS)
                        </option>
                    <?php endforeach; ?>
                </select>
                <?php if ($selectedDevice != ''): ?>
                    <a href="records.php" class="btn-filter" style="background:#64748b;">Clear Filter</a>
                <?php endif; ?>
            </form>
        </div>
    </div>

    <?php if ($dbError): ?>
        <div class="error-banner">
            <strong>Database Connection Error:</strong> <?php echo htmlspecialchars($dbError); ?>
            <br><small>Please check your database credentials in <code>db.php</code>.</small>
        </div>
    <?php endif; ?>

    <!-- Customer Cards List -->
    <div class="device-cards">
        <a href="records.php" class="card <?php if ($selectedDevice == '') echo 'active'; ?>">
            <h4>All Customers</h4>
            <p>Total Backup Records</p>
            <span class="badge"><?php echo count($records); ?> SMS</span>
        </a>
        <?php foreach ($devices as $dev): ?>
            <a href="records.php?device_id=<?php echo urlencode($dev['device_id']); ?>" class="card <?php if ($selectedDevice == $dev['device_id']) echo 'active'; ?>">
                <h4><?php echo htmlspecialchars($dev['device_name'] ? $dev['device_name'] : 'Unknown Device'); ?></h4>
                <p>ID: <?php echo htmlspecialchars(substr($dev['device_id'], 0, 10)); ?>...</p>
                <span class="badge"><?php echo $dev['total_sms']; ?> SMS</span>
            </a>
        <?php endforeach; ?>
    </div>

    <!-- Table -->
    <table>
        <thead>
            <tr>
                <th>ID</th>
                <th>Type</th>
                <th>Customer / Device</th>
                <th>Address (Sender/Receiver)</th>
                <th>SMS Content (Body)</th>
                <th>Date / Time</th>
                <th>Backup Time</th>
            </tr>
        </thead>
        <tbody id="smsTableBody">
            <?php if ($dbError): ?>
                <tr><td colspan="7" style="text-align:center; padding:30px; color:#ef4444;">Unable to load records due to database error.</td></tr>
            <?php elseif (count($records) == 0): ?>
                <tr><td colspan="7" style="text-align:center; padding:30px; color:#94a3b8;">No SMS records found.</td></tr>
            <?php else: ?>
                <?php 
                $index = 0;
                foreach ($records as $row): 
                    $isSent = (strtolower($row['type']) == 'sent' || $row['type'] == '2');
                    $isNewest = ($index === 0);
                    $index++;
                    $formattedDate = formatSmsDate($row['date']);
                ?>
                <tr class="<?php echo $isNewest ? 'newest-row' : ''; ?>">
                    <td>
                        <?php echo htmlspecialchars($row['id']); ?>
                        <?php if ($isNewest): ?>
                            <span class="badge-new">NEW</span>
                        <?php endif; ?>
                    </td>
                    <td>
                        <?php if ($isSent): ?>
                            <span class="type-sent">📤 SENT</span>
                        <?php else: ?>
                            <span class="type-received">📥 RECEIVED</span>
                        <?php endif; ?>
                    </td>
                    <td>
                        <span class="device-tag">
                            <?php echo htmlspecialchars($row['device_name'] ? $row['device_name'] : $row['device_id']); ?>
                        </span>
                    </td>
                    <td><strong><?php echo htmlspecialchars($row['address']); ?></strong></td>
                    <td class="sms-body"><strong><?php echo htmlspecialchars($row['body']); ?></strong></td>
                    <td class="date-col"><?php echo htmlspecialchars($formattedDate); ?></td>
                    <td class="date-col"><?php echo htmlspecialchars($row['created_at']); ?></td>
                </tr>
                <?php endforeach; ?>
            <?php endif; ?>
        </tbody>
    </table>

    <!-- Real-Time Auto-Refresh Script (Every 2 Seconds) -->
    <script>
        const selectedDevice = "<?php echo urlencode($selectedDevice); ?>";
        
        function refreshSmsTable() {
            let fetchUrl = 'records.php?ajax=1';
            if (selectedDevice) {
                fetchUrl += '&device_id=' + selectedDevice;
            }
            
            fetch(fetchUrl)
                .then(response => response.text())
                .then(html => {
                    if (html) {
                        document.getElementById('smsTableBody').innerHTML = html;
                    }
                })
                .catch(err => console.log('Live sync error:', err));
        }

        // Auto Refresh every 2 seconds
        setInterval(refreshSmsTable, 2000);
    </script>

</body>
</html>