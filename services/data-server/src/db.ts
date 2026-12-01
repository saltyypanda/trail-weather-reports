import { readFile } from "node:fs/promises";
import path from "node:path";
import { MongoClient, type Db } from "mongodb";
import { Trail } from "@twr/shared";

export async function connectDatabase(url = process.env.MONGO_URL ?? "mongodb://localhost:27017/trail-weather"): Promise<{ client: MongoClient; db: Db }> {
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 10_000 });
  await client.connect();
  const db = client.db();
  await db.collection("reports").createIndex({ id: 1 }, { unique: true });
  await db.collection("trails").createIndex({ id: 1 }, { unique: true });
  if (await db.collection("trails").estimatedDocumentCount() === 0) {
    const seedPath = process.env.TRAILS_SEED_PATH ?? path.resolve(process.cwd(), "seed/trails.json");
    const seeds = Trail.array().parse(JSON.parse(await readFile(seedPath, "utf8")));
    if (seeds.length) await db.collection("trails").insertMany(seeds);
  }
  return { client, db };
}
