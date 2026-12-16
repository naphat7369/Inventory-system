// A recipient must be a single mailbox, never a list of SMTP addresses.
export function pdfEmail(value) {
  if (typeof value !== 'string') return '';
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@,;<>:"\\()]+@[^\s@,;<>:"\\()]+\.[^\s@,;<>:"\\()]+$/.test(email) ? email : '';
}
