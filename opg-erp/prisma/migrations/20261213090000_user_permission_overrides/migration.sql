-- Person-wise access on top of the role (allow = add, deny = remove)
CREATE TABLE IF NOT EXISTS "UserPermission" (
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "allow" BOOLEAN NOT NULL,
    CONSTRAINT "UserPermission_pkey" PRIMARY KEY ("userId","key")
);
DO $$ BEGIN
  ALTER TABLE "UserPermission" ADD CONSTRAINT "UserPermission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
