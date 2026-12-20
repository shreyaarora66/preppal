const { maxInFlight } = require("../config/limits");

let inFlight = 0;

// When the server is full, answer 503 at once instead of making everyone wait
exports.loadShedding = (req, res, next) => {
  if (inFlight >= maxInFlight) {
    return res.status(503).set("Retry-After", "2").json({
      success: false,
      message: "The server is busy. Please try again in a few seconds.",
    });
  }
  inFlight++;
  // "close" fires once, whether the response finished or the visitor left
  res.once("close", () => inFlight--);
  next();
};
