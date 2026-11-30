const clean = raw => (raw || '').replace(/[\s\-().]/g, '');

export function isValidKePhone(raw) {
  return /^(?:\+?254|0)?[17]\d{8}$/.test(clean(raw));
}

export function toWhatsappNumber(raw) {
  if (!isValidKePhone(raw)) return null;
  let s = clean(raw).replace(/^\+/, '');
  if (s.startsWith('254')) s = s.slice(3);
  else if (s.startsWith('0')) s = s.slice(1);
  return s.length === 9 ? `254${s}` : null;
}
