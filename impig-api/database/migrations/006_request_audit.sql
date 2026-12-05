SET @decision_reason_exists = (
  SELECT COUNT(*)
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'employee_request'
    AND column_name = 'decision_reason'
);
SET @decision_reason_sql = IF(
  @decision_reason_exists = 0,
  'ALTER TABLE employee_request ADD COLUMN decision_reason VARCHAR(255) NULL',
  'SELECT 1'
);
PREPARE decision_reason_stmt FROM @decision_reason_sql;
EXECUTE decision_reason_stmt;
DEALLOCATE PREPARE decision_reason_stmt;

CREATE TABLE IF NOT EXISTS employee_request_history (
  history_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  request_id INT UNSIGNED NOT NULL,
  actor_user_id INT UNSIGNED NOT NULL,
  action VARCHAR(30) NOT NULL,
  old_status VARCHAR(30) NULL,
  new_status VARCHAR(30) NULL,
  old_details VARCHAR(255) NULL,
  new_details VARCHAR(255) NULL,
  reason VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_request_history_request (request_id, created_at),
  CONSTRAINT fk_request_history_request FOREIGN KEY (request_id)
    REFERENCES employee_request(request_id),
  CONSTRAINT fk_request_history_actor FOREIGN KEY (actor_user_id)
    REFERENCES users(user_id)
);
