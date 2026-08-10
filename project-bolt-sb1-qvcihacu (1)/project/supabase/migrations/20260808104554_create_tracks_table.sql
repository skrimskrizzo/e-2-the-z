/*
# Create tracks table for Infinium Vault

1. New Tables
- `tracks`: stores the music/video catalog for the Skrizzo's Spot vault.
  - `id` (text, primary key) — short code e.g. 'T01' or generated id for ingested tracks
  - `title` (text, not null) — display title
  - `type` (text, not null default 'audio') — 'audio' or 'video'
  - `meta` (text, not null default '') — genre / BPM description
  - `src` (text, not null) — direct media URL (proxied through /api/proxy-audio)
  - `tags` (text, not null default '') — lowercase search keywords
  - `vip` (boolean, not null default false) — whether track requires VIP unlock
  - `created_at` (timestamptz, default now())

2. Security
- Enable RLS on `tracks`.
- Single-tenant public catalog (no sign-in): allow anon + authenticated full CRUD
  so the anon-key frontend can read the grid and ingest new entries via the Omni-Bar.

3. Seed Data
- Inserts the 5 original masterDatabase tracks (T01, T02, V01, T03, VIP01).
- Uses ON CONFLICT DO NOTHING so re-running is safe.
*/

CREATE TABLE IF NOT EXISTS tracks (
  id text PRIMARY KEY,
  title text NOT NULL,
  type text NOT NULL DEFAULT 'audio',
  meta text NOT NULL DEFAULT '',
  src text NOT NULL,
  tags text NOT NULL DEFAULT '',
  vip boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE tracks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_tracks" ON tracks;
CREATE POLICY "anon_select_tracks" ON tracks FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_tracks" ON tracks;
CREATE POLICY "anon_insert_tracks" ON tracks FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_tracks" ON tracks;
CREATE POLICY "anon_update_tracks" ON tracks FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_tracks" ON tracks;
CREATE POLICY "anon_delete_tracks" ON tracks FOR DELETE
  TO anon, authenticated USING (true);

INSERT INTO tracks (id, title, type, meta, src, tags, vip) VALUES
  ('T01', 'SWAMP_STALKER', 'audio', 'Nightmare Trap | 140 BPM', 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', 'nightmare trap beat 140 swamp stalker', false),
  ('T02', 'VOID_REVENANT', 'audio', 'Intergalactic Phonk | 128 BPM', 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3', 'intergalactic phonk beat 128 void', false),
  ('V01', 'OVERTHRONE_TEASER', 'video', 'Cinematic Visualizer | HPH', 'https://www.w3schools.com/html/mov_bbb.mp4', 'video teaser overthrone visualizer hph', false),
  ('T03', 'TERROR_TWONK', 'audio', 'Dystopian Rap | 150 BPM', 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3', 'dystopian rap 150 terror twonk', false),
  ('VIP01', 'BLACKROOM_SESSION_RAW', 'audio', 'Unreleased Stem Cut', 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3', 'vip raw stem unreleased blackroom', true)
ON CONFLICT (id) DO NOTHING;
