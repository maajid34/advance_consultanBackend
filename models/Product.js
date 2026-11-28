import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, maxlength: 120 },
    description: { type: String, trim: true, required: true, maxlength: 5000 },
    images: { type: [String], default: [] },
    websiteUrl: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator(value) {
          if (!value) return true;
          try {
            const url = new URL(value);
            return ["https:", "http:"].includes(url.protocol) && Boolean(url.hostname);
          } catch {
            return false;
          }
        },
        message: "Enter a valid HTTP or HTTPS URL.",
      },
    },
    status: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
    },
  },
  { timestamps: true, optimisticConcurrency: true }
);

export default mongoose.model("Product", productSchema);
