SET @product_code_name_index_exists = (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'product'
    AND index_name = 'uq_product_code_name'
);

SET @product_code_name_index_sql = IF(
  @product_code_name_index_exists = 0,
  'ALTER TABLE product ADD UNIQUE KEY uq_product_code_name (sku, productName)',
  'SELECT 1'
);

PREPARE product_code_name_index_stmt FROM @product_code_name_index_sql;
EXECUTE product_code_name_index_stmt;
DEALLOCATE PREPARE product_code_name_index_stmt;
