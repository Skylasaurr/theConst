CREATE TABLE IF NOT EXISTS unit (
  unit_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  unitName VARCHAR(45) NOT NULL,
  UNIQUE KEY uq_unit_name (unitName)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS category (
  category_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  categoryName VARCHAR(100) NOT NULL,
  categoryIcon VARCHAR(45) NULL,
  UNIQUE KEY uq_category_name (categoryName)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `position` (
  position_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  position_name VARCHAR(45) NOT NULL,
  UNIQUE KEY uq_position_name (position_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_role (
  role_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  role_name VARCHAR(45) NOT NULL,
  UNIQUE KEY uq_role_name (role_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS employee_info (
  employee_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  first_name VARCHAR(45) NOT NULL,
  middle_name VARCHAR(45) NULL,
  last_name VARCHAR(45) NOT NULL,
  position_id INT UNSIGNED NOT NULL,
  address VARCHAR(100) NULL,
  birthdate DATE NULL,
  contact_number VARCHAR(20) NULL,
  email_address VARCHAR(100) NULL,
  date_hired DATE NULL,
  employment_status VARCHAR(20) NOT NULL DEFAULT 'Active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_employee_position FOREIGN KEY (position_id) REFERENCES `position`(position_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  user_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,
  user_name VARCHAR(45) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role_id INT UNSIGNED NOT NULL,
  account_status VARCHAR(20) NOT NULL DEFAULT 'Active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_employee (employee_id),
  UNIQUE KEY uq_users_name (user_name),
  CONSTRAINT fk_users_employee FOREIGN KEY (employee_id) REFERENCES employee_info(employee_id),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES user_role(role_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product (
  product_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sku VARCHAR(30) NOT NULL,
  productName VARCHAR(100) NOT NULL,
  productDescription VARCHAR(100) NULL,
  category_id INT UNSIGNED NOT NULL,
  unit_id INT UNSIGNED NOT NULL,
  quantityStock INT UNSIGNED NOT NULL DEFAULT 0,
  minStock INT UNSIGNED NOT NULL DEFAULT 0,
  purchasePrice DECIMAL(10,2) NOT NULL DEFAULT 0,
  sellingPrice DECIMAL(10,2) NOT NULL,
  isActive TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_product_code_name (sku, productName),
  CONSTRAINT fk_product_category FOREIGN KEY (category_id) REFERENCES category(category_id),
  CONSTRAINT fk_product_unit FOREIGN KEY (unit_id) REFERENCES unit(unit_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_category (
  category_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(45) NOT NULL,
  UNIQUE KEY uq_attendance_category_name (category_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance (
  attendance_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  attendance_date DATE NOT NULL,
  session ENUM('AM','PM') NOT NULL DEFAULT 'AM',
  time_in TIME NULL,
  time_out TIME NULL,
  UNIQUE KEY uq_attendance_employee_date_session (employee_id, attendance_date, session),
  CONSTRAINT fk_attendance_employee FOREIGN KEY (employee_id) REFERENCES employee_info(employee_id),
  CONSTRAINT fk_attendance_category FOREIGN KEY (category_id) REFERENCES attendance_category(category_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS employee_request (
  request_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  requested_by INT UNSIGNED NOT NULL,
  decided_by INT UNSIGNED NULL,
  request_type VARCHAR(30) NOT NULL,
  details VARCHAR(255) NOT NULL,
  reason VARCHAR(255) NULL,
  payload JSON NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'pending',
  appeal_reason VARCHAR(255) NULL,
  appeal_at DATETIME NULL,
  decision_reason VARCHAR(255) NULL,
  sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at DATETIME NULL,
  CONSTRAINT chk_req_status CHECK (status IN ('pending', 'approved', 'rejected', 'appeal_pending')),
  CONSTRAINT fk_request_requested_by FOREIGN KEY (requested_by) REFERENCES users(user_id),
  CONSTRAINT fk_request_decided_by FOREIGN KEY (decided_by) REFERENCES users(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS employee_request_history (
  history_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  request_id INT UNSIGNED NOT NULL,
  actor_user_id INT UNSIGNED NOT NULL,
  action VARCHAR(30) NOT NULL,
  old_status VARCHAR(30) NULL,
  new_status VARCHAR(30) NULL,
  old_details VARCHAR(255) NULL,
  new_details VARCHAR(255) NULL,
  reason VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_request_history_request (request_id, created_at),
  CONSTRAINT fk_request_history_request FOREIGN KEY (request_id) REFERENCES employee_request(request_id),
  CONSTRAINT fk_request_history_actor FOREIGN KEY (actor_user_id) REFERENCES users(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cash_flow_category (
  category_cat_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(45) NOT NULL,
  category_type ENUM('Cash in','Cash out') NOT NULL,
  UNIQUE KEY uq_cash_category_type (category_name, category_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS business_transaction (
  transaction_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transaction_number INT UNSIGNED NULL,
  transaction_type VARCHAR(30) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  transaction_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  total_amount DECIMAL(10,2) NOT NULL,
  payment_status VARCHAR(30) NOT NULL DEFAULT 'Paid',
  amount_received DECIMAL(10,2) NULL,
  change_amount DECIMAL(10,2) NULL,
  remarks VARCHAR(255) NULL,
  payment_reference VARCHAR(100) NULL,
  payment_method_name VARCHAR(100) NULL,
  voided_at DATETIME NULL,
  voided_by INT UNSIGNED NULL,
  void_reason VARCHAR(255) NULL,
  void_request_id INT UNSIGNED NULL,
  UNIQUE KEY uq_transaction_number (transaction_number),
  CONSTRAINT fk_transaction_user FOREIGN KEY (user_id) REFERENCES users(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_details (
  order_detail_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  CONSTRAINT fk_order_transaction FOREIGN KEY (transaction_id) REFERENCES business_transaction(transaction_id),
  CONSTRAINT fk_order_product FOREIGN KEY (product_id) REFERENCES product(product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cash_flow (
  cash_flow_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT UNSIGNED NULL,
  user_id INT UNSIGNED NOT NULL,
  category_cat_id INT UNSIGNED NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  payment_method VARCHAR(100) NULL,
  transaction_date DATE NOT NULL,
  description VARCHAR(255) NULL,
  CONSTRAINT fk_cash_flow_transaction FOREIGN KEY (transaction_id) REFERENCES business_transaction(transaction_id),
  CONSTRAINT fk_cash_flow_user FOREIGN KEY (user_id) REFERENCES users(user_id),
  CONSTRAINT fk_cash_flow_category FOREIGN KEY (category_cat_id) REFERENCES cash_flow_category(category_cat_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  CONSTRAINT fk_attendance_correction_attendance FOREIGN KEY (attendance_id) REFERENCES attendance(attendance_id),
  CONSTRAINT fk_attendance_correction_user FOREIGN KEY (corrected_by) REFERENCES users(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS day_categories (
  category_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_day_category_name (category_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS calendar_day_classifications (
  classification_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  classification_date DATE NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_classification_date (classification_date),
  CONSTRAINT fk_classification_category FOREIGN KEY (category_id) REFERENCES day_categories(category_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  CONSTRAINT fk_sale_payment_audit_transaction FOREIGN KEY (transaction_id) REFERENCES business_transaction(transaction_id),
  CONSTRAINT fk_sale_payment_audit_user FOREIGN KEY (changed_by) REFERENCES users(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sale_refund (
  refund_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT UNSIGNED NOT NULL,
  processed_by INT UNSIGNED NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  payment_method VARCHAR(100) NOT NULL,
  payment_reference VARCHAR(100) NULL,
  refund_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sale_refund_transaction (transaction_id),
  CONSTRAINT fk_sale_refund_transaction FOREIGN KEY (transaction_id) REFERENCES business_transaction(transaction_id),
  CONSTRAINT fk_sale_refund_user FOREIGN KEY (processed_by) REFERENCES users(user_id),
  CONSTRAINT chk_sale_refund_amount CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO unit (unitName) VALUES
  ('Piece'), ('Pack'), ('Box'), ('Meter'), ('Kilogram'), ('Liter'), ('Set');

INSERT IGNORE INTO `position` (position_name) VALUES
  ('Administrator'), ('Cashier'), ('Inventory staff'), ('Staff');

INSERT IGNORE INTO user_role (role_name) VALUES
  ('Administrator'), ('Cashier'), ('Inventory Staff');

INSERT IGNORE INTO attendance_category (category_name) VALUES
  ('Present'), ('Absent'), ('Late'), ('On Leave');

INSERT IGNORE INTO cash_flow_category (category_name, category_type) VALUES
  ('Sales', 'Cash in'),
  ('Other income', 'Cash in'),
  ('Other expense', 'Cash out'),
  ('Purchases', 'Cash out');

INSERT IGNORE INTO day_categories (category_name, description) VALUES
  ('Regular Day', 'Normal scheduled working day'),
  ('Special Non-Working Day', 'Special non-working day'),
  ('Special Working Day', 'Special working day'),
  ('Regular Holiday', 'Regular national or local holiday');
