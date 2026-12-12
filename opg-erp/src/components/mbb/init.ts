/** Turn a saved party / item into the string values the popups edit. */
type Rec = Record<string, unknown>;
const s = (x: unknown) => (x == null ? "" : String(x));

export function partyInit(p: Rec): Record<string, string> {
  const ob = Number(p.openingBalance ?? 0);
  const keys = ["name", "type", "category", "phone", "email", "gstin", "pan", "state", "billingAddress", "shippingAddress", "creditDays", "creditLimit", "contactPerson", "bankAccountNo", "ifsc", "upi"];
  return { ...Object.fromEntries(keys.map((k) => [k, s(p[k])])), openingBalance: ob ? String(Math.abs(ob)) : "", balanceSide: ob < 0 ? "PAY" : "COLLECT" };
}

export function itemInit(i: Rec): Record<string, string> {
  const keys = ["kind", "name", "code", "category", "unit", "hsn", "salePrice", "purchasePrice", "mrp", "lowStockAlert", "defaultGodownId", "description"];
  return { ...Object.fromEntries(keys.map((k) => [k, s(i[k])])), gstRate: String(Number(i.gstRate ?? 0)), saleTax: "WITHOUT", purchaseTax: "WITHOUT" };
}
