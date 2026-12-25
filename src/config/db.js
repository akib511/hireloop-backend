
import { MongoClient } from "mongodb";
import "dotenv/config";

const uri =
  process.env.MONGODB_URI ||
  `mongodb://${encodeURIComponent(process.env.MONGODB_USER)}:${encodeURIComponent(process.env.MONGODB_PASS)}@ac-xbq99wb-shard-00-00.exnfvgb.mongodb.net:27017,ac-xbq99wb-shard-00-01.exnfvgb.mongodb.net:27017,ac-xbq99wb-shard-00-02.exnfvgb.mongodb.net:27017/?ssl=true&replicaSet=atlas-p0qrbv-shard-0&authSource=admin`;

const client = new MongoClient(uri);

export let database;
export let users;
export let jobs;
export let applications;
export let payments;
export let savedJobs;
export let notifications;

export async function connectDB() {
  try {
    await client.connect();

    database = client.db("hireloop");

    users = database.collection("user");
    jobs = database.collection("jobs");
    applications = database.collection("applications");
    payments = database.collection("payments");
    savedJobs = database.collection("savedJobs");
    notifications = database.collection("notifications");

    // Approve old jobs that don't have a status
    await jobs.updateMany(
      { status: { $exists: false } },
      {
        $set: {
          status: "approved",
        },
      }
    );

    console.log("MongoDB connected successfully!");

    return database;
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    throw error;
  }
}