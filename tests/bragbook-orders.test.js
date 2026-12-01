import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { isIP } from "node:net";
import { PRODUCTS } from "../lib/products.js";
import { createBragBookOrder, recordBragBookPayment, BragBookValidationError } from "../lib/bragbook-orders.js";
import { sendMetaPurchase, metaPurchasePayload } from "../lib/meta-purchase.js";
import { saveBragBookAddress } from "../lib/bragbook-address.js";
import { SESSION_SLOTS } from "../lib/workshop-sessions.js";

const eventId = "client-purchase-event-unique";
const env = {
  SUPABASE_URL: "mock", SUPABASE_SERVICE_ROLE_KEY: "server-only-mock",
  RAZORPAY_KEY_ID: "rzp_test_mock", RAZORPAY_KEY_SECRET: "test-secret",
  RAZORPAY_WEBHOOK_SECRET: "webhook-secret", META_PIXEL_ID: "1064122738786472",
  META_CAPI_ACCESS_TOKEN: "mock-token",
};
const response = () => ({ code: 200, status(code) { this.code = code; return this; },
  json(body) { this.body = body; return this; }, end() { return this; } });
const address = () => ({ line1: "12 Test Road", line2: "", city: "Bengaluru", state: "Karnataka", pincode: "560001" });
const request = () => ({
  productId: "brag-book", quantity: 2, eventId, name: "Test Buyer",
  email: " BUYER@EXAMPLE.COM ", phone: "9663243142",
  shippingAddress: address(),
  fbp: "fb.1.123.456", fbc: "fb.1.123.click", utm_source: "meta",
  event_source_url: "https://example.com/brag-book",
});

