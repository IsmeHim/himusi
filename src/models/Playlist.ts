import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Embedded track metadata sub-schema.
 * Only videoId, title, author, thumbnail, and duration are persisted.
 */
const PlaylistTrackSubSchema = new Schema(
  {
    videoId: {
      type: String,
      required: true,
      trim: true,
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
  { _id: false }
);

const PlaylistSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 200,
    },
    coverColor: {
      type: String,
      trim: true,
      default: "peach",
    },
    tracks: {
      type: [PlaylistTrackSubSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

export type PlaylistModelType = InferSchemaType<typeof PlaylistSchema>;

export const Playlist: Model<PlaylistModelType> =
  mongoose.models.Playlist ||
  mongoose.model<PlaylistModelType>("Playlist", PlaylistSchema);
