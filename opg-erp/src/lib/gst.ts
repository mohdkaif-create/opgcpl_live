/** GSTIN helpers that work offline: format, checksum, state code and PAN. */

export const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand",
  "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim",
  "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya",
  "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh",
  "24": "Gujarat", "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa",
  "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman and Nicobar Islands",
  "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh", "97": "Other Territory",
};

/** Party state dropdown: nearby states first (as before), then every other state/UT. */
const NEAR = ["Uttar Pradesh", "Uttarakhand", "Delhi", "Haryana", "Rajasthan", "Punjab", "Himachal Pradesh", "Bihar", "Madhya Pradesh"];
export const STATE_OPTIONS: string[] = [...NEAR, ...Object.values(GST_STATES).filter((s) => !NEAR.includes(s)).sort()];

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const FORMAT = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

function checkChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = CHARS.indexOf(first14[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36];
}

export type GstinInfo = { ok: true; gstin: string; state: string | null; stateCode: string; pan: string } | { ok: false; error: string };

export function parseGstin(raw: string): GstinInfo {
  const g = (raw || "").toUpperCase().replace(/\s/g, "");
  if (g.length !== 15) return { ok: false, error: "GSTIN must be 15 characters" };
  if (!FORMAT.test(g)) return { ok: false, error: "GSTIN format is not valid (e.g. 09AAACH7409R1ZZ)" };
  if (checkChar(g.slice(0, 14)) !== g[14]) return { ok: false, error: "GSTIN check digit does not match — please re-check the number" };
  const code = g.slice(0, 2);
  return { ok: true, gstin: g, stateCode: code, state: GST_STATES[code] ?? null, pan: g.slice(2, 12) };
}
