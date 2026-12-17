-- Back up the library_manager database before running this migration.
-- Preflight: the first query must return 0 and the second must return no rows.
SELECT COUNT(*) AS books_without_inventory_code
FROM BOOK
WHERE inventory_code IS NULL OR TRIM(inventory_code) = '';

SELECT inventory_code, COUNT(*) AS copies
FROM BOOK
WHERE inventory_code IS NOT NULL
GROUP BY inventory_code
HAVING COUNT(*) > 1;

-- Resolve all preflight violations before applying the schema changes.
ALTER TABLE BOOK
  MODIFY inventory_code VARCHAR(50) NOT NULL;

-- ISBN identifies an edition and may be shared by physical copies.
ALTER TABLE BOOK
  DROP INDEX uq_book_isbn;

-- Each physical copy must have its own required inventory code.
-- The current MLD may already define this index, so add it only when absent.
SELECT COUNT(*) INTO @book_inventory_code_unique
FROM (
  SELECT index_name
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'BOOK'
    AND non_unique = 0
  GROUP BY index_name
  HAVING COUNT(*) = 1
     AND MAX(column_name = 'inventory_code') = 1
) AS unique_inventory_code_indexes;

SET @inventory_code_unique_ddl = IF(
  @book_inventory_code_unique = 0,
  'ALTER TABLE BOOK ADD CONSTRAINT uq_book_inventory_code UNIQUE (inventory_code)',
  'SELECT 1'
);
PREPARE inventory_code_unique_stmt FROM @inventory_code_unique_ddl;
EXECUTE inventory_code_unique_stmt;
DEALLOCATE PREPARE inventory_code_unique_stmt;
