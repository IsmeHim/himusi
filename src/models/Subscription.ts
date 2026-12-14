import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const SubscriptionSchema = new Schema(
  {
    channelId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    avatar: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true }
);

export type SubscriptionModelType = InferSchemaType<typeof SubscriptionSchema>;

export const Subscription: Model<SubscriptionModelType> =
  mongoose.models.Subscription ||
  mongoose.model<SubscriptionModelType>("Subscription", SubscriptionSchema);
