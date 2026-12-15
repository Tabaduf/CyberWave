-- ============================================================
-- CyberWave // TRENDING: catalogul public și ascultătorii simulați
--
-- Rulează automat după schema.sql, la prima pornire a containerului
-- (montat ca /docker-entrypoint-initdb.d/02-trending.sql).
--
-- Scriptul DOAR ADAUGĂ și se poate rula de oricâte ori: tabelele au
-- IF NOT EXISTS, coloanele noi ADD COLUMN IF NOT EXISTS, datele fixe
-- INSERT IGNORE, iar ascultările simulate se generează doar dacă nu
-- există deja. Așa se poate aplica și pe o bază care are deja conturi
-- și piese, fără docker compose down -v (vezi README, „Trending”):
--   docker compose exec -T db sh -c 'mariadb -u"$MARIADB_USER" -p"$MARIADB_PASSWORD"' < database/02-trending.sql
--
-- Tabele noi (toate legate prin chei străine):
--   regiuni <- tari <- artisti <- catalog -> genuri
--   playlisturi_publice <- playlist_publice_piese -> catalog
--   ascultari -> catalog | playlisturi_publice, tari, users
--   like_catalog -> users, catalog
-- Coloane noi: users.tara_id (-> tari), piese.catalog_id (-> catalog)
-- ============================================================

SET NAMES utf8mb4;
USE cyberwave;

-- Regiunile (continentele) din filtrul clasamentelor
CREATE TABLE IF NOT EXISTS regiuni (
  id INT UNSIGNED PRIMARY KEY,
  cod VARCHAR(10) NOT NULL UNIQUE,
  nume VARCHAR(40) NOT NULL
);

-- Țările. gen_principal / gen_secundar = gustul ascultătorilor simulați de
-- acolo; pondere = câți ascultători simulați are țara (relativ la celelalte)
CREATE TABLE IF NOT EXISTS tari (
  id INT UNSIGNED PRIMARY KEY,
  regiune_id INT UNSIGNED NOT NULL,
  cod CHAR(2) NOT NULL UNIQUE,
  nume VARCHAR(40) NOT NULL,
  gen_principal_id INT UNSIGNED NOT NULL,
  gen_secundar_id INT UNSIGNED NOT NULL,
  pondere SMALLINT UNSIGNED NOT NULL,
  CONSTRAINT fk_tari_regiune FOREIGN KEY (regiune_id) REFERENCES regiuni (id),
  CONSTRAINT fk_tari_gen1 FOREIGN KEY (gen_principal_id) REFERENCES genuri (id),
  CONSTRAINT fk_tari_gen2 FOREIGN KEY (gen_secundar_id) REFERENCES genuri (id)
);

-- Artiștii (inventați); tara_id = țara de origine, unde sunt „hituri locale”
CREATE TABLE IF NOT EXISTS artisti (
  id INT UNSIGNED PRIMARY KEY,
  tara_id INT UNSIGNED NOT NULL,
  gen_id INT UNSIGNED NOT NULL,
  nume VARCHAR(60) NOT NULL UNIQUE,
  CONSTRAINT fk_artisti_tara FOREIGN KEY (tara_id) REFERENCES tari (id),
  CONSTRAINT fk_artisti_gen FOREIGN KEY (gen_id) REFERENCES genuri (id)
);

-- Catalogul public: piesele care apar în TRENDING, comune tuturor conturilor.
-- popularitate (1-10) și tendinta (pozitivă = urcă, negativă = coboară)
-- descriu doar comportamentul ascultătorilor simulați.
CREATE TABLE IF NOT EXISTS catalog (
  id INT UNSIGNED PRIMARY KEY,
  artist_id INT UNSIGNED NOT NULL,
  gen_id INT UNSIGNED NOT NULL,
  titlu VARCHAR(60) NOT NULL,
  format ENUM('flac', 'mp3', 'synth') NOT NULL,
  bpm SMALLINT UNSIGNED NOT NULL,
  durata SMALLINT UNSIGNED NOT NULL,
  popularitate TINYINT UNSIGNED NOT NULL,
  tendinta DECIMAL(4, 2) NOT NULL DEFAULT 0,
  CONSTRAINT chk_catalog_bpm CHECK (bpm BETWEEN 40 AND 220),
  CONSTRAINT chk_catalog_durata CHECK (durata BETWEEN 1 AND 3600),
  CONSTRAINT chk_catalog_pop CHECK (popularitate BETWEEN 1 AND 10),
  CONSTRAINT fk_catalog_artist FOREIGN KEY (artist_id) REFERENCES artisti (id),
  CONSTRAINT fk_catalog_gen FOREIGN KEY (gen_id) REFERENCES genuri (id)
);

