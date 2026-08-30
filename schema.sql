CREATE TABLE IF NOT EXISTS players (
  id UUID PRIMARY KEY,
  sync_code_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS character_data (
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL,
  relationship JSONB NOT NULL DEFAULT '{"trust":0.08,"affection":0.06,"attraction":0.04,"comfort":0.06,"hurt":0}',
  last_active TIMESTAMPTZ,
  PRIMARY KEY(player_id, character_id)
);
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK(sender IN ('player','character')),
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS messages_thread_idx ON messages(player_id, character_id, created_at);
CREATE TABLE IF NOT EXISTS memories (
  id UUID PRIMARY KEY,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL,
  memory_key TEXT NOT NULL,
  value TEXT NOT NULL,
  kind TEXT NOT NULL,
  confidence DOUBLE PRECISION NOT NULL DEFAULT 1,
  source_text TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(player_id, character_id, memory_key)
);
CREATE INDEX IF NOT EXISTS memories_owner_idx ON memories(player_id, character_id);
