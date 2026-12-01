import { createClient } from "@supabase/supabase-js";
import { saveBragBookAddress } from "../lib/bragbook-address.js";

const database = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY) : null;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  try {
    return await saveBragBookAddress(req, res, database);
  } catch {
    console.error("Brag Book: address save failed");
    return res.status(500).json({ saved: false, error: "Could not save your address. Please try again." });
  }
}
