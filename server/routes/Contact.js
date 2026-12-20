const express = require("express")
const router = express.Router()
const { contactLimiter } = require("../middlewares/rateLimiters")
const { contactUsController } = require("../controllers/ContactUs")

router.post("/contact-us", contactLimiter, contactUsController)

module.exports = router