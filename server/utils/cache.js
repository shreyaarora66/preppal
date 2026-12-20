// Small in-process cache for public, read-heavy endpoints.
// Holds the serialized JSON so a cache hit skips both MongoDB and JSON.stringify.
// Each server process has its own copy; the TTL bounds how stale another process can be.
const TTL_MS = 60 * 1000;
const entries = new Map();

// Returns the JSON string for `key`, running `load` only when needed.
// Concurrent callers share one load. A null result or an error is not cached.
exports.cachedJson = (key, load) => {
  const hit = entries.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.json;

  const entry = { expiresAt: Date.now() + TTL_MS };
  const forget = () => {
    if (entries.get(key) === entry) entries.delete(key);
  };
  entry.json = load().then(
    (value) => {
      if (value === null) {
        forget();
        return null;
      }
      return JSON.stringify(value);
    },
    (error) => {
      forget();
      throw error;
    }
  );
  entries.set(key, entry);
  return entry.json;
};

// Call after any write that changes courses, categories or reviews.
exports.clearCache = () => entries.clear();