function setup({ gatewayFails = false, insertFails = false, linkFails = false, metaFails = false } = {}) {
  const rows = new Map(), orders = new Map(), payments = new Map(), events = [];
  let creates = 0, paidUpdates = 0;
  const db = { from(table) {
    assert.equal(table, "bragbook_orders");
    return {
      async insert(input) {
        if (insertFails) return { error: { code: "unavailable" } };
        if ([...rows.values()].some(row => row.event_id === input.event_id)) return { error: { code: "23505" } };
        rows.set(input.id, { capi_sent: false, capi_claimed_at: null, address_missing: input.address_line1 === null, ...input });
        return { error: null };
      },
      select() { return query(null); },
      update(values) { return query(values); },
    };
  } };
  function query(values) {
    const filters = [];
    let lease = false;
    function apply() {
      if (linkFails && values?.razorpay_order_id) return { error: { message: "link failed" }, data: null };
      const row = [...rows.values()].find(row => filters.every(([key, value]) => row[key] === value) &&
        (!lease || !row.capi_claimed_at || Date.parse(row.capi_claimed_at) < Date.now() - 300000));
      if (!row) return { data: null, error: null };
      if (values) {
        if (values.status === "paid") paidUpdates++;
        Object.assign(row, values);
        row.address_missing = !row.address_line1 || !row.city || !row.state || !row.pincode;
      }
      return { data: { ...row }, error: null };
    }
    return {
      eq(key, value) { filters.push([key, value]); return this; },
      is(key, value) { filters.push([key, value]); return this; },
      or() { lease = true; return this; }, select() { return this; },
      single: async () => apply(), maybeSingle: async () => apply(),
      then(resolve, reject) { return Promise.resolve().then(apply).then(resolve, reject); },
    };
  }
  const gateway = {
    orders: {
      async create(input) {
        creates++;
        if (gatewayFails) throw new Error("mock");
        const order = { id: "order_" + creates, ...input };
        orders.set(order.id, order);
        return order;
      },
      async fetch(id) {
        assert.ok(orders.has(id), "Unknown gateway order");
        return orders.get(id);
      },
    },
    payments: { async fetch(id) { assert.ok(payments.has(id)); return payments.get(id); } },
  };
  const send = (row, { supabase }) => sendMetaPurchase(row, {
    supabase, env, log() {},
    fetch: async (_url, init) => {
      const payload = JSON.parse(init.body);
      assert.equal(row.status, "paid");
      if (metaFails) return { ok: false, json: async () => ({}) };
      events.push(payload.data[0]);
      return { ok: true, json: async () => ({ events_received: 1 }) };
    },
  });
  const record = (db, order, payment) => recordBragBookPayment(db, order, payment, send);
  function load(file) {
    const source = readFileSync(new URL("../api/" + file, import.meta.url), "utf8")
      .split(String.fromCharCode(10)).filter(line => !line.startsWith("import ")).join(String.fromCharCode(10))
      .replace("export const config", "const config")
      .replace("export default async function handler", "async function handler");
    class Razorpay { constructor() { return gateway; } }
    return new Function("crypto", "Razorpay", "createClient", "process", "console", "isIP",
      "PRODUCTS", "SESSION_SLOTS", "createBragBookOrder", "recordBragBookPayment",
      "BragBookValidationError", "saveBragBookAddress", source + "; return handler;")(
      crypto, Razorpay, () => db, { env }, { error() {} }, isIP,
      PRODUCTS, SESSION_SLOTS, createBragBookOrder, record, BragBookValidationError, saveBragBookAddress);
  }
  const create = load("create-order.js"), verify = load("verify-payment.js"), webhook = load("razorpay-webhook.js");
  async function prepare(body = request()) {
    const res = response();
    await create({ method: "POST", body, headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1", "user-agent": "Test browser" } }, res);
    return res;
  }
  function captured(created) {
    const payment = { id: "pay_1", order_id: created.body.orderId, amount: created.body.amount, currency: "INR", status: "captured" };
    payments.set(payment.id, payment);
    return payment;
  }
  function verification(created, payment) {
    return { productId: "brag-book", orderRecordId: created.body.orderRecordId,
      razorpay_order_id: payment.order_id, razorpay_payment_id: payment.id,
      razorpay_signature: crypto.createHmac("sha256", env.RAZORPAY_KEY_SECRET)
        .update(payment.order_id + "|" + payment.id).digest("hex") };
  }
  async function deliver(payment, tamper = false) {
    const raw = Buffer.from(JSON.stringify({ event: "payment.captured", payload: { payment: { entity: payment } } }));
    const req = { method: "POST", headers: {
      "x-razorpay-signature": crypto.createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET).update(raw).digest("hex"),
    }, async *[Symbol.asyncIterator]() { yield tamper ? Buffer.concat([raw, Buffer.from(" ")]) : raw; } };
    const res = response(); await webhook(req, res); return res;
  }
  return { rows, orders, payments, events, db, gateway, prepare, captured, verification, verify, deliver, record, address: load("bragbook-address.js"),
    get creates() { return creates; }, get paidUpdates() { return paidUpdates; } };
}

test("server config prices Brag Book and workshop; browser price/amount are ignored", async () => {
  assert.equal(PRODUCTS.workshop.price, 999);
  assert.equal(PRODUCTS["brag-book"].mrp, 1899);
  const s = setup(), res = await s.prepare({ ...request(), price: 1, amount: 1 });
  assert.equal(res.code, 200);
  assert.equal(res.body.amount, 299800);
  const row = s.rows.get(res.body.orderRecordId), order = s.orders.get(res.body.orderId);
  assert.equal(row.amount, 2998);
  assert.equal(row.status, "created");
  assert.equal(row.email, "buyer@example.com");
  assert.equal(row.client_ip, "203.0.113.5");
  assert.equal(row.event_id, eventId);
  assert.equal(order.notes.productId, "brag-book");
  assert.equal(order.notes.quantity, "2");
  assert.equal(order.notes.order_record_id, row.id);
  assert.equal(s.events.length, 0);
});

test("rejects invalid quantities, customer data, shipping data and event IDs before writes", async () => {
  const bad = [
    ...[0, 11, 1.5, "2", null].map(quantity => ({ ...request(), quantity })),
    ...[{ name: "" }, { email: "invalid" }, { phone: "+919663243142" }, { phone: "123" }, { eventId: "" }]
      .map(fields => ({ ...request(), ...fields })),
    ...[{ line1: "" }, { city: "" }, { state: "" }, { pincode: "000000" }, { pincode: "56001" }, { line2: 42 }]
      .map(fields => ({ ...request(), shippingAddress: { ...address(), ...fields } })),
    { ...request(), productId: "unknown" },
  ];
  for (const body of bad) {
    const s = setup(), res = await s.prepare(body);
    assert.equal(res.code, 400);
    assert.equal(s.rows.size, 0);
    assert.equal(s.creates, 0);
  }
  for (const quantity of [1, 10]) {
    assert.equal((await setup().prepare({ ...request(), quantity })).body.amount, 149900 * quantity);
  }
});

test("reusing eventId prevents duplicate order creation; failure never returns checkout", async () => {
  const s = setup(); await s.prepare();
  assert.equal((await s.prepare()).code, 409);
  assert.equal(s.creates, 1);
  for (const options of [{ insertFails: true }, { gatewayFails: true }, { linkFails: true }]) {
    const failed = setup(options), res = await failed.prepare();
    assert.equal(res.code, 500);
    assert.equal(res.body.orderId, undefined);
    if (!options.insertFails) assert.equal([...failed.rows.values()][0].status, "failed");
  }
});

test("bad signature never marks paid or sends Meta; valid payment checks amount and order ownership", async () => {
  const s = setup(), created = await s.prepare(), payment = s.captured(created);
  const body = s.verification(created, payment);
  const bad = response(); await s.verify({ method: "POST", body: { ...body, razorpay_signature: "bad" } }, bad);
  assert.equal(bad.body.verified, false);
  const mismatch = response(); await s.verify({ method: "POST", body: { ...body, orderRecordId: crypto.randomUUID() } }, mismatch);
  assert.equal(mismatch.code, 400);
  payment.amount = 100;
  const amount = response(); await s.verify({ method: "POST", body }, amount);
  assert.equal(amount.code, 400);
  assert.equal(s.paidUpdates, 0);
  assert.equal(s.events.length, 0);
});

test("captured status, currency, gateway order amount and stored order link must match", async () => {
  for (const change of [
    (s, c, p) => { p.status = "authorized"; },
    (s, c, p) => { p.currency = "USD"; },
    (s, c, p) => { p.order_id = "different"; },
    (s, c) => { s.orders.get(c.body.orderId).amount = 100; },
    (s, c) => { s.rows.get(c.body.orderRecordId).razorpay_order_id = "different"; },
  ]) {
    const s = setup(), c = await s.prepare(), p = s.captured(c);
    change(s, c, p);
    await assert.rejects(s.record(s.db, s.orders.get(c.body.orderId), p), BragBookValidationError);
    assert.equal(s.events.length, 0);
  }
});

test("verify/webhook race and repeated verification update once and send one CAPI Purchase", async () => {
  const s = setup(), c = await s.prepare(), p = s.captured(c), body = s.verification(c, p);
  const responses = await Promise.all([
    (async () => { const res = response(); await s.verify({ method: "POST", body }, res); return res; })(),
    s.deliver(p),
  ]);
  assert.ok(responses.every(res => res.code === 200));
  const again = response(); await s.verify({ method: "POST", body }, again);
  assert.equal(again.body.saved, true);
  assert.equal((await s.deliver(p)).code, 200);
  assert.equal(s.paidUpdates, 1);
  assert.equal(s.events.length, 1);
  const event = s.events[0];
  assert.equal(event.event_id, eventId);
  assert.equal(event.custom_data.value, 2998);
  assert.equal(event.custom_data.currency, "INR");
  assert.equal(event.custom_data.quantity, 2);
  assert.deepEqual(event.custom_data.content_ids, ["brag-book"]);
  assert.deepEqual(event.user_data.ph, [crypto.createHash("sha256").update("919663243142").digest("hex")]);
});

test("webhook first can complete payment; tampering and later mismatched payment cannot", async () => {
  const s = setup(), c = await s.prepare(), p = s.captured(c);
  assert.equal((await s.deliver(p, true)).code, 401);
  assert.equal(s.paidUpdates, 0);
  assert.equal((await s.deliver(p)).code, 200);
  const res = response(); await s.verify({ method: "POST", body: s.verification(c, p) }, res);
  assert.equal(res.body.saved, true);
  await assert.rejects(s.record(s.db, s.orders.get(c.body.orderId), { ...p, id: "pay_other" }), BragBookValidationError);
  assert.equal(s.events.length, 1);
});

test("Meta failure preserves paid order and leaves delivery retryable", async () => {
  const s = setup({ metaFails: true }), c = await s.prepare(), p = s.captured(c);
  const res = response(); await s.verify({ method: "POST", body: s.verification(c, p) }, res);
  assert.equal(res.body.saved, true);
  const row = s.rows.get(c.body.orderRecordId);
  assert.equal(row.status, "paid");
  assert.equal(row.capi_sent, false);
  assert.equal(row.capi_claim_token, null);
  assert.equal(metaPurchasePayload(row, env).data[0].event_id, eventId);
});

test("migration enables RLS and grants no public access or policies", () => {
  const sql = readFileSync(new URL("../migrations/20261201_bragbook_orders.sql", import.meta.url), "utf8");
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all privileges.*from public, anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/i);
});


