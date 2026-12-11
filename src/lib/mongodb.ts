import mongoose from "mongoose";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache ?? {
  conn: null,
  promise: null,
};

global.mongooseCache = cached;

export async function connectToDatabase(): Promise<typeof mongoose> {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error(
      "MONGODB_URI is not defined. Please set MONGODB_URI in your .env.local file."
    );
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(mongoUri, {
        bufferCommands: false,
        serverSelectionTimeoutMS: 8000,
      })
      .then((mongooseInstance) => mongooseInstance);
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    if (error instanceof Error && error.message.includes("SSL alert number 80")) {
      throw new Error(
        "MongoDB Atlas ปฏิเสธการเชื่อมต่อ (SSL alert 80) — กรุณาไปที่ MongoDB Atlas > Network Access แล้วเพิ่ม IP ปัจจุบัน หรือเปิด Allow Access From Anywhere (0.0.0.0/0)"
      );
    }
    throw error;
  }

  return cached.conn;
}
