import type { Collection } from "mongodb";
import { Trail, TrailReport, type StatusUpdate, type Trail as TrailType } from "@twr/shared";

export class ReportRepository {
  constructor(private readonly collection: Collection) {}
  async create(report: unknown): Promise<void> {
    const validated = TrailReport.parse(report);
    await this.collection.insertOne(validated);
  }
  async get(id: string) {
    const doc = await this.collection.findOne({ id });
    return doc ? TrailReport.parse(doc) : null;
  }
  async updateProgress(id: string, update: StatusUpdate): Promise<boolean> {
    const set: Record<string, unknown> = { status: update.status };
    for (const [key, value] of Object.entries(update.raw ?? {})) set[`raw.${key}`] = value;
    for (const [key, value] of Object.entries(update.timings ?? {})) set[`timings.${key}`] = value;
    // Mongo's default Collection<Document> typing treats arbitrary fields as non-arrays.
    // The report schema guarantees audit is an array, so append with Mongo's $each form.
    const result = await this.collection.updateOne({ id }, { $set: set, $push: { audit: { $each: [update.audit] } } as never });
    return result.matchedCount > 0;
  }
  async save(report: unknown): Promise<void> {
    const validated = TrailReport.parse(report);
    if (validated.status !== "awaiting_validation") throw new Error("Saved reports must be awaiting validation.");
    const { id, ...fields } = validated;
    const result = await this.collection.updateOne({ id }, { $set: fields });
    if (!result.matchedCount) throw new Error(`Report ${id} does not exist.`);
  }
}

export class TrailRepository {
  constructor(private readonly collection: Collection) {}
  async list(): Promise<TrailType[]> {
    const rows = await this.collection.find({}).sort({ name: 1 }).toArray();
    return rows.map((row) => Trail.parse(row));
  }
}