-- Playlisturile publice („editoriale”); cele ale utilizatorilor rămân private
CREATE TABLE IF NOT EXISTS playlisturi_publice (
  id INT UNSIGNED PRIMARY KEY,
  gen_id INT UNSIGNED NOT NULL,
  nume VARCHAR(40) NOT NULL UNIQUE,
  descriere VARCHAR(120) NOT NULL,
  popularitate TINYINT UNSIGNED NOT NULL,
  CONSTRAINT fk_plpub_gen FOREIGN KEY (gen_id) REFERENCES genuri (id)
);

-- Piesele fiecărui playlist public (tabelă de legătură, în ordine)
CREATE TABLE IF NOT EXISTS playlist_publice_piese (
  playlist_id INT UNSIGNED NOT NULL,
  catalog_id INT UNSIGNED NOT NULL,
  pozitie TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (playlist_id, catalog_id),
  CONSTRAINT fk_plpp_playlist FOREIGN KEY (playlist_id) REFERENCES playlisturi_publice (id),
  CONSTRAINT fk_plpp_catalog FOREIGN KEY (catalog_id) REFERENCES catalog (id)
);

-- Ascultările: ale unei piese din catalog SAU ale unui playlist public.
-- simulata = TRUE pentru ascultătorii inventați (user_id NULL);
-- FALSE pentru utilizatorii reali (user_id devine NULL dacă și-au șters contul,
-- dar ascultarea rămâne în clasament).
CREATE TABLE IF NOT EXISTS ascultari (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  catalog_id INT UNSIGNED NULL,
  playlist_id INT UNSIGNED NULL,
  tara_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  simulata BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_ascultari_tinta CHECK ((catalog_id IS NULL) <> (playlist_id IS NULL)),
  CONSTRAINT fk_ascultari_catalog FOREIGN KEY (catalog_id) REFERENCES catalog (id),
  CONSTRAINT fk_ascultari_playlist FOREIGN KEY (playlist_id) REFERENCES playlisturi_publice (id),
  CONSTRAINT fk_ascultari_tara FOREIGN KEY (tara_id) REFERENCES tari (id),
  CONSTRAINT fk_ascultari_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  INDEX idx_ascultari_timp (created_at),
  INDEX idx_ascultari_piesa (catalog_id, created_at),
  INDEX idx_ascultari_playlist (playlist_id, created_at),
  INDEX idx_ascultari_user (user_id, catalog_id, created_at)
);

-- ♥ pe piesele din catalog (separat de câmpul liked al pieselor proprii)
CREATE TABLE IF NOT EXISTS like_catalog (
  user_id INT UNSIGNED NOT NULL,
  catalog_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, catalog_id),
  CONSTRAINT fk_like_catalog_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_like_catalog_piesa FOREIGN KEY (catalog_id) REFERENCES catalog (id)
);

-- ---------- Date fixe (INSERT IGNORE: a doua rulare nu dublează nimic) ----------

INSERT IGNORE INTO regiuni (id, cod, nume) VALUES
  (1, 'EU', 'Europa'), (2, 'NA', 'America de Nord'), (3, 'SA', 'America de Sud'),
  (4, 'AS', 'Asia'), (5, 'OC', 'Oceania');

