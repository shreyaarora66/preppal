const { rateLimit } = require("express-rate-limit");
const { requestsPerMinutePerIp } = require("../config/limits");

const MINUTE = 60 * 1000;

const createLimiter = (options) =>
  rateLimit({
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many requests. Please try again later.",
    },
    ...options,
  });

// Render (which sets RENDER=true) puts Cloudflare and its own load balancers in front
// of the app, so req.ip may be a proxy shared by many visitors. Read the headers instead.
// Elsewhere, req.ip is right once TRUST_PROXY_HOPS matches the host.
const byVisitor = (req) => {
  if (process.env.RENDER !== "true") return req.ip;
  const firstForwarded = req.get("x-forwarded-for")?.split(",")[0].trim();
  return req.get("cf-connecting-ip") || firstForwarded || req.ip;
};

// Limits by account rather than IP, so students on one network don't block each other
const byEmail = (req) => `email:${String(req.body?.email ?? "").trim().toLowerCase()}`;

exports.apiLimiter = createLimiter({
  windowMs: MINUTE,
  limit: requestsPerMinutePerIp,
  keyGenerator: byVisitor,
});

// Only failed logins count
exports.loginLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  keyGenerator: byEmail,
  skipSuccessfulRequests: true,
});

// Protects inboxes and the email provider's daily quota
exports.emailCodeLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 5,
  keyGenerator: byEmail,
});

// Stops someone guessing the 6-digit OTP
exports.signupLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  keyGenerator: byEmail,
});

exports.contactLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 30,
  keyGenerator: byVisitor,
});
