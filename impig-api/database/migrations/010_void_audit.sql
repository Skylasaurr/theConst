SET @void_by_exists = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='business_transaction' AND column_name='voided_by');
SET @void_by_sql = IF(@void_by_exists=0, 'ALTER TABLE business_transaction ADD COLUMN voided_by INT NULL', 'SELECT 1');
PREPARE void_by_stmt FROM @void_by_sql;
EXECUTE void_by_stmt;
DEALLOCATE PREPARE void_by_stmt;

SET @void_reason_exists = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='business_transaction' AND column_name='void_reason');
SET @void_reason_sql = IF(@void_reason_exists=0, 'ALTER TABLE business_transaction ADD COLUMN void_reason VARCHAR(255) NULL', 'SELECT 1');
PREPARE void_reason_stmt FROM @void_reason_sql;
EXECUTE void_reason_stmt;
DEALLOCATE PREPARE void_reason_stmt;

SET @void_request_exists = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='business_transaction' AND column_name='void_request_id');
SET @void_request_sql = IF(@void_request_exists=0, 'ALTER TABLE business_transaction ADD COLUMN void_request_id INT NULL', 'SELECT 1');
PREPARE void_request_stmt FROM @void_request_sql;
EXECUTE void_request_stmt;
DEALLOCATE PREPARE void_request_stmt;
