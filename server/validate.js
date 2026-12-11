// Small input checks shared by the routes.

// Returns the trimmed text, or null if it is missing, empty or too long.
function cleanText(value, maxLength) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  // Postgres cannot store the NUL character, so reject it here.
  if (!text || text.length > maxLength || text.includes('\0')) return null;
  return text;
}

// Turns an id from the URL into a number. Returns 0 (matches nothing) if invalid.
function toId(value) {
  return /^[1-9]\d{0,8}$/.test(value) ? Number(value) : 0;
}

module.exports = { cleanText, toId };
