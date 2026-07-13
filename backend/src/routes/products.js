import express from "express";
import { body, param, query, validationResult } from "express-validator";
import { getPool } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";
import { uploadProductImage } from "../middleware/upload.js";
import { cleanText } from "../utils/sanitize.js";

export const productsRouter = express.Router();

const productValidation = [
  body("name").isLength({ min: 2, max: 180 }),
  body("price").isFloat({ min: 0 }),
  body("description").isLength({ min: 5, max: 5000 }),
  body("category").isLength({ min: 2, max: 100 }),
  body("stock").isInt({ min: 0 })
];

function handleValidation(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ message: "Invalid product data", errors: errors.array() });
    return false;
  }
  return true;
}

productsRouter.get(
  "/",
  query("search").optional().isLength({ max: 120 }),
  query("category").optional().isLength({ max: 100 }),
  async (req, res, next) => {
    try {
      const pool = getPool();
      const search = cleanText(req.query.search);
      const category = cleanText(req.query.category);
      const clauses = [];
      const values = [];

      if (search) {
        clauses.push("(name LIKE ? OR description LIKE ? OR category LIKE ?)");
        values.push(`%${search}%`, `%${search}%`, `%${search}%`);
      }
      if (category) {
        clauses.push("category = ?");
        values.push(category);
      }

      const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
      const [rows] = await pool.query(`SELECT * FROM products ${where} ORDER BY created_at DESC`, values);
      res.json(rows);
    } catch (error) {
      next(error);
    }
  }
);

productsRouter.get("/categories", async (_req, res, next) => {
  try {
    const [rows] = await getPool().query("SELECT DISTINCT category FROM products ORDER BY category ASC");
    res.json(rows.map((row) => row.category));
  } catch (error) {
    next(error);
  }
});

productsRouter.get("/:id", param("id").isInt({ min: 1 }), async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;
    const [rows] = await getPool().query("SELECT * FROM products WHERE id = ?", [req.params.id]);
    if (!rows.length) {
      return res.status(404).json({ message: "Product not found" });
    }
    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

productsRouter.post("/", requireAdmin, uploadProductImage, productValidation, async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;
    const product = {
      name: cleanText(req.body.name),
      price: Number(req.body.price),
      description: cleanText(req.body.description),
      category: cleanText(req.body.category),
      stock: Number(req.body.stock),
      image_url: req.file ? `/uploads/${req.file.filename}` : null
    };

    const [result] = await getPool().query(
      "INSERT INTO products (name, price, description, category, stock, image_url) VALUES (?, ?, ?, ?, ?, ?)",
      [product.name, product.price, product.description, product.category, product.stock, product.image_url]
    );
    res.status(201).json({ id: result.insertId, ...product });
  } catch (error) {
    next(error);
  }
});

productsRouter.put("/:id", requireAdmin, param("id").isInt({ min: 1 }), uploadProductImage, productValidation, async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;
    const product = {
      name: cleanText(req.body.name),
      price: Number(req.body.price),
      description: cleanText(req.body.description),
      category: cleanText(req.body.category),
      stock: Number(req.body.stock)
    };

    const imageSql = req.file ? ", image_url = ?" : "";
    const values = [product.name, product.price, product.description, product.category, product.stock];
    if (req.file) values.push(`/uploads/${req.file.filename}`);
    values.push(req.params.id);

    await getPool().query(
      `UPDATE products SET name = ?, price = ?, description = ?, category = ?, stock = ?${imageSql} WHERE id = ?`,
      values
    );
    res.json({ message: "Product updated" });
  } catch (error) {
    next(error);
  }
});

productsRouter.delete("/:id", requireAdmin, param("id").isInt({ min: 1 }), async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;
    await getPool().query("DELETE FROM products WHERE id = ?", [req.params.id]);
    res.json({ message: "Product deleted" });
  } catch (error) {
    next(error);
  }
});