test("Brag Book checkout requires shipping and accepts a complete valid request", async () => {
  for (const shippingAddress of [undefined, null, {}, { ...address(), pincode: "123" }]) {
    const s = setup(), res = await s.prepare({ ...request(), shippingAddress });
    assert.equal(res.code, 400);
    assert.equal(s.rows.size, 0);
    assert.equal(s.creates, 0);
  }
  const s = setup(), created = await s.prepare();
  assert.equal(created.code, 200);
  const row = s.rows.get(created.body.orderRecordId);
  assert.equal(row.address_line1, address().line1);
  assert.equal(row.pincode, "560001");
  assert.equal(row.address_missing, false);
});

// Historical rows without shipping remain valid and retain endpoint coverage.
async function prepareLegacy(s) {
  const created = await s.prepare();
  Object.assign(s.rows.get(created.body.orderRecordId), {
    address_line1: null, address_line2: null, city: null, state: null,
    pincode: null, address_missing: true,
  });
  return created;
}

test("paid order address save succeeds once and exposes no order data", async () => {
  const s = setup(), c = await prepareLegacy(s), p = s.captured(c);
  await s.record(s.db, s.orders.get(c.body.orderId), p);
  const body = { orderRecordId: c.body.orderRecordId, razorpay_payment_id: p.id, address: address() };
  const res = response();
  await s.address({ method: "POST", body }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { saved: true });
  const row = s.rows.get(c.body.orderRecordId);
  assert.equal(row.address_line1, address().line1);
  assert.equal(row.address_missing, false);
  const second = response();
  await s.address({ method: "POST", body: { ...body, address: { ...address(), line1: "Different address" } } }, second);
  assert.equal(second.code, 409);
  assert.equal(second.body.saved, false);
  assert.equal(row.address_line1, address().line1);
  assert.equal(s.events.length, 1);
});

