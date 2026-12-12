# Who does what

Every person gets exactly one **role**. The role decides which menus, screens and buttons they see, and the server checks it again on every action — hiding a button is never the only protection. A user can also be tied to **specific schemes**, in which case they see only those schemes' data everywhere in the system.

Roles and their permissions are not fixed in code: an administrator edits them at **Admin → Roles / Access**. What follows is how the nine roles ship by default.

## At a glance

| Role | Owns | A typical day |
| --- | --- | --- |
| Super Admin | The whole system, including utilities and backups | Rarely used — kept for the owner / IT |
| Admin | Day-to-day administration of everything except utilities | Adds users and schemes, fixes wrong entries, watches the audit log |
| Project Manager | A scheme's field work and approvals | Approves measurement, RA bills, HSC and complaints; watches progress and reports |
| Site Engineer | Measurement at site | Enters MB, fittings and material; submits for approval; files the daily report |
| Accountant | Money | Invoices, purchases, payments, expenses, cash and bank, GST, payroll, reports |
| Store Keeper | A godown | Receives and issues material, keeps stock correct |
| Surveyor | Field survey and meter readings | Household survey, meter reading, instant bill and receipt in the field |
| Data Entry Operator | Typing backlog | Enters consumers, parties, BOQ, old records; approves nothing |
| Viewer / Auditor | Nothing — reads everything | Checks records, exports reports |

## Role by role

### Super Admin
Full access, including **Utilities** (data audit, Gantt, backup, SSL) which no other role has. Keep one account only, with the owner or the IT person. Used for backups, restoring data and emergencies.

### Admin
Everything except Utilities. Creates users, assigns roles and schemes, resets passwords (the user is forced to set a new one at next login), creates schemes and masters, cancels wrong documents, reads the audit log. This is the account the office in-charge uses.

### Project Manager
The scheme owner. **Approves** measurement entries, RA contractor bills, HSC applications and escalated complaints. Sees accounts in read-only, so he can watch cost without being able to change the books. Normally tied to his own scheme(s).
Screens: Measurement, BOQ, Survey, HSC, Dhandera, Operations → Approvals, Reports, Gantt.

### Site Engineer
Enters what was built. Measurement book entries with dimensions, pipes and nodes, photographs; fittings; material consumption; the daily progress report. He can create and edit his own entries **but cannot approve them** — that is the Project Manager's job, and once approved the entry locks.
Screens: Measurement, BOQ (read), DPR, Inventory (read).

### Accountant
Runs the books. Sales and purchase invoices, quotations and challans, counter sale, payments in and out, expenses, cash and bank transfers, cheques, party ledgers, GST, staff salary. Corrections are made by cancelling and re-entering — the system reverses the ledger instead of overwriting it.
Screens: Accounts (all), Reports, Staff / payroll.

### Store Keeper
Looks after one godown. Records material received, issued to a site and returned, and keeps stock figures right. Reads measurement to see what the site is consuming. Cannot touch accounts or rates.
Screens: Inventory, Items and Godowns, Measurement (read).

### Surveyor
Works in the field. Household and area survey with photographs, meter readings, and — where live billing is on — the instant bill and payment receipt. Duplicate surveys are flagged automatically.
Screens: Survey, Dhandera → Reading / Collect, HSC (create).

### Data Entry Operator
Typing the backlog: consumers, parties, items, BOQ, old measurement and old bills, and bulk import from Excel. Creates and edits, **approves nothing**, and sees no personal data of staff.

### Viewer / Auditor
Read-only on every module, plus report export. For the client's auditor, a consultant or the department.

## Who enters, who approves

| Area | Entered by | Approved by | Read by |
| --- | --- | --- | --- |
| Measurement (MB), fittings, material | Site Engineer, Data Entry | Project Manager | Accountant, Auditor |
| BOQ & design | Admin, Data Entry | Project Manager | Site Engineer, Store Keeper |
| RA contractor bill | Project Manager | Project Manager (posts to ledger) | Accountant |
| Survey | Surveyor | Project Manager | Admin |
| HSC application | Surveyor, Data Entry | Project Manager | Accountant |
| Meter reading & water bill | Surveyor | — (system bills from the tariff) | Accountant, Project Manager |
| Collection / receipt | Surveyor, Accountant | — | Project Manager |
| Complaints | Any field user | Project Manager (escalations) | Admin |
| Invoices, payments, expenses | Accountant | — (cancellation = reversal) | Project Manager, Auditor |
| Stock movement | Store Keeper | — | Site Engineer, Accountant |
| Attendance & salary | Admin, Accountant | Project Manager | — |
| Users, roles, schemes | Admin | — | — |
| Backup, data audit, SSL | Super Admin | — | — |

## Setting up a new installation — in order

1. **Super Admin** signs in with the password from installation and sets a new one (the system forces this).
2. **Accounts → Settings** — business name, address, GSTIN, PAN, bank details, invoice terms. Nothing prints correctly until this is filled.
3. **Admin → Schemes** — add each scheme with its work order, agreement value and zones. Switch on *live billing* only for schemes that bill consumers (e.g. Dhandera).
4. **Dhandera → Tariff** — slab rates, fixed charge, minimum charge, billing day. Until this is entered, no water bill can be raised; the reading screen says so.
5. **Masters** — items and godowns, parties (customers, suppliers, sub-contractors) with opening balances, BOQ and design per scheme. Bulk import from Excel is available for the long lists.
6. **Opening balances** — cash and bank, party balances, consumer arrears, opening stock, so the ledger starts from the real position.
7. **Admin → Users** — create one account per person, pick the role from this document, and tie field users to their own scheme. Each gets a temporary password and must change it at first login.
8. **Admin → Roles / Access** — adjust any permission the client wants different, then train the team.

## Changing what a role can do

**Admin → Roles / Access** shows a grid of module × action (view, create, edit, delete, approve, export, import). Tick or untick and save; it applies to those users from their next request. Scheme-wise limits are set per user at **Admin → Users**. Every change is written to the audit log with the name of who made it.
