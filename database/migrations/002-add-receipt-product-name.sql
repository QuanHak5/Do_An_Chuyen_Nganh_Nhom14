-- Keep historical line items untouched. New sales record the product name with the existing unit price.
SET @receipt_name_ddl = IF(
    EXISTS (SELECT 1 FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = 'order_details' AND column_name = 'product_name'),
    'SELECT 1',
    'ALTER TABLE order_details ADD COLUMN product_name VARCHAR(255) NULL'
);
PREPARE receipt_name_statement FROM @receipt_name_ddl;
EXECUTE receipt_name_statement;
DEALLOCATE PREPARE receipt_name_statement;
