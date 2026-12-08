-- Run against a verified backup or an isolated test schema before deploying the loyalty code.
-- This migration only adds the ledger. Existing balances, orders, and voucher records are preserved.
CREATE TABLE IF NOT EXISTS loyalty_transactions (
    id BIGINT NOT NULL AUTO_INCREMENT,
    account_id INT NOT NULL,
    order_id INT NULL,
    transaction_type VARCHAR(16) NOT NULL,
    points_delta INT NOT NULL,
    paid_amount DECIMAL(15,2) NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_loyalty_order_type UNIQUE (order_id, transaction_type),
    INDEX idx_loyalty_account_id (account_id, id),
    CONSTRAINT fk_loyalty_account FOREIGN KEY (account_id) REFERENCES accounts (id),
    CONSTRAINT fk_loyalty_order FOREIGN KEY (order_id) REFERENCES orders (id)
) ENGINE=InnoDB;
