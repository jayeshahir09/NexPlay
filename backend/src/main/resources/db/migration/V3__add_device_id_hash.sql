-- Card Arena — V3: Persistent Device Key Hash (passwordless player identity)
-- Non-destructive: adds nullable unique SHA-256 hash column so existing players keep all history.

ALTER TABLE users
    ADD COLUMN device_id_hash VARCHAR(64);

ALTER TABLE users
    ADD CONSTRAINT uq_users_device_id_hash UNIQUE (device_id_hash);
