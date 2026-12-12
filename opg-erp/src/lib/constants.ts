/** Shared option lists (UI + validation). Configurable lists live in Settings; these are the defaults. */
export const COMPLAINT_TYPES = ["No water supply", "Low pressure", "Pipe leakage", "Meter not working", "Meter damaged", "Wrong bill / billing dispute", "New connection request", "Disconnection request", "Water quality", "Other"];
export const COMPLAINT_SOURCES = ["Walk-in", "Phone", "Field staff", "WhatsApp", "Email"];
export const READING_EXCEPTIONS = ["None", "Reading lower (meter change / rollover)", "No access", "House closed", "Meter damaged", "Estimated"];
export const PAYMENT_MODES = ["Cash", "UPI", "Card", "Cheque", "Bank transfer"];
export const WATER_PAYMENT_HEADS = ["Water bill", "Advance bill", "Recovery", "New connection", "Disconnection"];
export const maskPhone = (p: string | null | undefined, show: boolean) => (!p ? "" : show ? p : p.slice(0, 2) + "XXXXXX" + p.slice(-2));
