-- Schema CyberWave, Etapele 10-11
-- Rulează automat la prima pornire a containerului de MariaDB
-- (montat în /docker-entrypoint-initdb.d prin docker-compose.yml).
-- Pentru a o rula din nou: docker compose down -v, apoi docker compose up -d
--
-- 6 tabele, legate prin chei străine:
--   roluri <- users <- piese        -> genuri
--                   <- playlisturi  -> genuri
--                   <- autentificari

-- Fără această linie, diacriticele se pot salva greșit
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS cyberwave
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE cyberwave;

-- Tabelele din 02-trending.sql trimit spre users / piese / genuri,
-- deci se șterg primele (contează doar la o rulare manuală a fișierului)
DROP TABLE IF EXISTS like_catalog;
DROP TABLE IF EXISTS ascultari;
DROP TABLE IF EXISTS playlist_publice_piese;
DROP TABLE IF EXISTS playlisturi_publice;
ALTER TABLE IF EXISTS piese DROP FOREIGN KEY IF EXISTS fk_piese_catalog;
ALTER TABLE IF EXISTS users DROP FOREIGN KEY IF EXISTS fk_users_tara;
DROP TABLE IF EXISTS catalog;
DROP TABLE IF EXISTS artisti;
DROP TABLE IF EXISTS tari;
DROP TABLE IF EXISTS regiuni;

DROP TABLE IF EXISTS autentificari;
DROP TABLE IF EXISTS playlisturi;
DROP TABLE IF EXISTS piese;
DROP TABLE IF EXISTS genuri;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS roluri;

-- Etapa 11: rolurile. 'utilizator' = cont cu parolă, poate modifica datele;
-- 'vizitator' = previzualizare, doar citire (serverul refuză scrierile cu 403).
CREATE TABLE roluri (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nume VARCHAR(20) NOT NULL UNIQUE
);

-- Utilizatorii. parola_hash: bcrypt ($2b$, cost 10), niciodată parola în clar.
-- totp_secret / totp_activ: autentificarea în doi pași (Google / Microsoft Authenticator).
CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rol_id INT UNSIGNED NOT NULL DEFAULT 1,
  nume VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  parola_hash VARCHAR(255) NOT NULL,
  totp_secret VARCHAR(64) NULL,
  totp_activ BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_rol
    FOREIGN KEY (rol_id) REFERENCES roluri (id)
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

-- Etapa 11: jurnalul autentificărilor (reușite și eșuate).
-- user_id e NULL când emailul nu aparține niciunui cont.
CREATE TABLE autentificari (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  email VARCHAR(255) NOT NULL,
  succes BOOLEAN NOT NULL,
  metoda ENUM('parola', '2fa', 'vizitator', 'register') NOT NULL,
  ip VARCHAR(45) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_autentificari_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  INDEX idx_autentificari_user (user_id, created_at)
);

-- Date inițiale
INSERT INTO roluri (id, nume) VALUES (1, 'utilizator'), (2, 'vizitator');

INSERT INTO genuri (id, nume) VALUES
  (1, 'synthwave'), (2, 'darksynth'), (3, 'chiptune'), (4, 'industrial'),
  (5, 'vaporwave'), (6, 'lo-fi'), (7, 'drum&bass'), (8, 'ambient');

-- Etapa 11: doi utilizatori demo, ambii cu parola parola123 (hash bcrypt, cost 10),
-- plus contul de vizitator. Vizitatorul NU are o parolă cunoscută: hash-ul lui vine
-- dintr-un șir aleator aruncat, iar /auth/login refuză oricum rolul vizitator;
-- se intră doar prin POST /auth/vizitator (previzualizare, doar citire).
INSERT INTO users (id, rol_id, nume, email, parola_hash) VALUES
  (1, 1, 'Ana Popescu', 'ana@cyberwave.local',
   '$2b$10$9DD.zQq3wZTSI0ChdcVf6u9VirO1sJSqGH1d8Hp3.YECZdyjyg6pK'),
  (2, 1, 'Bogdan Ionescu', 'bogdan@cyberwave.local',
   '$2b$10$ycbpgophX55V07dU2n0JSOqZtEnjHG1u0ZV9fmi3f..5K9iaLDt/.'),
  (3, 2, 'Vizitator', 'vizitator@cyberwave.local',
   '$2b$10$kGsgg5fIPlgGc1sc5LXOwuGLcneuRzo4NUT0xi5oRFxuoGSG6V52C');

