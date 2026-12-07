-- Schema CyberWave, Etapa 10
-- Rulează automat la prima pornire a containerului de MariaDB
-- (montat în /docker-entrypoint-initdb.d prin docker-compose.yml).
-- Pentru a o rula din nou: docker compose down -v, apoi docker compose up -d

-- Fără această linie, diacriticele se pot salva greșit
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS cyberwave
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE cyberwave;

DROP TABLE IF EXISTS playlisturi;
DROP TABLE IF EXISTS piese;
DROP TABLE IF EXISTS genuri;
DROP TABLE IF EXISTS users;

-- Utilizatorii (conturile vin în Etapa 11)
CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nume VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  parola_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- A doua tabelă: genurile muzicale (categoriile din ghid).
-- Numele trebuie să fie identice cu GENURI din frontend/src/constants.js.
CREATE TABLE genuri (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nume VARCHAR(50) NOT NULL UNIQUE
);

-- Tabela entității: piesele.
-- sursa: 'coada' = coada principală (/piese), 'random' = panoul RANDOM (/sugestii).
-- Valorile din ENUM sunt identice cu FORMATE din validation.js și constants.js.
CREATE TABLE piese (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  gen_id INT UNSIGNED NULL,
  sursa ENUM('coada', 'random') NOT NULL DEFAULT 'coada',
  titlu VARCHAR(100) NOT NULL,
  redata BOOLEAN NOT NULL DEFAULT FALSE,
  format ENUM('flac', 'mp3', 'synth') NOT NULL DEFAULT 'flac',
  bpm SMALLINT UNSIGNED NOT NULL DEFAULT 120,
  durata SMALLINT UNSIGNED NOT NULL DEFAULT 240,
  liked BOOLEAN NOT NULL DEFAULT FALSE,
  cover VARCHAR(300) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_piese_bpm CHECK (bpm BETWEEN 40 AND 220),
  CONSTRAINT chk_piese_durata CHECK (durata BETWEEN 1 AND 3600),
  CONSTRAINT fk_piese_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_piese_gen
    FOREIGN KEY (gen_id) REFERENCES genuri (id) ON DELETE SET NULL,
  INDEX idx_piese_user_sursa (user_id, sursa)
);

-- Playlisturile. piese_ids este o listă JSON de id-uri: un playlist poate conține
-- și piese generate local în FOR_YOU, care nu sunt (încă) în tabela piese.
CREATE TABLE playlisturi (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  gen_id INT UNSIGNED NULL,
  nume VARCHAR(40) NOT NULL,
  piese_ids JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_playlist_nume UNIQUE (user_id, nume),
  CONSTRAINT fk_playlisturi_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_playlisturi_gen
    FOREIGN KEY (gen_id) REFERENCES genuri (id) ON DELETE SET NULL
);

-- Date inițiale
INSERT INTO genuri (id, nume) VALUES
  (1, 'synthwave'), (2, 'darksynth'), (3, 'chiptune'), (4, 'industrial'),
  (5, 'vaporwave'), (6, 'lo-fi'), (7, 'drum&bass'), (8, 'ambient');

-- Etapa 10: utilizator demo; autentificarea vine în Etapa 11 (parola nu este folosită încă)
INSERT INTO users (id, nume, email, parola_hash)
VALUES (1, 'Utilizator Demo', 'demo@cyberwave.local', 'not-set-until-s11');

-- Coada principală (ultima piesă nu are gen: rămâne în listă datorită LEFT JOIN)
INSERT INTO piese (id, user_id, gen_id, sursa, titlu, redata, format, bpm, durata, liked, cover) VALUES
  (1, 1, 2, 'coada', 'MASTER_BOOT_RECORD - CHKDSK', FALSE, 'flac', 140, 252, TRUE, '/covers/cover-01.svg'),
  (2, 1, 1, 'coada', 'PERTURBATOR - FUTURE_CLUB', TRUE, 'mp3', 120, 241, TRUE, NULL),
  (3, 1, 2, 'coada', 'KEYGEN_CHURCH - TENEBRE', FALSE, 'synth', 100, 318, FALSE, NULL),
  (4, 1, 3, 'coada', 'PIXEL_SAINT - LAST_LOGIN', TRUE, 'synth', 150, 196, FALSE, NULL),
  (5, 1, 6, 'coada', 'TAPE_LOOP_DEPT - SUNDAY_PATCH', FALSE, 'mp3', 78, 207, TRUE, NULL),
  (6, 1, NULL, 'coada', 'UNKNOWN_SIGNAL - NO_GENRE.WAV', FALSE, 'mp3', 115, 230, FALSE, NULL);

-- Panoul RANDOM
INSERT INTO piese (id, user_id, gen_id, sursa, titlu, redata, format, bpm, durata, liked) VALUES
  (101, 1, 1, 'random', 'NEON_GHOST - NIGHT_DRIVE.EXE', FALSE, 'mp3', 110, 214, FALSE),
  (102, 1, 4, 'random', 'VOID_RUNNER - KERNEL_PANIC', FALSE, 'flac', 132, 276, FALSE),
  (103, 1, 3, 'random', '8BIT_ORACLE - SAVE_STATE', FALSE, 'synth', 150, 168, FALSE),
  (104, 1, 5, 'random', 'MALL_ECHO - FOOD_COURT_94', FALSE, 'mp3', 85, 233, FALSE),
  (105, 1, 6, 'random', 'RAINY_TERMINAL - CACHE_MISS', FALSE, 'flac', 72, 189, FALSE),
  (106, 1, 8, 'random', 'SUBSTRATE - ORBITAL_DRIFT', FALSE, 'flac', 60, 402, FALSE),
  (107, 1, 7, 'random', 'AMEN_PROTOCOL - PACKET_STORM', FALSE, 'mp3', 174, 225, FALSE);

INSERT INTO playlisturi (id, user_id, gen_id, nume, piese_ids) VALUES
  (1, 1, 1, 'NIGHT_DRIVE', '[101, 2, 104]'),
  (2, 1, 2, 'BOOT_SEQUENCE', '[1, 3, 102]'),
  (3, 1, 6, 'CODE_FOCUS', '[105, 106, 5]'),
  (4, 1, 3, 'BOSS_FIGHT', '[103, 107, 4]');
