-- Users identified by anonymous device ID
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT 'Learner',
  avatar_url TEXT,
  native_lang TEXT NOT NULL DEFAULT 'en',
  target_lang TEXT NOT NULL DEFAULT 'es',
  total_score INTEGER NOT NULL DEFAULT 0,
  words_learned INTEGER NOT NULL DEFAULT 0,
  sentences_practiced INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  games_played INTEGER NOT NULL DEFAULT 0,
  games_won INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Per-word stats
CREATE TABLE IF NOT EXISTS word_stats (
  user_id TEXT NOT NULL,
  word TEXT NOT NULL,
  correct INTEGER NOT NULL DEFAULT 0,
  wrong INTEGER NOT NULL DEFAULT 0,
  last_seen TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, word),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Per-sentence stats
CREATE TABLE IF NOT EXISTS sentence_stats (
  user_id TEXT NOT NULL,
  sentence_id TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  best_score INTEGER NOT NULL DEFAULT 0,
  total_score INTEGER NOT NULL DEFAULT 0,
  last_seen TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, sentence_id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Indexes for leaderboard queries
CREATE INDEX IF NOT EXISTS idx_users_score ON users(total_score DESC);
CREATE INDEX IF NOT EXISTS idx_users_words ON users(words_learned DESC);
CREATE INDEX IF NOT EXISTS idx_users_streak ON users(best_streak DESC);
-- Additive migration. Keep event IDs to deduplicate retries after lost responses.
CREATE TABLE IF NOT EXISTS progress_events (
  event_id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('card', 'sentence')),
  word TEXT,
  correct INTEGER,
  sentence_id TEXT,
  score INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((kind = 'card' AND word IS NOT NULL AND correct IS NOT NULL AND correct IN (0, 1) AND sentence_id IS NULL AND score IS NULL)
    OR (kind = 'sentence' AND sentence_id IS NOT NULL AND score IS NOT NULL AND score BETWEEN 0 AND 100 AND word IS NULL AND correct IS NULL))
);

CREATE TRIGGER IF NOT EXISTS progress_event_card AFTER INSERT ON progress_events
WHEN NEW.kind = 'card'
BEGIN
  INSERT INTO users (id) VALUES (NEW.device_id) ON CONFLICT(id) DO NOTHING;
  INSERT INTO word_stats (user_id, word, correct, wrong, last_seen)
    VALUES (NEW.device_id, NEW.word, NEW.correct, 1 - NEW.correct, datetime('now'))
    ON CONFLICT(user_id, word) DO UPDATE SET
      correct = correct + NEW.correct, wrong = wrong + 1 - NEW.correct, last_seen = datetime('now');
  UPDATE users SET total_score = total_score + 10 * NEW.correct,
    best_streak = MAX(best_streak, CASE WHEN NEW.correct = 1 THEN streak + 1 ELSE 0 END),
    streak = CASE WHEN NEW.correct = 1 THEN streak + 1 ELSE 0 END,
    updated_at = datetime('now') WHERE id = NEW.device_id;
END;

CREATE TRIGGER IF NOT EXISTS progress_event_sentence AFTER INSERT ON progress_events
WHEN NEW.kind = 'sentence'
BEGIN
  INSERT INTO users (id) VALUES (NEW.device_id) ON CONFLICT(id) DO NOTHING;
  INSERT INTO sentence_stats (user_id, sentence_id, attempts, best_score, total_score, last_seen)
    VALUES (NEW.device_id, NEW.sentence_id, 1, NEW.score, NEW.score, datetime('now'))
    ON CONFLICT(user_id, sentence_id) DO UPDATE SET attempts = attempts + 1,
      best_score = MAX(best_score, NEW.score), total_score = total_score + NEW.score, last_seen = datetime('now');
  UPDATE users SET sentences_practiced = sentences_practiced + 1,
    total_score = total_score + ROUND(NEW.score / 10.0), updated_at = datetime('now') WHERE id = NEW.device_id;
END;