-- genuri: 1 synthwave, 2 darksynth, 3 chiptune, 4 industrial,
--         5 vaporwave, 6 lo-fi, 7 drum&bass, 8 ambient
INSERT IGNORE INTO tari (id, regiune_id, cod, nume, gen_principal_id, gen_secundar_id, pondere) VALUES
  (1, 1, 'RO', 'România', 2, 1, 6),
  (2, 1, 'DE', 'Germania', 4, 2, 10),
  (3, 1, 'GB', 'Regatul Unit', 7, 6, 9),
  (4, 1, 'FR', 'Franța', 1, 5, 7),
  (5, 1, 'SE', 'Suedia', 8, 1, 4),
  (6, 2, 'US', 'Statele Unite', 1, 5, 18),
  (7, 2, 'CA', 'Canada', 6, 8, 6),
  (8, 3, 'BR', 'Brazilia', 7, 5, 8),
  (9, 3, 'AR', 'Argentina', 1, 6, 5),
  (10, 4, 'JP', 'Japonia', 3, 5, 10),
  (11, 4, 'KR', 'Coreea de Sud', 6, 3, 6),
  (12, 5, 'AU', 'Australia', 7, 8, 5);

INSERT IGNORE INTO artisti (id, tara_id, gen_id, nume) VALUES
  (1, 1, 2, 'CARPATHIAN_DAEMON'),
  (2, 1, 1, 'BUCHAREST_1989'),
  (3, 2, 4, 'STAHLWERK_9'),
  (4, 2, 2, 'NULL_KAISER'),
  (5, 3, 7, 'SOUTHWARK_SIGNAL'),
  (6, 4, 1, 'NUIT_ELECTRIQUE'),
  (7, 5, 8, 'NORRSKEN_DRIFT'),
  (8, 6, 1, 'MIAMI_GRIDRUNNER'),
  (9, 6, 5, 'DEADMALL_FM'),
  (10, 7, 6, 'MAPLE_TAPE'),
  (11, 8, 7, 'RIO_BREAKCORE_SYS'),
  (12, 9, 1, 'PAMPAS_NEON'),
  (13, 10, 3, 'AKIBA_8BIT'),
  (14, 10, 5, 'SHIBUYA_ECHO_94'),
  (15, 11, 6, 'SEOUL_RAINLOOP'),
  (16, 12, 7, 'OUTBACK_AMEN');

