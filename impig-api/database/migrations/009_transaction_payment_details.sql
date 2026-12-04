SET @payment_reference_exists = (
  SELECT COUNT(*)
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'business_transaction'
    AND column_name = 'payment_reference'
);
SET @payment_reference_sql = IF(
  @payment_reference_exists = 0,
  'ALTER TABLE business_transaction ADD COLUMN payment_reference VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE payment_reference_stmt FROM @payment_reference_sql;
EXECUTE payment_reference_stmt;
DEALLOCATE PREPARE payment_reference_stmt;

SET @payment_method_name_exists = (
  SELECT COUNT(*)
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'business_transaction'
    AND column_name = 'payment_method_name'
);
SET @payment_method_name_sql = IF(
  @payment_method_name_exists = 0,
  'ALTER TABLE business_transaction ADD COLUMN payment_method_name VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE payment_method_name_stmt FROM @payment_method_name_sql;
EXECUTE payment_method_name_stmt;
DEALLOCATE PREPARE payment_method_name_stmt;