test("address endpoint rejects unpaid orders, wrong payment IDs, missing orders and invalid pincode", async () => {
  const s = setup(), c = await prepareLegacy(s), p = s.captured(c);
  const body = { orderRecordId: c.body.orderRecordId, razorpay_payment_id: p.id, address: address() };
  const unpaid = response();
  await s.address({ method: "POST", body }, unpaid);
  assert.equal(unpaid.code, 404);
  await s.record(s.db, s.orders.get(c.body.orderId), p);
  for (const fields of [
    { razorpay_payment_id: "pay_wrong" },
    { orderRecordId: crypto.randomUUID() },
  ]) {
    const res = response();
    await s.address({ method: "POST", body: { ...body, ...fields } }, res);
    assert.equal(res.code, 404);
    assert.equal(res.body.saved, false);
  }
  const invalid = response();
  await s.address({ method: "POST", body: { ...body, address: { ...address(), pincode: "123" } } }, invalid);
  assert.equal(invalid.code, 400);
  assert.equal(s.rows.get(c.body.orderRecordId).address_line1, null);
});

test("concurrent address saves cannot overwrite each other", async () => {
  const s = setup(), c = await prepareLegacy(s), p = s.captured(c);
  await s.record(s.db, s.orders.get(c.body.orderId), p);
  const body = { orderRecordId: c.body.orderRecordId, razorpay_payment_id: p.id, address: address() };
  const responses = [response(), response()];
  await Promise.all(responses.map((res, index) => s.address({ method: "POST",
    body: { ...body, address: { ...address(), line1: "Address " + index } } }, res)));
  assert.deepEqual(responses.map(res => res.code).sort(), [200, 409]);
});

test("a new migration makes shipping nullable without changing the original table migration", () => {
  const sql = readFileSync(new URL("../migrations/20261201_bragbook_shipping_after_payment.sql", import.meta.url), "utf8");
  assert.match(sql, /address_line1 drop not null/);
  assert.match(sql, /address_missing boolean generated always as/);
  assert.doesNotMatch(sql, /create policy/i);
});
