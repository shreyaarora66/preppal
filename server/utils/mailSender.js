const axios = require("axios");
const JobQueue = require("./jobQueue");

const mailQueue = new JobQueue();

const sendNow = async (email, title, body) => {
  try {
    await axios.post(
      "https://api.sendgrid.com/v3/mail/send",
      {
        personalizations: [{ to: [{ email: email }] }],
        from: { email: "shreyaarora4531@gmail.com", name: "PrepPal" },
        subject: title,
        content: [{ type: "text/html", value: body }],
      },
      {
        timeout: 10000,
        headers: {
          Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
          "Content-Type": "application/json",
        },
      }
    );
  } catch (error) {
    const status = error.response?.status;
    console.log("Mail error:", error.message, JSON.stringify(error.response?.data));
    // A bad key or address fails every time; only retry temporary problems
    error.retryable = !status || status === 429 || status >= 500;
    throw error;
  }
};

// Queues the email and returns at once: true if queued, false if the queue is full
const mailSender = (email, title, body) => {
  const queued = mailQueue.add(() => sendNow(email, title, body));
  if (!queued) console.error("Mail queue is full, dropped email:", title);
  return queued;
};

module.exports = mailSender;
module.exports.mailQueue = mailQueue;
