/** Which screen each window belongs on. Kept apart from Electron so it can be tested. */

/** The church screens, leftmost first: everything except the one the booth is on. */
function churchDisplays(displays, boothId) {
  return displays.filter((d) => d.id !== boothId).sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
}

/**
 * front  -> the first church screen
 * notes  -> the second, or none if there is only one
 * pastor -> the last one that isn't already the front, or none
 * "none" opens as a small window beside the booth, never on top of the front screen.
 */
function displayFor(view, displays, boothId, taken = {}) {
  const others = churchDisplays(displays, boothId);
  if (view === 'front') return others[0] ?? null;
  const free = others.slice(1).filter((d) => !Object.values(taken).includes(d.id));
  if (free.length === 0) return null;
  return view === 'pastor' ? free[free.length - 1] : free[0];
}

const VIEWS = ['front', 'notes', 'pastor'];
/** Which screen a link opens, or null when it isn't one of ours. */
function viewOf(url, home) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.origin !== home || u.pathname !== '/present/screen') return null;
  const v = u.searchParams.get('view');
  return VIEWS.includes(v) ? v : 'front';
}

module.exports = { churchDisplays, displayFor, viewOf };
