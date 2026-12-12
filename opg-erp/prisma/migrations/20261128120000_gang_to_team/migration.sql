-- "Gang" is now called "Team" everywhere in the screens. Rows already saved hold the old
-- text, so bring them along; the column name stays `gang` so no code or index changes.
UPDATE "Staff" SET "gang" = REPLACE("gang", 'Gang ', 'Team ') WHERE "gang" LIKE 'Gang %';
