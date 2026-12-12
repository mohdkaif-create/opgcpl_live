-- RA bill numbers came out as "RA-/2026-27/0001": the series prefix already
-- carries the slash, so the trailing hyphen was redundant. Correct the stored
-- prefix on installs that have already issued bills; numbers on bills already
-- printed are left exactly as they were.
UPDATE "NumberSeries" SET "prefix" = REPLACE("prefix", 'RA-/', 'RA/')
WHERE "key" LIKE 'RABILL%' AND "prefix" LIKE 'RA-/%';
