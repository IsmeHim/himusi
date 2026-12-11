import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const AppSettingSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    value: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

export type AppSettingModelType = InferSchemaType<typeof AppSettingSchema>;

export const AppSetting: Model<AppSettingModelType> =
  mongoose.models.AppSetting ||
  mongoose.model<AppSettingModelType>("AppSetting", AppSettingSchema);
