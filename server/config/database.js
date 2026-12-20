const mongoose = require('mongoose');
require("dotenv").config();
const { dbPoolSize } = require("./limits");

exports.connect = () => {
    mongoose.connect(process.env.MONGODB_URL, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
        maxPoolSize: dbPoolSize,
        // Fail quickly when the database is unreachable instead of hanging for 30s
        serverSelectionTimeoutMS: 5000,
    })
    .then(() => console.log("DB Connection Successful"))
    .catch(  (error) => {
        console.log("DB Connection Issues");
        console.error(error);
        process.exit(1);
    } );
};