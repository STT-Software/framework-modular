/** Formats E.164 phone numbers cleanly for display (e.g. `+573001234567` → `+57 300 123 4567`). */
export function formatPhoneDisplay(phone: string | null | undefined): string | null {
  const cleaned = phone?.trim();
  if (!cleaned) return null;

  const knownCountry = cleaned.match(/^(\+(?:1|34|51|52|54|56|57))(\d{3})(\d{3})(\d{3,4})$/);
  if (knownCountry) {
    return `${knownCountry[1]} ${knownCountry[2]} ${knownCountry[3]} ${knownCountry[4]}`;
  }

  const generic = cleaned.match(/^(\+\d{1,3}?)(\d{3})(\d{3})(\d{4})$/);
  if (generic) {
    return `${generic[1]} ${generic[2]} ${generic[3]} ${generic[4]}`;
  }

  return cleaned;
}

/** Produces a concise browser + OS label from `navigator.userAgent` (e.g. `Edge en Windows`). */
export function parseBrowserDevice(userAgent: string): string {
  const ua = userAgent || "";

  let browser = "Navegador web";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";

  let os = "";
  if (/Windows/i.test(ua)) os = "Windows";
  else if (/Macintosh|Mac OS X/i.test(ua)) os = "macOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return os ? `${browser} en ${os}` : browser;
}
