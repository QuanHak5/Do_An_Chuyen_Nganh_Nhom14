CREATE TABLE IF NOT EXISTS table_qr_sessions (
    id BIGINT NOT NULL AUTO_INCREMENT,
    table_id INT NOT NULL,
    public_token VARCHAR(36) NOT NULL,
    pin_hash VARCHAR(60) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    active_marker INT NULL,
    order_id INT NULL,
    window_started_at DATETIME(6) NULL,
    attempts INT NOT NULL,
    failed_attempts INT NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_qr_table_active UNIQUE (table_id, active_marker),
    CONSTRAINT uk_qr_public_token UNIQUE (public_token)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS table_qr_submissions (
    id BIGINT NOT NULL AUTO_INCREMENT,
    session_id BIGINT NOT NULL,
    request_key VARCHAR(36) NOT NULL,
    payload_hash VARCHAR(64) NOT NULL,
    order_id INT NOT NULL,
    added_quantity INT NOT NULL,
    order_total DECIMAL(15,2) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_qr_submission_key UNIQUE (session_id, request_key)
) ENGINE=InnoDB;