INSERT IGNORE INTO catalog (id, artist_id, gen_id, titlu, format, bpm, durata, popularitate, tendinta) VALUES
  (1, 1, 2, 'VOIVODE.EXE', 'synth', 128, 248, 7, 0.20),
  (2, 1, 2, 'FOG_OVER_BRAN', 'flac', 110, 301, 5, 0),
  (3, 1, 2, 'IRON_GATES', 'mp3', 136, 233, 4, -0.10),
  (4, 2, 1, 'BLOCK_SUNSET', 'flac', 100, 262, 6, 0),
  (5, 2, 1, 'DACIA_NIGHTRIDE', 'mp3', 118, 219, 8, 0.05),
  (6, 2, 1, 'METROREX_LOOP', 'synth', 124, 204, 3, 0),
  (7, 3, 4, 'PRESSWERK', 'flac', 132, 287, 8, 0),
  (8, 3, 4, 'KALTE_MASCHINE', 'mp3', 128, 244, 6, -0.08),
  (9, 3, 4, 'RUHR_STATIC', 'synth', 140, 259, 4, 0.15),
  (10, 4, 2, 'BERLIN_SEGFAULT', 'synth', 150, 226, 7, 0),
  (11, 4, 2, 'BUNKER_PROTOCOL', 'flac', 138, 312, 5, 0.10),
  (12, 4, 2, 'EISERNE_NACHT', 'mp3', 126, 241, 3, 0),
  (13, 5, 7, 'NIGHT_BUS_N29', 'mp3', 174, 236, 9, 0),
  (14, 5, 7, 'PIRATE_FREQUENCY', 'flac', 172, 268, 6, 0.12),
  (15, 5, 7, 'THAMES_FOG_BREAKS', 'mp3', 170, 251, 4, -0.10),
  (16, 6, 1, 'PERIPHERIQUE', 'flac', 112, 274, 7, 0),
  (17, 6, 1, 'MINITEL_LOVE', 'synth', 104, 228, 5, 0.18),
  (18, 6, 1, 'CHROME_RIVIERA', 'mp3', 116, 239, 4, 0),
  (19, 7, 8, 'AURORA_BUFFER', 'flac', 62, 412, 6, 0),
  (20, 7, 8, 'POLAR_IDLE', 'flac', 58, 455, 4, 0),
  (21, 7, 8, 'SNOW_ON_SERVER', 'mp3', 66, 388, 3, 0.08),
  (22, 8, 1, 'OCEAN_DRIVE_1986', 'mp3', 118, 245, 10, -0.05),
  (23, 8, 1, 'LASER_HIGHWAY', 'synth', 122, 231, 8, 0),
  (24, 8, 1, 'PALM_VECTOR', 'flac', 114, 256, 6, 0.10),
  (25, 9, 5, 'FOOD_COURT_ETERNAL', 'mp3', 84, 267, 7, 0),
  (26, 9, 5, 'ESCALATOR_TO_NOWHERE', 'mp3', 80, 289, 5, -0.08),
  (27, 9, 5, 'WINDOWS_95_SUNRISE', 'flac', 88, 243, 6, 0.22),
  (28, 10, 6, 'SNOWED_IN_STUDY', 'mp3', 76, 198, 7, 0),
  (29, 10, 6, 'CABIN_HISS', 'flac', 72, 214, 5, 0),
  (30, 10, 6, 'POUTINE_AT_3AM', 'mp3', 80, 187, 4, 0.12),
  (31, 11, 7, 'FAVELA_BASSLINE', 'mp3', 176, 232, 8, 0.15),
  (32, 11, 7, 'COPACABANA_JUNGLE', 'flac', 172, 247, 5, 0),
  (33, 11, 7, 'CARNAVAL_OVERFLOW', 'mp3', 178, 219, 4, 0),
  (34, 12, 1, 'TANGO_PROTOCOL', 'synth', 108, 253, 5, 0),
  (35, 12, 1, 'BUENOS_AIRES_2084', 'flac', 116, 271, 6, 0.10),
  (36, 12, 1, 'GAUCHO_VECTOR', 'mp3', 112, 238, 3, 0),
  (37, 13, 3, 'BOSS_RUSH_TOKYO', 'synth', 160, 176, 9, 0),
  (38, 13, 3, 'INSERT_COIN_FOREVER', 'synth', 150, 162, 7, -0.06),
  (39, 13, 3, 'PIXEL_SAKURA', 'synth', 140, 189, 6, 0.25),
  (40, 14, 5, 'CITY_POP_CACHE', 'mp3', 92, 264, 8, 0),
  (41, 14, 5, 'NEON_KONBINI', 'flac', 86, 248, 6, 0.12),
  (42, 14, 5, 'TAPE_DECK_TOKYO', 'mp3', 90, 236, 4, 0),
  (43, 15, 6, 'HONGDAE_RAIN', 'mp3', 78, 192, 7, 0.18),
  (44, 15, 6, 'HAN_RIVER_LOFI', 'flac', 74, 207, 5, 0),
  (45, 15, 6, 'PC_BANG_2AM', 'mp3', 82, 181, 4, 0),
  (46, 16, 7, 'DINGO_BREAKS', 'mp3', 174, 229, 6, 0),
  (47, 16, 7, 'SYDNEY_SUBSTATION', 'flac', 172, 252, 5, 0.10),
  (48, 16, 7, 'REDSAND_ROLLER', 'mp3', 170, 241, 4, -0.05);

INSERT IGNORE INTO playlisturi_publice (id, gen_id, nume, descriere, popularitate) VALUES
  (1, 1, 'NEON_NIGHTS', 'Synthwave pentru autostrăzi goale, după miezul nopții.', 8),
  (2, 2, 'DARKSYNTH_ESSENTIALS', 'Basuri grele și sintetizatoare reci, din Carpați până la Berlin.', 7),
  (3, 3, 'INSERT_COIN', 'Chiptune pe 8 biți, pentru boss fight-uri și speedrun-uri.', 6),
  (4, 6, 'RAINY_TERMINAL', 'Lo-fi cu ploaie pe geam, pentru cod scris noaptea.', 7),
  (5, 7, 'BREAKBEAT_BUNKER', 'Drum & bass rapid, din Londra până la Rio și Sydney.', 6),
  (6, 5, 'DEAD_MALL_RADIO', 'Vaporwave din food court-uri pustii.', 5),
  (7, 4, 'FACTORY_FLOOR', 'Industrial: prese hidraulice și zgomot de fabrică.', 4),
  (8, 8, 'DEEP_SPACE_IDLE', 'Ambient pentru servere care dorm.', 4);

