import nodemailer from "nodemailer";
import { config } from "../config.js";

export async function sendOrderEmail(order) {
  if (!config.smtp.user || !config.smtp.pass || !config.smtp.to) {
    console.warn("SMTP settings are incomplete; order email skipped.");
    return;
  }

  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass
    }
  });

  const text = [
    `New order #${order.id}`,
    "",
    `Product: ${order.product_name}`,
    `Quantity: ${order.quantity}`,
    `Total: $${Number(order.total_amount).toFixed(2)}`,
    "",
    `Customer: ${order.customer_name}`,
    `Email: ${order.customer_email}`,
    `Phone: ${order.customer_phone}`,
    `Address: ${order.shipping_address}`,
    order.notes ? `Notes: ${order.notes}` : ""
  ].filter(Boolean).join("\n");

  await transporter.sendMail({
    from: `"MyStore Orders" <${config.smtp.user}>`,
    to: config.smtp.to,
    subject: `New order #${order.id} - ${order.product_name}`,
    text
  });
}
