// Shared validation for optional legacy checkout addresses and post-payment delivery.
export function validateBragBookAddress(address) {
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

export async function saveBragBookAddress(req, res, db) {
  const { orderRecordId, razorpay_payment_id, address } = req.body || {};
  if (typeof orderRecordId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderRecordId) ||
      typeof razorpay_payment_id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(razorpay_payment_id)) {
    return res.status(400).json({ saved: false, error: "Invalid order or payment reference." });
  }
  const shipping = validateBragBookAddress(address);
  if (!shipping) return res.status(400).json({ saved: false, error: "Enter a complete shipping address and 6-digit pincode." });
  if (!db) return res.status(500).json({ saved: false, error: "Could not save your address. Please try again." });

  const { data: row, error } = await db.from("bragbook_orders")
    .select("id,status,razorpay_payment_id,address_line1").eq("id", orderRecordId).maybeSingle();
  if (error) throw new Error("Address order lookup failed");
  if (!row || row.status !== "paid" || row.razorpay_payment_id !== razorpay_payment_id) {
    return res.status(404).json({ saved: false, error: "Unable to save address for these order and payment references." });
  }
  if (row.address_line1 !== null) {
    return res.status(409).json({ saved: false, error: "An address is already saved. Contact us if you need to change it." });
  }
  // Recheck every condition during UPDATE so concurrent requests cannot overwrite.
  const result = await db.from("bragbook_orders").update(shipping)
    .eq("id", orderRecordId).eq("status", "paid").eq("razorpay_payment_id", razorpay_payment_id)
    .is("address_line1", null).select("id").maybeSingle();
  if (result.error) throw new Error("Address update failed");
  if (!result.data) return res.status(409).json({ saved: false, error: "Address could not be saved. It may already have been submitted." });
  return res.json({ saved: true });
}
