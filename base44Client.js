// Legacy module name kept for existing imports. The backend is Supabase;
// see supabaseDb.js for the adapter implementation.
import { db } from "./supabaseDb.js";

export { db };
export const base44 = db;
export default db;
