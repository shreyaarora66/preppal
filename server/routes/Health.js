const express = require("express")
const mongoose = require("mongoose")
const { isShuttingDown } = require("../utils/gracefulShutdown")
const router = express.Router()

// Is the process alive?
router.get("/health", (req, res) => res.json({ status: "ok" }))

// Can it serve traffic? Point the host's health check or load balancer here
router.get("/ready", (req, res) => {
  const ready = mongoose.connection.readyState === 1 && !isShuttingDown()
  res.status(ready ? 200 : 503).json({ status: ready ? "ready" : "not ready" })
})

module.exports = router
