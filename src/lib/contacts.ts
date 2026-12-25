interface Picked { name?: string[]; tel?: string[] }
interface ContactsManager { select(props: string[], o?: { multiple?: boolean }): Promise<Picked[]> }
const manager = () => (navigator as Navigator & { contacts?: ContactsManager }).contacts;

/** Only Chrome on Android offers this, and only on a secure page. */
export const canPickContact = () => typeof navigator !== "undefined" && "contacts" in navigator && typeof manager()?.select === "function";

/** Indian mobile number from however it was saved: +91, 0 in front, spaces or dashes. */
export function mobile(raw: string): string | null {
  if (/^\s*0\d{2,4}[\s-]/.test(raw)) return null; // A landline with its city code, such as 0674 2301234.
  const d = raw.replace(/\D/g, "");
  const ten = d.length === 10 ? d : d.length === 11 && d.startsWith("0") ? d.slice(1) : d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 13 && d.startsWith("091") ? d.slice(3) : "";
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}

/** Null if the person closed the list without choosing. */
export async function pickContact(): Promise<{ name: string; phone: string | null } | null> {
  const [p] = (await manager()!.select(["name", "tel"], { multiple: false })) ?? [];
  if (!p) return null;
  return { name: (p.name?.find((n) => n.trim()) ?? "").trim().slice(0, 80), phone: (p.tel ?? []).map(mobile).find(Boolean) ?? null };
}
