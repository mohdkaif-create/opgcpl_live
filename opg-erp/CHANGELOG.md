# Changelog
## 2026-12-02 — the BOQ reads the department's own tender sheet

A real tender BOQ (an e-procurement "Item Rate BoQ", BoQ_Ver4.0) could not be uploaded at all.
It is legacy .xls, its header sits on row 11 under ten rows of tender preamble, and its rows come
in two levels. The whole thing had to be retyped. Checked against a real 178-row sheet: 135 items
and 22 section headings now load straight from the file as it came.

- `.xls` as well as `.xlsx` and `.csv` — a department sends what the portal gave it, and asking
  them to re-save first is friction we can take on ourselves.
- The header is found wherever it sits, by looking for "Sl. No." / "Item Description" /
  "Quantity"; everything above is ignored, as is the 1-2-3-4 column-number row beneath it and the
  "Total in Figures" rows at the end.
- **Two-level numbering is kept.** "5" is a heading with no quantity, "5.01" an item under it.
  Headings are not stored as items — nothing un-measurable gets into the BOQ — but their wording
  becomes the item's Section and `parentSrNo` keeps the numbering intact.
- New on a BOQ item: **Item Code / Make** and **Under Sl. No.** Category is no longer a list of
  seven of our own invention; it is the tender's own section wording, trimmed to its opening
  clause so the list stays readable.
- Units are folded by meaning, not by spelling: one sheet used No./Nos./no/nos, RM/R.M/Rm and
  cum/Cum/m³ — 24 spellings for 12 units. Unrecognised units are kept exactly as written, and any
  unit new to the master is added, so the dropdowns match the BOQ.
- A row number already in the scheme is **skipped, never overwritten** — re-uploading a corrected
  sheet must not silently change a rate that measurements have already been billed at. The result
  line says how many loaded, how many were headings, and how many were left alone.
- The sample download for the BOQ is now an .xlsx in the tender's own shape, with a heading row
  and items under it, rather than a flat CSV.

## 2026-12-01 — fresh installs could not sign in (my bug)

Yesterday I added the Client role through a migration so that installs which already existed
would get it. The seed also creates every default role, so on a **fresh** database the seed
reached "Client", hit the unique name the migration had just inserted, and died partway —
after the roles and the chart of accounts, but **before the administrator**. The install looked
finished and then rejected the only login it had. Same mistake as the ledger-account one
earlier: a migration inserts a row, the seed creates it again.

- The seed now upserts roles instead of creating them, and tops up any permissions the role is
  missing rather than assuming it has none. Checked on an empty database: 1 user, 10 roles,
  336 permissions, 30 ledger accounts, and the login reaches the dashboard.
- New: `npm run db:admin` — creates the administrator, or resets the password of an existing
  one. Safe to run any number of times, on an empty database or a live one; it touches nothing
  else. There was no way back in if the admin password was lost or the seed did not finish.
  `npm run db:admin -- someone@firm.in "A Strong Pass 123"` sets a different one.

## 2026-11-30 (fix) — every screen back in English

I had written the new screens' labels and messages in Hinglish, matching how we talk rather than
how the software is written. That was mine to get right and I got it wrong: the rest of the app
is in English and a product should not change language halfway through. Reverted across 18
files, with nothing else touched.

- Menu: "Survey Baaki Hai" → **Pending Surveys**.
- Pending surveys, the survey record popup, the override box, the camera's accuracy line, the
  GPS field, the RFP vendor portal and its WhatsApp message, the rate comparison, the accept
  bar, work orders, the measurement PO picker and the admin accuracy setting — all English.
- Checked by loading all seven new screens and scanning the rendered text: no Hinglish left.

The vendor-facing portal and the WhatsApp message are English too. If local suppliers would
read Hindi more easily, say so and I will switch just those two — that is a call for you to
make, not for me to make quietly.

## 2026-11-30 (late) — the shutter waits for a good fix

