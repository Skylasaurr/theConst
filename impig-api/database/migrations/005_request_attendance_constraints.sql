SET @request_status_check_exists = (
  SELECT COUNT(*)
  FROM information_schema.table_constraints
  WHERE table_schema = DATABASE()
    AND table_name = 'employee_request'
    AND constraint_name = 'chk_req_status'
);
SET @request_status_check_sql = IF(
  @request_status_check_exists > 0,
  'ALTER TABLE employee_request DROP CHECK chk_req_status',
  'SELECT 1'
);
PREPARE request_status_check_stmt FROM @request_status_check_sql;
EXECUTE request_status_check_stmt;
DEALLOCATE PREPARE request_status_check_stmt;

SET @request_status_check_exists = (
  SELECT COUNT(*)
  FROM information_schema.table_constraints
  WHERE table_schema = DATABASE()
    AND table_name = 'employee_request'
    AND constraint_name = 'chk_req_status'
);
SET @request_status_check_sql = IF(
  @request_status_check_exists = 0,
  "ALTER TABLE employee_request ADD CONSTRAINT chk_req_status CHECK (status IN ('pending', 'approved', 'rejected', 'appeal_pending'))",
  'SELECT 1'
);
PREPARE request_status_check_stmt FROM @request_status_check_sql;
EXECUTE request_status_check_stmt;
DEALLOCATE PREPARE request_status_check_stmt;

SET @attendance_session_index_exists = (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'attendance'
    AND index_name = 'uq_attendance_employee_date_session'
);
SET @attendance_session_index_sql = IF(
  @attendance_session_index_exists = 0,
  'ALTER TABLE attendance ADD UNIQUE KEY uq_attendance_employee_date_session (employee_id, attendance_date, session)',
  'SELECT 1'
);
PREPARE attendance_session_index_stmt FROM @attendance_session_index_sql;
EXECUTE attendance_session_index_stmt;
DEALLOCATE PREPARE attendance_session_index_stmt;

SET @attendance_day_index_exists = (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'attendance'
    AND index_name = 'uq_attendance_day'
);
SET @attendance_day_index_sql = IF(
  @attendance_day_index_exists > 0,
  'ALTER TABLE attendance DROP INDEX uq_attendance_day',
  'SELECT 1'
);
PREPARE attendance_day_index_stmt FROM @attendance_day_index_sql;
EXECUTE attendance_day_index_stmt;
DEALLOCATE PREPARE attendance_day_index_stmt;
