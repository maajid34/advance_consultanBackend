import express from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import { protect, adminOnly } from "../middleware/Auth.js";
import { upload, uploadToR2 } from "../middleware/uploadR2.js";

const router = express.Router();
const adminAccess = [protect, adminOnly];
const productImages = upload.array("images", 12);
const writableFields = ["name", "description", "websiteUrl", "status"];

const handle = (action) => async (req, res, next) => {
  try {
    await action(req, res);
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    if (error.name === "VersionError" || error.name === "DocumentNotFoundError") {
      return res.status(409).json({ message: "Product changed. Reload before saving." });
    }
    next(error);
  }
};

router.param("id", (req, res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ message: "Invalid product ID." });
  }
  next();
});

router.get("/", handle(async (_req, res) => {
  const products = await Product.find({ status: "published" })
    .select("name description images websiteUrl")
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  res.json(products);
}));

router.get("/admin", ...adminAccess, handle(async (_req, res) => {
  const products = await Product.find().sort({ createdAt: -1, _id: -1 }).lean();
  res.json(products);
}));

async function saveProduct(req, res, product, statusCode) {
  for (const field of writableFields) {
    if (Object.hasOwn(req.body ?? {}, field)) {
      if (typeof req.body[field] !== "string") {
        return res.status(400).json({ message: `${field} must be text.` });
      }
      product[field] = req.body[field];
    }
  }

  await product.validate();

  const files = req.files ?? [];
  if (files.reduce((total, file) => total + file.size, 0) > 18 * 1024 * 1024) {
    return res.status(400).json({ message: "Images must total 18 MB or less." });
  }

  if (product.status === "published" && files.length === 0 && product.images.length === 0) {
    return res.status(400).json({ message: "Add at least one image before publishing." });
  }

  if (files.length > 0) {
    const uploadedImages = [];
    for (const file of files) {
      uploadedImages.push(await uploadToR2(file));
    }
    product.images = uploadedImages;
  }

  await product.save();
  res.status(statusCode).json(product);
}

router.post("/", ...adminAccess, productImages, handle(async (req, res) => {
  await saveProduct(req, res, new Product(), 201);
}));

router.put("/:id", ...adminAccess, productImages, handle(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) return res.status(404).json({ message: "Product not found." });
  await saveProduct(req, res, product, 200);
}));

router.delete("/:id", ...adminAccess, handle(async (req, res) => {
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) return res.status(404).json({ message: "Product not found." });
  res.status(204).end();
}));

export default router;