- The live camera now shows how good the GPS fix is, live, while the camera is open: a coloured
  dot and "Accuracy ±8 m — theek hai", or "±50 m (chahiye ±10 m)" when it is not good enough.
- **The shutter stays locked until the fix is ±10 m or better.** The button reads "GPS ka
  intezaar…" and says what to do about it. A photo tagged to ±50 m can sit on the wrong street,
  and a wrong location on a record is worse than none, because it reads as evidence.
- The same lock holds inside the Android app, where the camera is opened by the app itself.
- The GPS location field (the one with the Capture button) also reports its accuracy now, in
  green under 10 m, amber to 30 m, red beyond that with a line telling the surveyor to retake it
  under open sky. It does not block: that field is typed by hand when it has to be.
- The threshold is an admin setting — Admin → Automation & Policy → Photos, default 10 m.
  **Setting it to 0 takes the lock off**, which is the escape hatch if a site turns out to have
  no sky view and work stalls. Accepts 0 to 500.

Checked at two accuracies in a real browser: at ±50 m the button is disabled and explains
itself; at ±8 m it reads "Take photo" and the line turns green.

## 2026-11-30 (evening) — survey popup, override, pending list, Client role

**Survey records open in a popup**
- Clicking an SRN no longer leaves the page. The record opens over the list, which keeps its
  filters, its page and its scroll — the thing that matters when someone is working through
  hundreds of rows. It shows the survey, what the consumer master says (with the reading
  flagged in red when it is below the master's last reading), the photo with its live-or-
  uploaded line, the GPS, and the override history. Escape or a click outside closes it;
  "Poora page" is still there for printing and deep links.

**A meter is surveyed once per campaign — but it can be overridden**
- A repeat survey used to be saved and flagged as a duplicate, which left somebody to decide
  about it later. It is now refused outright, naming the SRN and the surveyor standing in the
  way. The only way past is a deliberate override with a written reason: the new record stands
  and the earlier one is marked superseded, keeping the old reading readable without letting it
  count twice. Same rule on area surveys, on phone + address.
- The rule is its own function so it can be tested; five tests cover refusal, the missing
  reason, a good override, no collision, and a superseded record no longer blocking.

**Survey Baaki Hai**
- A new screen under Survey: who in this campaign is still to be surveyed. A consumer drops off
  it the moment a survey is saved against them, and the counts show total, done and remaining.
  A superseded record does not count as done.

**Client role**
- A sixth role: the client's own window. Progress, measurements, BOQ, bills and reports to look
  at and export; nothing to change, and no sight of what OPG pays its own contractors, of staff,
  of stock or of the books. Added by migration, so installs that already exist get it too.
- Many users can hold the same role — that was already true and needed no change.

## 2026-11-30 (later) — RFP to RA bill: the whole procurement chain

**The two rates (the important one)**
- A contractor was being billed at the BOQ rate — the rate the DEPARTMENT pays OPG. There was
  nowhere in the system to record what OPG had actually agreed to pay the contractor, so every
  sub-contracted job showed zero margin in the books. A measurement now carries `poId` and
  `poRate` beside the BOQ item, the contractor RA bill uses the PO rate, and the department bill
  keeps using the BOQ rate. Entries taken before a PO was linked have no poRate and fall back to
  the BOQ rate, so no bill already raised changes.

**RFP and the vendor portal**
- RFP is a document type of its own: the same lines as a quotation, with the rate column empty.
- Each invited party gets its own 32-character token and a WhatsApp button that opens wa.me with
  the message and that party's link. A bare ten-digit mobile gets 91 in front of it.
- The party opens the link with no sign-in, fills a rate against each item, and submits. A second
  submission is a new revision, never an overwrite — the whole negotiation stays readable after
  the order is cut. Withdrawing a link kills that token at once and leaves the others alone.

**Comparison and the order**
- Every party's latest rate side by side, cheapest marked on each line and on the total, with the
  full revision trail underneath. Accepting one closes the RFP, marks the rest declined, and cuts
  the purchase order at that party's own rates. A party typed by hand gets a supplier record made
  for it rather than blocking the order.

**Work orders**
- Issued off a purchase order (or on their own), numbered per financial year, printable, with
  status from issued through to complete.

**Measurement**
- A measurement can name the PO it was done under. The contractor's rate fills itself when a PO
  line matches the BOQ item by name; where it does not, the field stays open to type.

**What still posts nothing**
- RFP, purchase order and work order touch no ledger account: they are commitments, not
  transactions. Money starts where it always did — at the purchase bill on the way out, and at
  the department bill on the way in.

**Checked end to end**
- RFP raised, two parties invited, both quoted from a signed-out browser, one revised down,
  comparison picked the cheapest, PO cut at the negotiated rate, work order issued and printed,
  measurement saved against the PO, RA bill raised: the PO-linked line billed at the agreed rate
  and the older lines at their BOQ rate, journal balanced. Six new tests; 38 pass.

## 2026-11-30 — geotagging that is actually stored

- The live camera showed the coordinates and said "Location … is stored with it", but nothing
  was ever submitted or saved. The line was untrue. The fix is now read at the moment the
  shutter is pressed (the position is watched while the camera is open, so it is current),
  sent with the photo, and written against the file: latitude, longitude, accuracy in metres
  and the capture time.
- An uploaded file is recorded as UPLOAD with no location, and never acquires one. A file
  picked off a disk says nothing about where the work was done, so claiming otherwise would be
  worse than saying nothing. Malformed or out-of-range coordinates are discarded the same way.
- Under every stored photo a line now says which it was: a live photo with its coordinates
  (linked to the map) and accuracy, a live photo the phone could give no fix for, or an
  uploaded file with no location. Added to the survey record and the measurement book.
- Only the live-camera fields pass a location: meter survey, area survey, measurement book,
  fittings, meter reading and the two HSC installation photos. ID proofs, bill images, expense
  attachments and the APK are untouched.
- Three tests cover it: a live fix is stored, an upload stores nothing, and bad coordinates are
  rejected.
- No new APK is needed — this is all server side. In the app over plain http the phone gives no
  fix, so the photo saves and the line says plainly that it has no location.

## 2026-11-28 — phone layout, Teams rename, camera in the app

**Phone layout**
- The pages carried no viewport tag, so a phone rendered them at ~980px and zoomed out — every
  screen looked shrunken in the Android app. Added; this is the single biggest change here.
- Below 860px the menu is a drawer over the page: it starts shut, the Menu button opens it, and
  tapping a link closes it instead of leaving it covering the screen.
- Number tiles sit two abreast and text panels one per row; forms, drawers and dialogs go full
  width; inputs render at 16px so iOS stops zooming the page in when one is tapped; buttons are
  at least 38px tall. Checked at 390x844 on six screens — no sideways scroll on any of them.

**Labour**
- "Labour & Gangs" is now "Labour & Teams"; the column, the field label and the three options
  follow. The database column stays `gang`, and a migration brings saved rows across.

**Photos**
- The live photo could not open the camera over a plain http LAN address, because no browser
  hands over getUserMedia outside https. Inside the Android app it now opens the phone camera
  directly through a capture field, at full resolution. On a desktop browser over http the
  message says plainly that https is needed, rather than blaming the camera.

**Printing**
- Every print button called window.print(), which an Android WebView ignores without a word —
  so bills, measurement books and invoices could not be printed from the app at all. The app now
  exposes the phone's own print dialog and the page uses it when it is running inside the app.

**Android app (1.3)**
- The error page names the address it tried, so a wrong address can be read off the screen.
- The server form has a Clear button, selects its contents on tap, and refuses two addresses
  pasted together or an address with spaces.
- The signing key was being regenerated on every build because it sat in the wiped output
  folder, so each APK refused to install over the last. It now lives outside it.

**Demo seed**
- Loading the demo data aborted on the ledger accounts the migrations already insert. Upserted.

## 0.1.0
Initial full release: all modules, RBAC, audit, double-entry accounts, imports, exports, billing cron, utilities and operations.

## 2026-11-26 — client notebook review

**Everywhere**
- Data Entry / Data View sections in the sidebar collapse; the section you are in stays open.
- Back button on every inner screen.
- Mandatory fields marked `*`; auto-filled fields are grey with a dashed border.

**Measurement**
- Single entry: start/stop node in one row with a Swap button, Reset form, and only the dimensions the unit needs (RMT → L + N, SQM → L + W + N, CUM → all, Nos → N).
- Bulk grid: Swap on each row plus "Swap all nodes"; node, L/W/D/N, unit and quantity centred.
- MB Records: View button, entered-by email, remarks column; search covers contractor, remarks and stop node.
- MB record: RA bill panel with the bill image, and a comment thread.
- RA bill: upload a scan of the signed bill — it shows on every MB record in that bill.
- Abstract MB: ID column; executed quantity coloured (red over BOQ, blue complete, green balance, grey not started).

**Masters**
- Sample CSV on every master, an Upload page of its own, and bulk delete with tick boxes.
- BOQ master: Total amount column (quantity × rate).
- Distribution Design: Dia (mm) field, with a Pipe diameter master list.

**HSC**
- Install: application search by app no., name, mobile or ID proof; meter number typed; every product available in the fittings table with a note column.
- Apply: digits-only mobile; connection block removed; ID proof is now a pick list of 1–2 proofs (Water bill, Aadhaar, Voter, Rent agreement, Electricity, Ration) and Aadhaar + Voter cannot be chosen together.
- Installed: Gender, Zone, Pipe ID, Nodes and ID proof columns; search covers every field; export dialog can share the link by email.

**Dhandera**
- DDRA added as a complaint source.
- Consumer code fills from the last 7 digits of the meter number.
- Pending tab (open + assigned + in progress + escalated).
- An SMS to the complainant is queued on registration — see Utilities → SMS Outbox.

**Map**
- Fittings Map Location now shows a real street map (OpenStreetMap, no API key), with the schematic plot as a fallback for sites with no internet.

## 2026-11-26 (later) — client notebook, round 2

**Measurement**
- A duplicate MB (same scheme, pipe, nodes, item and MB date) can no longer be saved at all — the "save anyway" override is gone.

**HSC**
- Installer signature removed from the installation form.
- Consumer signature is automatic: installing straight after the application reuses the signature already given there; installing later takes a fresh one on site. Either can be overridden with one click.

**Meter survey / live reading**
- Type the last 4 digits of a meter number and press "Find details" — if only one meter matches, that consumer opens straight away.

**Dhandera**
- Renamed to DDRA Complaint Register.
- QR code to print, download or forward. The consumer scans it, types their meter number, and name and address fill themselves. No sign-in.
- "Text the link" — the office sends the same form by SMS to a consumer's mobile.
- House closed / no access: a tentative reading cannot be recorded and no bill is raised for that visit.

**Photos and location (software-wide)**
- New Admin → Photo & Location Policy: live camera only / live or upload / no photo at all, plus geotagging on or off, plus per-role exceptions.
- Every photo field in the software obeys it — measurement, fittings, HSC, meter survey and live billing.

## 2026-11-26 (later still) — job costing and accounts automation

**Job costing** — new page, Site Operations → Job Costing
- One screen per job: work done, total cost, margin and % complete.
- Where the money went: material consumed, contractor RA bills, site expenses, total, margin.
- Work progress: BOQ value, executed and approved, measured but awaiting approval, balance still to do, billed to department, outstanding.
- Material, line by line: purchased, received, consumed, still in hand, and the value of each — over-consumed lines in red.
- Nothing is stored separately. Every figure is read live from BOQ, measurement, purchase orders, stock movements, RA bills, expenses and department bills, so it cannot drift.

**Purchase-order rate flows through**
- Any stock move saved without a rate now takes the purchase-order rate for that item — the job's own PO first, then the latest PO anywhere, and only then the item's purchase price.
- So material issued to a site is costed at what it was actually bought for, with nobody typing a rate.

**Accounts automation**
- An RA bill raised from approved measurement posts to the ledger the moment it is created: measurement → RA bill → books, one step.
- Admin → Automation & Policy has the switch. Turn it off and bills wait as drafts for a manual post, as before.
- Department bills and receipts post straight away either way, as they already did.

## 2026-11-26 — field staff location (live billing)

- New **Site Operations → Field Staff Location**: a street map with each person's latest position,
  how long ago they reported, and what they were doing. Pick a person for their trail, or a date for a past day.
- Positions come from the staff member's own browser while a live-billing page (reading or collection) is open.
  Never in the background, never when the page is closed, and never when they refuse location access.
- **Off by default.** An admin turns it on at Admin → Automation & Policy, and sets how often a position is
  reported (1–60 minutes) and how long positions are kept (deleted automatically after that).
- With it on, the staff member's own screen says in plain words that their location is shared with the office.
- New permission module **Field staff location** (`tracking`). Super Admin and Admin have it; anyone else is
  granted it by hand at Admin → Roles & Permissions. Without it the page is refused and the menu item is hidden.

## 2026-11-28 — Google Maps

- Maps can now run on **Google Maps** instead of OpenStreetMap. Admin → Automation & Policy → Maps:
  choose the provider, paste the Google Maps API key, and pick roadmap / satellite / hybrid / terrain.
- Both map screens use it — Fittings Map Location and Field Staff Location.
- Safe by default: saving Google without a key is refused, and if a key ever fails the map says so
  and the system keeps working on OpenStreetMap rather than showing a blank grey box.

## 2026-11-28 — live photo is now actually enforced

- "Live camera only" used to be a file input carrying `capture="environment"`. That attribute is only a
  hint: phones open the camera, but desktop browsers ignore it and the file manager opened as usual,
  so a saved photo could still be uploaded while the screen said live-only.
- Live-only mode now opens the **real camera in the page** (getUserMedia), shows the view, and captures
  a frame to a JPEG. There is no file picker on screen at all, so no saved file can be chosen.
- Retake is one click. With geotagging on, the position is shown under the camera before the shot.
- No camera, or camera access refused → a plain message and a retry button, rather than a silent fall back
  to the file manager.
- Live-or-upload is unchanged in spirit: the camera shows first, and the Upload tab switches to a file picker.

## 2026-11-28 — Android app

- **android/opg-erp-1.0.apk — built and signed, ready to install.** Built with Debian's own Android
  tools (aapt, dalvik-exchange, zipalign, apksigner), no Android Studio and no Gradle; `android/build.sh`
  rebuilds it in one command.
- On first run the app asks for the ERP server address and remembers it, so the same APK works for
  testing and for the live server. Menu → Change server moves it later.
- New **android/** folder: the Android source that wraps the live ERP in a WebView.
  Because the screens come from the website, **every change made in the ERP is in the app the next
  time it is opened** — no new APK, nothing for staff to reinstall.
- The shell grants camera permission for the live meter photo, location permission for field staff
  tracking, the file picker when the photo policy allows uploads, downloads, hardware back, pull to
  refresh, and a plain offline screen.
- New **Admin → Android App**: upload a built APK with a version and notes.
- New public **/download** page with the APK and step-by-step install instructions — no sign-in, since
  staff install before they can log in.
- APK uploads go through a route handler rather than a server action, and that route is left out of the
  middleware matcher: both cap request bodies well below the size of an APK.
