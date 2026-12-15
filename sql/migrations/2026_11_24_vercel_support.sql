CREATE TABLE IF NOT EXISTS app_sessions (
  id              VARCHAR(128) PRIMARY KEY,
  data            TEXT         NOT NULL DEFAULT '',
  diperbarui_pada TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_app_sessions_updated ON app_sessions (diperbarui_pada);

CREATE TABLE IF NOT EXISTS app_settings (
  kunci           VARCHAR(50) PRIMARY KEY,
  nilai           TEXT        NOT NULL,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rate_limit_hits (
  kunci TEXT        NOT NULL,
  waktu TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rate_limit_hits ON rate_limit_hits (kunci, waktu);

CREATE TABLE IF NOT EXISTS product_images (
  nama_file       VARCHAR(40)  PRIMARY KEY,
  id_barang       INTEGER      NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  mime            VARCHAR(30)  NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  data            BYTEA        NOT NULL,
  dibuat_pada     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_images_product ON product_images (id_barang);
