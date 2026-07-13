import express from "express";
import { body, param, validationResult } from "express-validator";
import { getPool } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";
import { sendOrderEmail } from "../utils/mailer.js";
import { cleanText } from "../utils/sanitize.js";

export const ordersRouter = express.Router();

ordersRouter.post(
  "/",
  body("product_id").isInt({ min: 1 }),
  body("quantity").isInt({ min: 1, max: 99 }),
  body("customer_name").isLength({ min: 2, max: 140 }),
  body("customer_email").isEmail().isLength({ max: 180 }),
  body("customer_phone").isLength({ min: 6, max: 40 }),
  body("shipping_address").isLength({ min: 8, max: 1000 }),
  body("notes").optional({ nullable: true }).isLength({ max: 1000 }),
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: "Invalid order data", errors: errors.array() });
    }

    const pool = getPool();
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();
      const [products] = await connection.query("SELECT * FROM products WHERE id = ? FOR UPDATE", [req.body.product_id]);
      if (!products.length) {
        await connection.rollback();
        return res.status(404).json({ message: "Product not found" });
      }

      const product = products[0];
      const quantity = Number(req.body.quantity);
      if (product.stock < quantity) {
        await connection.rollback();
        return res.status(409).json({ message: "Not enough stock available" });
      }

      const totalAmount = Number(product.price) * quantity;
      const order = {
        product_id: product.id,
        product_name: product.name,
        quantity,
        customer_name: cleanText(req.body.customer_name),
        customer_email: cleanText(req.body.customer_email),
        customer_phone: cleanText(req.body.customer_phone),
        shipping_address: cleanText(req.body.shipping_address),
        notes: cleanText(req.body.notes),
        total_amount: totalAmount
      };

      const [result] = await connection.query(
        `INSERT INTO orders
          (product_id, product_name, quantity, customer_name, customer_email, customer_phone, shipping_address, notes, total_amount)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          order.product_id,
          order.product_name,
          order.quantity,
          order.customer_name,
          order.customer_email,
          order.customer_phone,
          order.shipping_address,
          order.notes,
          order.total_amount
        ]
      );
      await connection.query("UPDATE products SET stock = stock - ? WHERE id = ?", [quantity, product.id]);
      await connection.commit();

      const savedOrder = { id: result.insertId, ...order };
      sendOrderEmail(savedOrder).catch((error) => console.error("Order email failed:", error.message));
      res.status(201).json({ message: "Order placed successfully", order: savedOrder });
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  }
);

ordersRouter.get("/", requireAdmin, async (_req, res, next) => {
  try {
    const [rows] = await getPool().query("SELECT * FROM orders ORDER BY created_at DESC");
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

ordersRouter.patch(
  "/:id/status",
  requireAdmin,
  param("id").isInt({ min: 1 }),
  body("status").isIn(["new", "processing", "completed", "cancelled"]),
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: "Invalid status" });
    }

    try {
      await getPool().query("UPDATE orders SET status = ? WHERE id = ?", [req.body.status, req.params.id]);
      res.json({ message: "Order status updated" });
    } catch (error) {
      next(error);
    }
  }
);