INSERT IGNORE INTO playlist_publice_piese (playlist_id, catalog_id, pozitie) VALUES
  (1, 22, 1), (1, 23, 2), (1, 16, 3), (1, 5, 4), (1, 35, 5), (1, 24, 6),
  (2, 1, 1), (2, 10, 2), (2, 11, 3), (2, 2, 4), (2, 12, 5), (2, 3, 6),
  (3, 37, 1), (3, 39, 2), (3, 38, 3),
  (4, 43, 1), (4, 28, 2), (4, 44, 3), (4, 29, 4), (4, 30, 5), (4, 45, 6),
  (5, 13, 1), (5, 31, 2), (5, 46, 3), (5, 14, 4), (5, 47, 5), (5, 32, 6),
  (6, 25, 1), (6, 40, 2), (6, 27, 3), (6, 41, 4), (6, 26, 5),
  (7, 7, 1), (7, 9, 2), (7, 8, 3),
  (8, 19, 1), (8, 20, 2), (8, 21, 3);

-- ---------- Coloane noi în tabelele existente ----------

-- Țara fiecărui cont (ascultările reale se numără la țara lui).
-- Conturile existente primesc România; Bogdan, Germania (ca demo).
ALTER TABLE users ADD COLUMN IF NOT EXISTS tara_id INT UNSIGNED NULL AFTER rol_id;
UPDATE users
SET tara_id = CASE WHEN email = 'bogdan@cyberwave.local' THEN 2 ELSE 1 END
WHERE tara_id IS NULL;
ALTER TABLE users MODIFY tara_id INT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE users ADD CONSTRAINT fk_users_tara FOREIGN KEY IF NOT EXISTS (tara_id) REFERENCES tari (id);

-- Copia din coadă a unei piese din catalog (+ QUEUE): ascultările ei se
-- numără la piesa originală
ALTER TABLE piese ADD COLUMN IF NOT EXISTS catalog_id INT UNSIGNED NULL AFTER gen_id;
ALTER TABLE piese ADD CONSTRAINT fk_piese_catalog FOREIGN KEY IF NOT EXISTS (catalog_id)
  REFERENCES catalog (id) ON DELETE SET NULL;

-- ---------- Ascultătorii simulați (doar dacă nu există deja) ----------
-- 14 zile de ascultări, aceleași la fiecare generare: „numerele aleatoare”
-- vin din CRC32 al unui text fix, nu din RAND(), deci rezultatul e mereu identic.
-- Datele calendaristice sunt relative la momentul generării (@ref).
--
-- Pentru fiecare țară și zi, fiecare piesă primește o pondere:
--   popularitate
--   x 4 dacă e genul principal al țării, x 2 dacă e cel secundar
--   x 3 dacă artistul e din țara respectivă (hit local)
--   x EXP(tendinta x (6.5 - zile_in_urma) / 2): piesele cu tendință pozitivă
--     au tot mai multe ascultări spre prezent (urcă), cele negative coboară
-- apoi fiecare ascultare alege o piesă proporțional cu ponderea (ruletă).

SET @ref = NOW();

DROP TEMPORARY TABLE IF EXISTS tmp_pondere;
CREATE TEMPORARY TABLE tmp_pondere AS
SELECT tara_id, zi, catalog_id,
       SUM(w) OVER (PARTITION BY tara_id, zi ORDER BY catalog_id) - w AS cum_start,
       SUM(w) OVER (PARTITION BY tara_id, zi ORDER BY catalog_id) AS cum_end,
       SUM(w) OVER (PARTITION BY tara_id, zi) AS total
