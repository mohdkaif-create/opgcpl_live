/** Every editable drop-down in the app. Values live in the Lookup table and are maintained at Admin → Masters. */
export const LISTS = {
  PIPE_DIA: { label: "Pipe diameter", where: "Measurement & BOQ", defaults: ["63 mm", "75 mm", "90 mm", "110 mm", "125 mm", "140 mm", "160 mm", "200 mm", "250 mm", "300 mm"] },
  WORK_CATEGORY: { label: "Work categories", where: "Measurement & BOQ", defaults: ["Excavation", "Pipe Laying", "HSC", "Water Meter", "Road Reinstatement", "Chamber & Valve", "Testing"] },
  CONTRACTOR_CATEGORY: { label: "Contractor categories", where: "Contractor master", defaults: ["Pipe laying", "Civil", "Electrical", "Departmental", "Labour supply"] },
  EXPENSE_CATEGORY: { label: "Expense heads", where: "Accounts → Expenses", defaults: ["Fuel", "Site expenses", "Rent", "Electricity", "Machinery hire", "Repairs & maintenance", "Travel", "Office", "Telephone & internet", "Professional fees", "Labour welfare", "Other"] },
  PAYMENT_MODE: { label: "Payment modes", where: "Receipts, payments, expenses", defaults: ["Cash", "UPI", "Card", "Cheque", "Bank transfer"] },
  COMPLAINT_TYPE: { label: "Complaint types", where: "Dhandera → Complaints", defaults: ["No water supply", "Low pressure", "Pipe leakage", "Meter not working", "Meter damaged", "Wrong bill / billing dispute", "New connection request", "Disconnection request", "Water quality", "Other"] },
  COMPLAINT_SOURCE: { label: "Complaint sources", where: "Dhandera → Complaints", defaults: ["DDRA", "Walk-in", "Phone", "Field staff", "WhatsApp", "Email"] },
  COMPLAINT_PRIORITY: { label: "Complaint priority", where: "Dhandera → Complaints", defaults: ["Normal", "High", "Urgent"] },
  READING_EXCEPTION: { label: "Reading exceptions", where: "Dhandera → Live reading", defaults: ["None", "Reading lower (meter change / rollover)", "No access", "House closed", "Meter damaged", "Estimated"] },
  WATER_PAYMENT_HEAD: { label: "Water payment heads", where: "Dhandera → Collection", defaults: ["Water bill", "Advance bill", "Recovery", "New connection", "Disconnection"] },
  CONSUMER_CATEGORY: { label: "Consumer categories", where: "Consumer master", defaults: ["Domestic", "Commercial", "Institutional"] },
  CONNECTION_SIZE: { label: "Connection sizes", where: "Consumer, HSC", defaults: ["15 mm", "20 mm", "25 mm", "32 mm"] },
  METER_CONDITION: { label: "Meter conditions", where: "Survey", defaults: ["OK", "Broken", "Glass broken", "Leaking", "Meter missing", "House closed", "Stuck / not moving"] },
  PROPERTY_TYPE: { label: "Property types", where: "Survey", defaults: ["Residential", "Commercial", "Mixed", "Institutional", "Vacant plot"] },
  ITEM_CATEGORY: { label: "Item categories", where: "Items / inventory", defaults: ["Pipes", "Fittings", "Meters", "Valves", "Civil", "Services", "Other"] },
  PARTY_CATEGORY: { label: "Party categories", where: "Parties", defaults: ["Government client", "Sub-contractor", "Material supplier", "Local vendor", "Water consumers", "Other"] },
  DEDUCTION_HEAD: { label: "Deduction / withheld heads", where: "Department bills", defaults: ["Income Tax TDS", "Labour Cess Tax", "GST TDS", "Security", "Performance Security", "Royalty", "Penalty", "Permanent Deduction (PD)", "Advance from Department", "Withheld — Testing", "Withheld — Commissioning", "Withheld — Handover", "Withheld — Insurance", "Withheld — Non Performance", "Withheld — AE Recommendation", "Withheld — No Fund", "Withheld — DMF", "Withheld — Time Extension", "Withheld — Variation", "Withheld — BG Recovery", "Withheld — Other", "Suspense Amount"] },
  BILL_CATEGORY: { label: "Bill categories", where: "Department bills", defaults: ["CIVIL", "ELECTRICAL", "SUPPLY", "O&M", "OTHER"] },
  STATE: { label: "States", where: "Department bills, parties", defaults: ["Uttar Pradesh", "Punjab", "Uttarakhand", "Delhi", "Haryana", "Rajasthan", "Madhya Pradesh", "Bihar"] },
  UNIT: { label: "Units of measure", where: "Items, BOQ", defaults: ["PCS", "MTR", "BAG", "KGS", "SQM", "CUM", "NOS", "LTR", "BOX",
    // The spellings government tender BOQs use. Kept alongside the stock ones so an imported
    // BOQ does not have to be rewritten to match us.
    "No.", "m", "m²", "m³", "RM", "Qtl", "MT", "Job", "Set", "Km", "LS", "Day", "Month", "Each", "Pair", "Quintal"] },
} as const;

