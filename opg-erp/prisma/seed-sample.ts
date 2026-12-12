/* Adds a small set of sample masters to a database that is already in use, so the screens have
   something to show: 2 godowns, 3 customers, 4 suppliers, 1 contractor, 8 items with opening stock,
   and a complete sample scheme (zones, BOQ with categories, design pipes, consumers, survey campaign,
   staff, a notice). Schemes that have no BOQ / design master yet get a few sample rows too, so the
   measurement form has categories and pipe IDs to pick from.

   npm run db:sample

   Only adds. Nothing is changed or deleted, and running it twice adds nothing the second time —
   a godown, party, contractor or item whose name/code is already there is left as it is.
   Phone numbers are placeholders (90000 0000x); put real ones in before sending a WhatsApp RFP. */
import "dotenv/config";
import { db } from "../src/lib/db";
import { loadSampleData } from "../src/server/sample-data";

loadSampleData()
  .then((added) => console.log(added ? `Sample data added: ${added} new record(s). Everything is marked "(Sample)" or coded S-/SMP- so it is easy to spot.` : "Sample data is already there — nothing added."))
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => db.$disconnect());
