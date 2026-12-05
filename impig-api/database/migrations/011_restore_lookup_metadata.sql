SET @attendance_description_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'attendance_category'
    AND column_name = 'category_description'
);
SET @attendance_description_sql = IF(
  @attendance_description_exists = 0,
  'ALTER TABLE attendance_category ADD COLUMN category_description VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE attendance_description_stmt FROM @attendance_description_sql;
EXECUTE attendance_description_stmt;
DEALLOCATE PREPARE attendance_description_stmt;

SET @category_description_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'category'
    AND column_name = 'categoryDescription'
);
SET @category_description_sql = IF(
  @category_description_exists = 0,
  'ALTER TABLE category ADD COLUMN categoryDescription VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE category_description_stmt FROM @category_description_sql;
EXECUTE category_description_stmt;
DEALLOCATE PREPARE category_description_stmt;

SET @position_description_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'position'
    AND column_name = 'position_description'
);
SET @position_description_sql = IF(
  @position_description_exists = 0,
  'ALTER TABLE `position` ADD COLUMN position_description VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE position_description_stmt FROM @position_description_sql;
EXECUTE position_description_stmt;
DEALLOCATE PREPARE position_description_stmt;

SET @unit_symbol_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'unit'
    AND column_name = 'unitSymbol'
);
SET @unit_symbol_sql = IF(
  @unit_symbol_exists = 0,
  'ALTER TABLE unit ADD COLUMN unitSymbol VARCHAR(45) NULL',
  'SELECT 1'
);
PREPARE unit_symbol_stmt FROM @unit_symbol_sql;
EXECUTE unit_symbol_stmt;
DEALLOCATE PREPARE unit_symbol_stmt;

SET @unit_description_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'unit'
    AND column_name = 'unitDescription'
);
SET @unit_description_sql = IF(
  @unit_description_exists = 0,
  'ALTER TABLE unit ADD COLUMN unitDescription VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE unit_description_stmt FROM @unit_description_sql;
EXECUTE unit_description_stmt;
DEALLOCATE PREPARE unit_description_stmt;

SET @role_description_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'user_role'
    AND column_name = 'role_description'
);
SET @role_description_sql = IF(
  @role_description_exists = 0,
  'ALTER TABLE user_role ADD COLUMN role_description VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE role_description_stmt FROM @role_description_sql;
EXECUTE role_description_stmt;
DEALLOCATE PREPARE role_description_stmt;
