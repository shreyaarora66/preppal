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

// Limits by account rather than IP, so students on one network don't block each other
const byEmail = (req) => `email:${String(req.body?.email ?? "").trim().toLowerCase()}`;

exports.apiLimiter = createLimiter({ windowMs: MINUTE, limit: requestsPerMinutePerIp });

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

exports.contactLimiter = createLimiter({ windowMs: 15 * MINUTE, limit: 30 });
