import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { PRODUCTS } from "./products.js";
import { sendMetaPurchase } from "./meta-purchase.js";

export class BragBookValidationError extends Error {}

function boundedText(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : null;
}

function validateShippingAddress(address) {
  const validText = (value, limit) => typeof value === "string" &&
    value.trim().length > 0 && value.trim().length <= limit;
  if (!address || typeof address !== "object" || Array.isArray(address) ||
      !validText(address.line1, 250) || !validText(address.city, 100) ||
      !validText(address.state, 100) || typeof address.pincode !== "string" ||
      !/^[1-9][0-9]{5}$/.test(address.pincode) ||
      (address.line2 != null && (typeof address.line2 !== "string" || address.line2.length > 250))) {
    return null;
  }
  return {
    address_line1: address.line1.trim(), address_line2: address.line2?.trim() || null,
    city: address.city.trim(), state: address.state.trim(), pincode: address.pincode,
  };
}


export async function createBragBookOrder(req, res, db, gateway, keyId) {
  const body = req.body || {};
  const product = PRODUCTS["brag-book"];
  const { quantity, eventId } = body;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const address = body.shippingAddress == null ? null : validateShippingAddress(body.shippingAddress);
  const validText = (value, max) => typeof value === "string" && value.trim().length > 0 && value.trim().length <= max;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > product.maxQuantity) {
    return res.status(400).json({ error: "Quantity must be an integer from 1 to 10." });
  }
  if (name.length < 2 || name.length > 100 || email.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[6-9]\d{9}$/.test(phone)) {
    return res.status(400).json({ error: "Enter a valid name, email and 10-digit Indian mobile number." });
  }
  if (!address) {
    return res.status(400).json({ error: "Enter a complete Indian shipping address and 6-digit pincode." });
  }
  if (!validText(eventId, 128) || eventId !== eventId.trim()) {
    return res.status(400).json({ error: "A unique eventId is required." });
  }
  if (!db || !gateway) return res.status(500).json({ error: "Server is not configured correctly (missing env vars)." });

  const id = randomUUID();
  const amount = product.price * quantity;
  const header = name => Array.isArray(req.headers?.[name]) ? req.headers[name][0] : req.headers?.[name];
  const ip = header("x-forwarded-for")?.split(",")[0].trim() || req.socket?.remoteAddress;
  const row = {
    id, status: "created", product_id: "brag-book", quantity, amount, currency: product.currency,
    customer_name: name, email, phone, address_line1: address?.address_line1 ?? null,
    address_line2: address?.address_line2 ?? null, city: address?.city ?? null,
    state: address?.state ?? null, pincode: address?.pincode ?? null, event_id: eventId,
    fbp: boundedText(body.fbp, 512), fbc: boundedText(body.fbc, 512),
    client_ip: ip && isIP(ip) ? ip : null, client_user_agent: boundedText(header("user-agent"), 2048),
    event_source_url: boundedText(body.event_source_url, 4096),
    utm_source: boundedText(body.utm_source, 512), utm_medium: boundedText(body.utm_medium, 512),
    utm_campaign: boundedText(body.utm_campaign, 512), utm_content: boundedText(body.utm_content, 512),
  };
  const saved = await db.from("bragbook_orders").insert(row);
  // A unique event_id stops duplicate submissions from creating multiple orders.
  if (saved.error) return res.status(saved.error.code === "23505" ? 409 : 500).json({ error: "Could not save order. Please try again." });
  try {
    const order = await gateway.orders.create({
      amount: amount * 100, currency: product.currency, receipt: "bb_" + id,
      notes: { productId: "brag-book", quantity: String(quantity), order_record_id: id, event_id: eventId },
    });
    const linked = await db.from("bragbook_orders").update({ razorpay_order_id: order.id })
      .eq("id", id).eq("status", "created");
    if (linked.error) throw new Error("Order link failed");
    return res.json({ orderId: order.id, orderRecordId: id, eventId, keyId,
      amount: amount * 100, currency: product.currency, productId: "brag-book", quantity });
  } catch {
    await db.from("bragbook_orders").update({ status: "failed" }).eq("id", id).eq("status", "created");
    console.error("Brag Book: order preparation failed");
    return res.status(500).json({ error: "Could not prepare payment. Please try again." });
  }
}

export async function recordBragBookPayment(db, order, payment, send = sendMetaPurchase) {
  const id = order.notes?.order_record_id;
  const { data: row, error } = await db.from("bragbook_orders").select("*").eq("id", id).single();
  if (error || !row) throw new Error("Brag Book order lookup failed");
  const paise = Math.round(Number(row.amount) * 100);
  if (row.product_id !== "brag-book" || order.notes?.productId !== row.product_id ||
      row.razorpay_order_id !== order.id || payment.order_id !== order.id ||
      payment.status !== "captured" || !payment.id || payment.currency !== row.currency ||
      order.currency !== row.currency || !Number.isSafeInteger(payment.amount) ||
      payment.amount !== paise || order.amount !== paise || row.status === "failed" ||
      (row.razorpay_payment_id && row.razorpay_payment_id !== payment.id)) {
    throw new BragBookValidationError("Payment does not match the stored order");
  }
  const { data: updated, error: updateError } = await db.from("bragbook_orders")
    .update({ status: "paid", razorpay_payment_id: payment.id })
    .eq("id", row.id).eq("status", "created").select("*").maybeSingle();
  if (updateError) throw new Error("Brag Book payment update failed");
  let paid = updated;
  if (!paid) {
    const result = await db.from("bragbook_orders").select("*").eq("id", row.id).single();
    if (result.error || result.data?.status !== "paid") throw new Error("Brag Book payment not recorded");
    if (result.data.razorpay_payment_id !== payment.id) throw new BragBookValidationError("Payment already recorded");
    paid = result.data;
  }
  // Repeated calls may retry failed CAPI delivery; its atomic lease deduplicates them.
  try { await send(paid, { supabase: db }); } catch { console.error("Meta CAPI: purchase delivery failed"); }
  return paid;
}
