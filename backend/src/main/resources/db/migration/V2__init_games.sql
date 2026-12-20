-- Card Arena — V2: Rooms, Matches & Player Statistics (PostgreSQL)

CREATE TABLE matches (
    id              UUID PRIMARY KEY,
    room_code       VARCHAR(12)  NOT NULL,
    game_type       VARCHAR(24)  NOT NULL,
    variant         VARCHAR(32)  NOT NULL,
    status          VARCHAR(24)  NOT NULL,
    winning_side    VARCHAR(32),
    summary         VARCHAR(255),
    rounds_played   INTEGER      NOT NULL DEFAULT 13,
    started_at      TIMESTAMPTZ  NOT NULL,
    ended_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    metadata_json   TEXT
);

CREATE INDEX idx_matches_game_type ON matches (game_type);
CREATE INDEX idx_matches_ended_at  ON matches (ended_at DESC);
CREATE INDEX idx_matches_room_code ON matches (room_code);

CREATE TABLE match_players (
    id              UUID PRIMARY KEY,
    match_id        UUID        NOT NULL,
    user_id         UUID,
    seat_index      INTEGER     NOT NULL,
    display_name    VARCHAR(40) NOT NULL,
    is_bot          BOOLEAN     NOT NULL DEFAULT FALSE,
    team            VARCHAR(20) NOT NULL,
    score           INTEGER     NOT NULL DEFAULT 0,
    mindis_won      INTEGER     NOT NULL DEFAULT 0,
    tricks_won      INTEGER     NOT NULL DEFAULT 0,
    won             BOOLEAN     NOT NULL DEFAULT FALSE,
    is_kot          BOOLEAN     NOT NULL DEFAULT FALSE,
    CONSTRAINT fk_match_players_match FOREIGN KEY (match_id) REFERENCES matches (id) ON DELETE CASCADE,
    CONSTRAINT fk_match_players_user  FOREIGN KEY (user_id)  REFERENCES users (id)   ON DELETE SET NULL,
    CONSTRAINT uq_match_players_seat  UNIQUE (match_id, seat_index)
);

CREATE INDEX idx_match_players_user_id  ON match_players (user_id);
CREATE INDEX idx_match_players_match_id ON match_players (match_id);

CREATE TABLE player_stats (
    user_id             UUID PRIMARY KEY,
    games_played        INTEGER     NOT NULL DEFAULT 0,
    games_won           INTEGER     NOT NULL DEFAULT 0,
    games_lost          INTEGER     NOT NULL DEFAULT 0,
    mindi_played        INTEGER     NOT NULL DEFAULT 0,
    mindi_won           INTEGER     NOT NULL DEFAULT 0,
    mindi_kots          INTEGER     NOT NULL DEFAULT 0,
    black_three_played  INTEGER     NOT NULL DEFAULT 0,
    black_three_won     INTEGER     NOT NULL DEFAULT 0,
    total_points        INTEGER     NOT NULL DEFAULT 0,
    current_streak      INTEGER     NOT NULL DEFAULT 0,
    best_streak         INTEGER     NOT NULL DEFAULT 0,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_player_stats_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX idx_player_stats_leaderboard ON player_stats (games_won DESC, total_points DESC);
