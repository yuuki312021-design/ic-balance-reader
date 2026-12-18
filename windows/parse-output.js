const STATUSES = ['no_reader', 'no_card', 'unsupported', 'failure'];
const ENTRY = /^(\d{4})(\d{2})(\d{2}),(fare|charge|purchase|other),(\d{1,5}),(x|-?\d{1,5})$/;
const OUTPUT = /^success:(\d{1,5})(?:\|([^|]*))?$/;

function parseEntry(text) {
  const match = ENTRY.exec(text);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (year < 2000 || year > 2127 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null;
  const balance = Number(match[5]);
  const delta = match[6] === 'x' ? null : Number(match[6]);
  if (balance > 65535 || (delta !== null && Math.abs(delta) > 65535)) return null;
  return {date: `${match[1]}-${match[2]}-${match[3]}`, kind: match[4], balance, delta};
}

// Strictly validates the PowerShell output. Anything unexpected becomes {status:'failure'}.
function parseReadOutput(stdout) {
  const value = typeof stdout === 'string' ? stdout.trim() : '';
  if (STATUSES.includes(value)) return {status: value};
  const match = OUTPUT.exec(value);
  if (!match) return {status: 'failure'};
  const balance = Number(match[1]);
  if (balance > 65535) return {status: 'failure'};
  if (match[2] === undefined) return {status: 'success', balance, history: null};
  const parts = match[2] === '' ? [] : match[2].split(';');
  if (parts.length > 20) return {status: 'failure'};
  const history = [];
  for (const part of parts) {
    const entry = parseEntry(part);
    if (!entry) return {status: 'failure'};
    history.push(entry);
  }
  return {status: 'success', balance, history};
}

module.exports = {parseReadOutput};
