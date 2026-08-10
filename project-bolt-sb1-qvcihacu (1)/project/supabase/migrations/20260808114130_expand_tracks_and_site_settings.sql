/*
# Expand tracks + add site settings

1. Modified Tables
- `tracks`: added 3 new columns
  - `artist` (text, default '') — artist name for the track
  - `album_art` (text, default '') — URL to album art image
  - `video_url` (text, default '') — optional corresponding video URL
- All new columns are nullable/defaulted so existing rows and inserts remain valid.

2. New Tables
- `site_settings`: single-row table holding global site configuration
  - `id` (int, primary key, default 1) — always row 1
  - `site_name` (text, default 'Skrizzo\'s Spot') — header logo text
  - `ticker_items` (jsonb, default '[]') — array of {text, color} for the news ticker
  - `social_links` (jsonb, default '[]') — array of {category, label, url} for the side tray
  - `vip_formspree_endpoint` (text, default '') — Formspree form ID/URL
  - `updated_at` (timestamptz, default now())

3. Security
- Enable RLS on `site_settings`.
- Single-tenant public: anon + authenticated full CRUD so the frontend can read/update settings.

4. Seed Data
- Insert row 1 with default site name, default ticker items, and default social links.
*/

ALTER TABLE tracks ADD COLUMN IF NOT EXISTS artist text NOT NULL DEFAULT '';
ALTER TABLE tracks ADD COLUMN IF NOT EXISTS album_art text NOT NULL DEFAULT '';
ALTER TABLE tracks ADD COLUMN IF NOT EXISTS video_url text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS site_settings (
  id int PRIMARY KEY DEFAULT 1,
  site_name text NOT NULL DEFAULT 'Skrizzo''s Spot',
  ticker_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  social_links jsonb NOT NULL DEFAULT '[]'::jsonb,
  vip_formspree_endpoint text NOT NULL DEFAULT '',
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_site_settings" ON site_settings;
CREATE POLICY "anon_select_site_settings" ON site_settings FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_site_settings" ON site_settings;
CREATE POLICY "anon_insert_site_settings" ON site_settings FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_site_settings" ON site_settings;
CREATE POLICY "anon_update_site_settings" ON site_settings FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_site_settings" ON site_settings;
CREATE POLICY "anon_delete_site_settings" ON site_settings FOR DELETE
  TO anon, authenticated USING (true);

INSERT INTO site_settings (id, site_name, ticker_items, social_links, vip_formspree_endpoint)
VALUES (
  1,
  'Skrizzo''s Spot',
  '[
    {"text": "WELCOME TO SKRIZZO''S SPOT", "color": "green"},
    {"text": "INFINIUM VAULT ONLINE", "color": "pink"},
    {"text": "PASTE ANY URL INTO THE OMNI-BAR TO INGEST", "color": "green"},
    {"text": "TYPE //BLACKROOM FOR VIP ACCESS", "color": "pink"},
    {"text": "ALL PAYLOADS PERMANENTLY MOUNTED TO THE VAULT", "color": "green"},
    {"text": "SHUFFLE ENGINE ACTIVE", "color": "pink"},
    {"text": "AUDIO PROXY TUNNEL ENGAGED", "color": "green"},
    {"text": "CINEMATIC STREAM RELAY NOMINAL", "color": "pink"}
  ]'::jsonb,
  '[
    {"category": "Music & Streams", "label": "SPOTIFY", "url": "https://spotify.com/YOUR_URL"},
    {"category": "Music & Streams", "label": "SOUNDCLOUD", "url": "https://soundcloud.com/YOUR_URL"},
    {"category": "Music & Streams", "label": "BANDCAMP", "url": "https://bandcamp.com/YOUR_URL"},
    {"category": "Music & Streams", "label": "YOUTUBE", "url": "https://youtube.com/YOUR_URL"},
    {"category": "Community & Social", "label": "DISCORD", "url": "https://discord.gg/YOUR_CODE"},
    {"category": "Community & Social", "label": "INSTAGRAM", "url": "https://instagram.com/YOUR_URL"},
    {"category": "Community & Social", "label": "FACEBOOK", "url": "https://facebook.com/YOUR_URL"},
    {"category": "Community & Social", "label": "SNAPCHAT", "url": "https://snapchat.com/add/YOUR_URL"},
    {"category": "Direct Contact", "label": "DIRECT EMAIL", "url": "mailto:your_email@domain.com"},
    {"category": "Direct Contact", "label": "DIRECT TEXT", "url": "sms:+10000000000"}
  ]'::jsonb,
  ''
)
ON CONFLICT (id) DO NOTHING;