-- Ana: coada principală (ultima piesă nu are gen: rămâne în listă datorită LEFT JOIN)
INSERT INTO piese (id, user_id, gen_id, sursa, titlu, redata, format, bpm, durata, liked, cover) VALUES
  (1, 1, 2, 'coada', 'MASTER_BOOT_RECORD - CHKDSK', FALSE, 'flac', 140, 252, TRUE, '/covers/cover-01.svg'),
  (2, 1, 1, 'coada', 'PERTURBATOR - FUTURE_CLUB', TRUE, 'mp3', 120, 241, TRUE, NULL),
  (3, 1, 2, 'coada', 'KEYGEN_CHURCH - TENEBRE', FALSE, 'synth', 100, 318, FALSE, NULL),
  (4, 1, 3, 'coada', 'PIXEL_SAINT - LAST_LOGIN', TRUE, 'synth', 150, 196, FALSE, NULL),
  (5, 1, 6, 'coada', 'TAPE_LOOP_DEPT - SUNDAY_PATCH', FALSE, 'mp3', 78, 207, TRUE, NULL),
  (6, 1, NULL, 'coada', 'UNKNOWN_SIGNAL - NO_GENRE.WAV', FALSE, 'mp3', 115, 230, FALSE, NULL);

-- Ana: panoul RANDOM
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

-- Bogdan: alte piese, ca să se vadă că listele sunt separate
INSERT INTO piese (id, user_id, gen_id, sursa, titlu, redata, format, bpm, durata, liked) VALUES
  (201, 2, 4, 'coada', 'RUST_CATHEDRAL - SEGFAULT_MASS', FALSE, 'flac', 128, 284, TRUE),
  (202, 2, 7, 'coada', 'JUNGLE_DAEMON - FORK_BOMB', TRUE, 'mp3', 172, 238, FALSE),
  (203, 2, 8, 'coada', 'COLD_STORAGE - ARCHIVE_LIGHT', FALSE, 'flac', 64, 365, FALSE),
  (211, 2, 2, 'random', 'NULL_POINTER - DEREFERENCE', FALSE, 'synth', 118, 221, FALSE),
  (212, 2, 5, 'random', 'PLAZA_1987 - ESCALATOR_DREAMS', FALSE, 'mp3', 90, 247, FALSE),
  (213, 2, 3, 'random', 'GAMEBOY_GHOST - CONTINUE?', FALSE, 'synth', 144, 172, FALSE);

INSERT INTO playlisturi (id, user_id, gen_id, nume, piese_ids) VALUES
  (11, 2, 4, 'NIGHT_SHIFT', '[201, 202, 211]');

-- Vizitatorul: un catalog demonstrativ, doar pentru citire
INSERT INTO piese (id, user_id, gen_id, sursa, titlu, redata, format, bpm, durata, liked) VALUES
  (301, 3, 1, 'coada', 'DEMO_SIGNAL - WELCOME.EXE', FALSE, 'flac', 118, 212, FALSE),
  (302, 3, 2, 'coada', 'DEMO_SIGNAL - FIREWALL', FALSE, 'synth', 136, 240, FALSE),
  (303, 3, 3, 'coada', 'DEMO_SIGNAL - 1UP', FALSE, 'synth', 150, 160, FALSE),
  (304, 3, 6, 'coada', 'DEMO_SIGNAL - RAIN_ON_CRT', FALSE, 'mp3', 76, 198, FALSE),
  (305, 3, 8, 'coada', 'DEMO_SIGNAL - LOW_ORBIT', FALSE, 'flac', 62, 330, FALSE),
  (311, 3, 5, 'random', 'DEMO_SIGNAL - DEAD_MALL', FALSE, 'mp3', 84, 226, FALSE),
  (312, 3, 7, 'random', 'DEMO_SIGNAL - BREAKBEAT_BIOS', FALSE, 'mp3', 174, 205, FALSE),
  (313, 3, 4, 'random', 'DEMO_SIGNAL - CONVEYOR', FALSE, 'flac', 126, 262, FALSE);

INSERT INTO playlisturi (id, user_id, gen_id, nume, piese_ids) VALUES
  (21, 3, 1, 'PREVIEW_MIX', '[301, 302, 311]');