FROM (
  SELECT t.id AS tara_id, z.seq AS zi, c.id AS catalog_id,
         c.popularitate
         * CASE WHEN c.gen_id = t.gen_principal_id THEN 4
                WHEN c.gen_id = t.gen_secundar_id THEN 2 ELSE 1 END
         * CASE WHEN a.tara_id = t.id THEN 3 ELSE 1 END
         * EXP(c.tendinta * (6.5 - z.seq) / 2) AS w
  FROM tari t
  CROSS JOIN seq_0_to_13 z
  CROSS JOIN catalog c
  JOIN artisti a ON a.id = c.artist_id
) ponderi;

-- 15 ascultări pe zi pentru fiecare punct de pondere al țării (~19.700 în total)
DROP TEMPORARY TABLE IF EXISTS tmp_ascultatori;
CREATE TEMPORARY TABLE tmp_ascultatori AS
SELECT t.id AS tara_id, z.seq AS zi,
       (CRC32(CONCAT('piesa-', t.id, '-', z.seq, '-', s.seq)) % 1000000) / 1000000 AS r,
       (CRC32(CONCAT('ora-', t.id, '-', z.seq, '-', s.seq)) % 86400) AS secunda
FROM tari t
CROSS JOIN seq_0_to_13 z
JOIN seq_1_to_300 s ON s.seq <= t.pondere * 15;

INSERT INTO ascultari (catalog_id, tara_id, user_id, simulata, created_at)
SELECT p.catalog_id, l.tara_id, NULL, TRUE,
       @ref - INTERVAL l.zi DAY - INTERVAL l.secunda SECOND
FROM tmp_ascultatori l
JOIN tmp_pondere p
  ON p.tara_id = l.tara_id AND p.zi = l.zi
 AND l.r * p.total >= p.cum_start AND l.r * p.total < p.cum_end
WHERE NOT EXISTS (SELECT 1 FROM ascultari x WHERE x.simulata = TRUE);

-- Playlisturile publice: aceeași idee, de 2 ori pe zi pentru fiecare punct
-- de pondere (~2.600), după popularitate și gusturile țării
DROP TEMPORARY TABLE IF EXISTS tmp_pondere_pl;
CREATE TEMPORARY TABLE tmp_pondere_pl AS
SELECT tara_id, playlist_id,
       SUM(w) OVER (PARTITION BY tara_id ORDER BY playlist_id) - w AS cum_start,
       SUM(w) OVER (PARTITION BY tara_id ORDER BY playlist_id) AS cum_end,
       SUM(w) OVER (PARTITION BY tara_id) AS total
FROM (
  SELECT t.id AS tara_id, pl.id AS playlist_id,
         pl.popularitate
         * CASE WHEN pl.gen_id = t.gen_principal_id THEN 4
                WHEN pl.gen_id = t.gen_secundar_id THEN 2 ELSE 1 END AS w
  FROM tari t CROSS JOIN playlisturi_publice pl
) ponderi;

DROP TEMPORARY TABLE IF EXISTS tmp_ascultatori_pl;
CREATE TEMPORARY TABLE tmp_ascultatori_pl AS
SELECT t.id AS tara_id, z.seq AS zi,
       (CRC32(CONCAT('playlist-', t.id, '-', z.seq, '-', s.seq)) % 1000000) / 1000000 AS r,
       (CRC32(CONCAT('ora-pl-', t.id, '-', z.seq, '-', s.seq)) % 86400) AS secunda
FROM tari t
CROSS JOIN seq_0_to_13 z
JOIN seq_1_to_300 s ON s.seq <= t.pondere * 2;

INSERT INTO ascultari (playlist_id, tara_id, user_id, simulata, created_at)
SELECT p.playlist_id, l.tara_id, NULL, TRUE,
       @ref - INTERVAL l.zi DAY - INTERVAL l.secunda SECOND
FROM tmp_ascultatori_pl l
JOIN tmp_pondere_pl p
  ON p.tara_id = l.tara_id
 AND l.r * p.total >= p.cum_start AND l.r * p.total < p.cum_end
WHERE NOT EXISTS (SELECT 1 FROM ascultari x WHERE x.simulata = TRUE AND x.playlist_id IS NOT NULL);

DROP TEMPORARY TABLE IF EXISTS tmp_pondere, tmp_ascultatori, tmp_pondere_pl, tmp_ascultatori_pl;
