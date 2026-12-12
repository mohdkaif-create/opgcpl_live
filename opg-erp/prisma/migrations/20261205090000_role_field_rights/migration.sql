-- Site Engineers carry out the field survey; Data Entry Operators load the BOQ.
-- Grants the missing rights to the roles as already seeded. Rights an administrator
-- removed on purpose later can be removed again at Admin -> Roles & Permissions.
INSERT INTO "Permission" ("id", "module", "action")
SELECT gen_random_uuid()::text, v.m, v.a FROM (VALUES ('survey','view'),('survey','create'),('boq','view'),('boq','create'),('boq','edit'),('boq','import')) AS v(m, a)
ON CONFLICT ("module", "action") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id" FROM "Role" r JOIN "Permission" p ON
  (r."name" = 'Site Engineer' AND p."module" = 'survey' AND p."action" IN ('view','create'))
  OR (r."name" = 'Data Entry Operator' AND p."module" = 'boq' AND p."action" IN ('view','create','edit','import'))
ON CONFLICT DO NOTHING;
