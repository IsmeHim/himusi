import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Tracks recently played and most-played songs in MongoDB.
 * Only stores track metadata (never direct audio URLs).
 */
const PlayHistorySchema = new Schema(
  {
    videoId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    author: {
      type: String,
      required: true,
      trim: true,
    },
    thumbnail: {
      type: String,
      required: true,
      trim: true,
    },
    duration: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    playCount: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    lastPlayedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

export type PlayHistoryModelType = InferSchemaType<typeof PlayHistorySchema>;

export const PlayHistory: Model<PlayHistoryModelType> =
  mongoose.models.PlayHistory ||
  mongoose.model<PlayHistoryModelType>("PlayHistory", PlayHistorySchema);
