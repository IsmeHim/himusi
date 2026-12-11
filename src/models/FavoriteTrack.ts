import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Stores ONLY metadata for favorite tracks.
 * Direct audio stream URLs are intentionally NEVER persisted because they expire.
 */
const FavoriteTrackSchema = new Schema(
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
  },
  {
    timestamps: true,
  }
);

export type FavoriteTrackModelType = InferSchemaType<typeof FavoriteTrackSchema>;

export const FavoriteTrack: Model<FavoriteTrackModelType> =
  mongoose.models.FavoriteTrack ||
  mongoose.model<FavoriteTrackModelType>("FavoriteTrack", FavoriteTrackSchema);
