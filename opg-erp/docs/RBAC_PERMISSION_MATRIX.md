# RBAC matrix
Modules: dashboard, measurement, boq, survey, hsc, dhandera, billing, accounts, inventory, staff, reports, admin, utilities, operations.
Actions: view, create, edit, delete, approve, export, import.
Default roles: Super Admin (all), Admin (all except utilities), Project Manager (approvals across field modules, view accounts), Site Engineer, Store Keeper (inventory), Data Entry Operator, Viewer / Auditor (view all + report export). The authoritative defaults are in `src/lib/rbac.ts`; admins edit them at **Admin → Roles / Access** (applies at the user's next request). Users can additionally be limited to specific schemes.
Special: RA billing and MB approval need `measurement:approve`; backup download needs `utilities:export`; password reset by admin forces a change at next login.
