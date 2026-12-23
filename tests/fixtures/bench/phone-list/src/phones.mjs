// '(11) 98888-1234' -> { number: '+5511988881234', kind: 'mobile' }, or null if it is not a phone with area code.
export function parsePhone(text) {
  if (!/^[\d\s().+-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, '');
  // Only a number too long to be area code and number has the country code: 55 is also an area code.
  const local = digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
  if (/^[1-9]\d9\d{8}$/.test(local)) return { number: `+55${local}`, kind: 'mobile' };
  if (/^[1-9]\d{9}$/.test(local)) return { number: `+55${local}`, kind: 'landline' };
  return null;
}

// Several phones typed in one line, separated by / or comma.
export const splitPhones = (text) => text.split(/[/,]/).map((part) => part.trim()).filter(Boolean);
