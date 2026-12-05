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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
