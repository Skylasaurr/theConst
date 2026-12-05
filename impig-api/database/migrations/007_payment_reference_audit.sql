CREATE TABLE IF NOT EXISTS sale_payment_audit (
  audit_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT UNSIGNED NOT NULL,
  changed_by INT UNSIGNED NOT NULL,
  old_method VARCHAR(100) NOT NULL,
  old_reference VARCHAR(100) NULL,
  old_other_method VARCHAR(100) NULL,
  new_method VARCHAR(100) NOT NULL,
  new_reference VARCHAR(100) NULL,
  new_other_method VARCHAR(100) NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sale_payment_audit_transaction (transaction_id, changed_at),
  CONSTRAINT fk_sale_payment_audit_transaction FOREIGN KEY (transaction_id)
    REFERENCES business_transaction(transaction_id),
  CONSTRAINT fk_sale_payment_audit_user FOREIGN KEY (changed_by)
    REFERENCES users(user_id)
);
