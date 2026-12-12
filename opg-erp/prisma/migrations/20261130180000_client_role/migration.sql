-- The Client role is new, and roles are only created at install. Existing installs get it here,
-- with the same permissions DEFAULT_ROLES gives it: the work and what it was billed at, nothing
-- about what OPG pays its own contractors, and nothing it can change.
INSERT INTO "Role" ("id", "name", "description", "isSystem", "updatedAt")
SELECT gen_random_uuid(), 'Client',
       'The client''s own window: progress, measurements and bills to look at, nothing to change.',
       false, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "Role" WHERE "name" = 'Client');

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON (p."module", p."action") IN (
  ('dashboard','view'),
  ('measurement','view'), ('measurement','export'),
  ('boq','view'),
  ('billing','view'), ('billing','export'),
  ('reports','view'), ('reports','export'),
  ('dhandera','view'),
  ('hsc','view')
)
WHERE r."name" = 'Client'
ON CONFLICT DO NOTHING;
