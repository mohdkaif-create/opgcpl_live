-- Where field staff were while doing live billing. Kept only as long as the retention setting says.
CREATE TABLE IF NOT EXISTS "FieldLocation" (
  "id"        TEXT PRIMARY KEY,
  "userId"    TEXT NOT NULL,
  "userEmail" TEXT NOT NULL,
  "lat"       DOUBLE PRECISION NOT NULL,
  "lng"       DOUBLE PRECISION NOT NULL,
  "accuracy"  DOUBLE PRECISION,
  "source"    TEXT NOT NULL DEFAULT 'PING',
  "schemeId"  TEXT,
  "note"      TEXT,
  "at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "FieldLocation_user_at_idx" ON "FieldLocation" ("userId", "at" DESC);
CREATE INDEX IF NOT EXISTS "FieldLocation_at_idx" ON "FieldLocation" ("at" DESC);

INSERT INTO "Permission" (id, module, action)
SELECT gen_random_uuid()::text, 'tracking', a
FROM unnest(ARRAY['view','create','edit','delete','approve','export','import']) AS a
WHERE NOT EXISTS (SELECT 1 FROM "Permission" p WHERE p.module = 'tracking' AND p.action = a);

-- Super Admin and Admin can see field staff from the start; everyone else is granted it by hand.
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r.id, p.id FROM "Role" r CROSS JOIN "Permission" p
WHERE p.module = 'tracking' AND r.name IN ('Super Admin', 'Admin')
  AND NOT EXISTS (SELECT 1 FROM "RolePermission" rp WHERE rp."roleId" = r.id AND rp."permissionId" = p.id);
