import express from "express";
import jwt from "jsonwebtoken";
import { body, validationResult } from "express-validator";
import { config } from "../config.js";

export const authRouter = express.Router();

authRouter.post(
  "/login",
  body("email").isEmail(),
  body("password").isLength({ min: 1 }),
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: "Valid email and password are required" });
    }

    const { email, password } = req.body;
    if (email !== config.adminEmail || password !== config.adminPassword) {
      return res.status(401).json({ message: "Invalid admin credentials" });
    }

    const token = jwt.sign({ email, role: "admin" }, config.jwtSecret, { expiresIn: "8h" });
    res.json({ token, admin: { email } });
  }
);
