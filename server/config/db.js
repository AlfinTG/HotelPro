const mongoose = require('mongoose');

/**
 * Connect Mongoose to MongoDB using MONGO_URI from the environment.
 * Never logs the connection string or credentials.
 */
async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) {
    throw new Error('MONGO_URI is not set. Check your .env file.');
  }
  const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  console.log(`[DB] MongoDB connected: ${conn.connection.host} / ${conn.connection.name}`);
  return conn;
}

module.exports = connectDB;
