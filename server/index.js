require("dotenv").config();
const express = require("express");
const app = express();

const userRoutes = require("./routes/User");
const profileRoutes = require("./routes/Profile");
const paymentRoutes = require("./routes/Payments");
const courseRoutes = require("./routes/Course");
const contactRoutes = require("./routes/Contact");
const healthRoutes = require("./routes/Health");

const database = require("./config/database");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const {cloudinaryConnect } = require("./config/cloudinary");
const fileUpload = require("express-fileupload");
const { trustProxyHops } = require("./config/limits");
const { loadShedding } = require("./middlewares/loadShedding");
const { apiLimiter } = require("./middlewares/rateLimiters");
const { setupGracefulShutdown } = require("./utils/gracefulShutdown");

const PORT = process.env.PORT || 4000;

//database connect
database.connect();
//middlewares
app.set("trust proxy", trustProxyHops);
app.use(cors());
// Health checks must answer even when the server is busy
app.use(healthRoutes);
// Turn away excess traffic before doing any work for it
app.use(loadShedding);
app.use(apiLimiter);
app.use(express.json());
app.use(cookieParser());

app.use(
	fileUpload({
		useTempFiles:true,
		tempFileDir:"/tmp",
	})
)
//cloudinary connection
cloudinaryConnect();

//routes
app.use("/api/v1/auth", userRoutes);
app.use("/api/v1/profile", profileRoutes);
app.use("/api/v1/course", courseRoutes);
app.use("/api/v1/payment", paymentRoutes);
app.use("/api/v1/contact", contactRoutes);


//def route	

app.get("/", (req, res) => {
	return res.json({
		success:true,
		message:'Your server is up and running....'
	});
});

const server = app.listen(PORT, () => {
	console.log(`App is running at ${PORT}`)
})
setupGracefulShutdown(server);

