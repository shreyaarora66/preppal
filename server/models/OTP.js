const mongoose = require("mongoose");
const mailSender = require("../utils/mailSender");
const emailTemplate = require("../mail/templates/emailVerificationTemplate");
const OTPSchema = new mongoose.Schema({
	email: {
		type: String,
		required: true,
	},
	otp: {
		type: String,
		required: true,
	},
	createdAt: {
		type: Date,
		default: Date.now,
		expires: 60 * 5, // The document will be automatically deleted after 5 minutes of its creation time
	},
});

OTPSchema.index({ email: 1, createdAt: -1 });
OTPSchema.index({ otp: 1 });

// Queue the verification email when a new OTP is created
OTPSchema.pre("save", function (next) {
	if (this.isNew) {
		mailSender(this.email, "Verification Email", emailTemplate(this.otp));
	}
	next();
});

const OTP = mongoose.model("OTP", OTPSchema);

module.exports = OTP;