ALTER TABLE employee_request MODIFY COLUMN status VARCHAR(30) NOT NULL DEFAULT 'pending';

SET @appeal_reason_exists = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='employee_request' AND column_name='appeal_reason');
SET @appeal_reason_sql = IF(@appeal_reason_exists=0, 'ALTER TABLE employee_request ADD COLUMN appeal_reason VARCHAR(255) NULL', 'SELECT 1');
PREPARE appeal_reason_stmt FROM @appeal_reason_sql;
EXECUTE appeal_reason_stmt;
DEALLOCATE PREPARE appeal_reason_stmt;

SET @appeal_at_exists = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='employee_request' AND column_name='appeal_at');
SET @appeal_at_sql = IF(@appeal_at_exists=0, 'ALTER TABLE employee_request ADD COLUMN appeal_at DATETIME NULL', 'SELECT 1');
PREPARE appeal_at_stmt FROM @appeal_at_sql;
EXECUTE appeal_at_stmt;
DEALLOCATE PREPARE appeal_at_stmt;

SET @attendance_session_exists = (
  SELECT COUNT(*)
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'attendance'
    AND column_name = 'session'
);
SET @attendance_session_sql = IF(
  @attendance_session_exists = 0,
  "ALTER TABLE attendance ADD COLUMN session ENUM('AM','PM') NOT NULL DEFAULT 'AM'",
  'SELECT 1'
);
PREPARE attendance_session_stmt FROM @attendance_session_sql;
EXECUTE attendance_session_stmt;
DEALLOCATE PREPARE attendance_session_stmt;

CREATE TABLE IF NOT EXISTS attendance_correction_audit (
  correction_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  attendance_id INT UNSIGNED NOT NULL,
  corrected_by INT UNSIGNED NOT NULL,
  original_time_in TIME NULL,
  original_time_out TIME NULL,
  corrected_time_in TIME NULL,
  corrected_time_out TIME NULL,
  reason VARCHAR(255) NOT NULL,
  corrected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_attendance_correction_attendance (attendance_id),
  INDEX idx_attendance_correction_employee (corrected_by),
  CONSTRAINT fk_attendance_correction_attendance FOREIGN KEY (attendance_id)
    REFERENCES attendance(attendance_id),
  CONSTRAINT fk_attendance_correction_user FOREIGN KEY (corrected_by)
    REFERENCES users(user_id)
);

CREATE TABLE IF NOT EXISTS day_categories (
  category_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_day_category_name (category_name)
);

CREATE TABLE IF NOT EXISTS calendar_day_classifications (
  classification_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  classification_date DATE NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_classification_date (classification_date),
  INDEX idx_classification_category (category_id),
  CONSTRAINT fk_classification_category FOREIGN KEY (category_id)
    REFERENCES day_categories(category_id)
);

INSERT IGNORE INTO day_categories (category_name, description) VALUES
  ('Regular Day', 'Normal scheduled working day'),
  ('Special Non-Working Day', 'Special non-working day'),
  ('Special Working Day', 'Special working day'),
  ('Regular Holiday', 'Regular national or local holiday');
