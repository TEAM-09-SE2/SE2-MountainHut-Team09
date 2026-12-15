//MH-24: each alert is shown once per browser. The ids of the alerts already shown are kept in
//localStorage, one list per staff member, so a reload, another page or another tab does not
//show them again. Nothing is saved in the database.
const KEY_PREFIX = "mountainhut.hikeAlerts.seen.";

//Used when the browser blocks localStorage: the alerts are then shown once per page load
const memoryFallback = new Map();

export const seenAlertsKey = (userId) => `${KEY_PREFIX}${userId}`;

export const readSeenAlertIds = (userId) => {
  const key = seenAlertsKey(userId);
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "[]");
    return new Set(Array.isArray(stored) ? stored.filter(Number.isInteger) : []);
  } catch {
    return new Set(memoryFallback.get(key) ?? []);
  }
};

const writeSeenAlertIds = (userId, ids) => {
  const key = seenAlertsKey(userId);
  const list = [...ids];
  memoryFallback.set(key, list);
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    //Storage blocked or full: the memory copy is used
  }
};

export const markAlertSeen = (userId, alertId) => {
  const ids = readSeenAlertIds(userId);
  if (ids.has(alertId)) return;
  ids.add(alertId);
  writeSeenAlertIds(userId, ids);
};

/**
 * Forgets the ids that can no longer come back, so the list does not grow forever.
 * An alert leaves the API answer for good: a missing alert when a newer one of the same hike
 * exists or the hike is completed, a return alert after 24 hours. Alert ids grow over time, so an
 * id above the highest one of `currentIds` is kept: another tab may have just shown an alert
 * newer than this answer. With an empty answer nothing is forgotten.
 */
export const forgetOldAlerts = (userId, currentIds) => {
  if (currentIds.length === 0) return;
  const current = new Set(currentIds);
  const newest = Math.max(...currentIds);
  const ids = readSeenAlertIds(userId);
  const kept = [...ids].filter((id) => current.has(id) || id > newest);
  if (kept.length !== ids.size) writeSeenAlertIds(userId, kept);
};
