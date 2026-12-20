const mongoose = require("mongoose");
const { mailQueue } = require("./mailSender");
const { shutdownTimeoutMs } = require("../config/limits");

let shuttingDown = false;
exports.isShuttingDown = () => shuttingDown;

// On deploy or restart: stop taking requests, finish current ones, send queued emails
exports.setupGracefulShutdown = (server) => {
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down`);
    // Last resort, after both waits below have had their full time
    setTimeout(() => process.exit(1), 2 * shutdownTimeoutMs + 2000).unref();

    await new Promise((resolve) => {
      server.close(resolve);
      setTimeout(resolve, shutdownTimeoutMs).unref();
    });
    await mailQueue.drain(shutdownTimeoutMs);
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
};
