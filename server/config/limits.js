// Every load-management setting in one place. Override with environment variables.
const number = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

module.exports = {
  // Requests handled at once before new ones get a 503
  maxInFlight: number("MAX_IN_FLIGHT", 100),
  // Proxies between the visitor and this server; needed to see real visitor IPs
  trustProxyHops: number("TRUST_PROXY_HOPS", 1),
  // MongoDB connections per server process
  dbPoolSize: number("DB_POOL_SIZE", 50),
  // Kept high because a whole campus can share one IP address
  requestsPerMinutePerIp: number("RATE_LIMIT_PER_MINUTE", 1200),
  shutdownTimeoutMs: number("SHUTDOWN_TIMEOUT_MS", 10000),
};
