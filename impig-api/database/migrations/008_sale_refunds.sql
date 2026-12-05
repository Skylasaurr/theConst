CREATE TABLE IF NOT EXISTS sale_refund (
  refund_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT UNSIGNED NOT NULL,
  processed_by INT UNSIGNED NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  payment_method VARCHAR(100) NOT NULL,
  payment_reference VARCHAR(100) NULL,
  refund_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sale_refund_transaction (transaction_id),
  INDEX idx_sale_refund_date (refund_date),
  CONSTRAINT fk_sale_refund_transaction FOREIGN KEY (transaction_id)
    REFERENCES business_transaction(transaction_id),
  CONSTRAINT fk_sale_refund_user FOREIGN KEY (processed_by)
    REFERENCES users(user_id),
  CONSTRAINT chk_sale_refund_amount CHECK (amount > 0)
);
