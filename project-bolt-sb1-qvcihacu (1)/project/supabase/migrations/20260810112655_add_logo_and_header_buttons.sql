ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS logo_url text NOT NULL DEFAULT '';
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS header_buttons jsonb NOT NULL DEFAULT '[]'::jsonb;

UPDATE site_settings
SET header_buttons = '[
  {"label": "MUSIC", "url": "https://", "visible": true},
  {"label": "VIDEO", "url": "https://", "visible": true},
  {"label": "STORE", "url": "https://", "visible": true},
  {"label": "BOOKING", "url": "https://", "visible": true},
  {"label": "CONTACT", "url": "https://", "visible": true}
]'::jsonb
WHERE id = 1 AND header_buttons = '[]'::jsonb;
