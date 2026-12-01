import crypto from "crypto";
import Razorpay from "razorpay";
import { createClient } from "@supabase/supabase-js";
import { recordBragBookPayment, BragBookValidationError } from "../lib/bragbook-orders.js";
import { recordCapturedPayment } from "../lib/paid-booking.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId } =
    req.body || {};

  const bragBook = req.body?.productId === "brag-book";
  const reference = bragBook ? req.body.orderRecordId : bookingId;
  if (
    typeof razorpay_order_id !== "string" ||
    typeof razorpay_payment_id !== "string" ||
    typeof razorpay_signature !== "string" ||
    !razorpay_order_id ||
    !razorpay_payment_id ||
    !razorpay_signature ||
    !["string", "number"].includes(typeof reference) ||
    !String(reference)
  ) {
    return res.status(400).json({ verified: false });
  }

  // 1. Verify the signature
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(razorpay_order_id + "|" + razorpay_payment_id)
    .digest("hex");

  const a = Buffer.from(expected);
  const b = Buffer.from(razorpay_signature);
  const verified = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!verified) {
    return res.json({ verified: false });
  }

  // 2. Bind the client ID to the server-created order, then update that same row.
  try {
    const rzp = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
    const [order, payment] = await Promise.all([
      rzp.orders.fetch(razorpay_order_id), rzp.payments.fetch(razorpay_payment_id),
    ]);
    if (bragBook || order.notes?.productId === "brag-book") {
      if (!bragBook || order.notes?.productId !== "brag-book" ||
          String(order.notes?.order_record_id) !== String(reference)) {
        return res.status(400).json({ verified: false, saved: false });
      }
      const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
      await recordBragBookPayment(db, order, payment);
      return res.json({ verified: true, saved: true, orderRecordId: reference });
    }
    if (String(order.notes?.booking_id) !== String(bookingId)) {
      return res.status(400).json({ verified: false, saved: false });
    }
    if (payment.order_id !== razorpay_order_id || payment.status !== "captured" || payment.currency !== "INR") {
      return res.status(400).json({ verified: false, saved: false });
    }
    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
    );

    await recordCapturedPayment(supabase, bookingId, payment);
  } catch (err) {
    if (err instanceof BragBookValidationError) return res.status(400).json({ verified: false, saved: false });
    console.error("Payment verification: booking update failed");
    return res.status(500).json({ verified: true, saved: false });
  }

  // The payment is genuine even if the database update had a hiccup
  return res.json({ verified: true, saved: true });
}
