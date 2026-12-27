/**
 * Idempotent development seed script for Renaissance '27.
 * Creates ONLY FAKE demo data:
 *   - 1 superadmin (superadmin@jecrc-demo.test)
 *   - 2 teachers / role 'admin' (teacher1@jecrc-demo.test, teacher2@jecrc-demo.test)
 *   - 1 gate volunteer / role 'appadmin' (gate@jecrc-demo.test)
 *   - 40 fake students (25EJCCS001 .. 25EJCCS040), all starting as CASH_PENDING
 *     except a couple of emails containing "fail" so mock email failures are easy to demo.
 *
 * Run with: npm.cmd run seed
 * Requires `.env.local` with NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

// Lightweight .env.local loader (no extra dependency needed)
function loadEnvLocal() {
  try {
    const content = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    console.warn("Note: .env.local not found, reading from process.env only.");
  }
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

interface StaffSeed {
  email: string;
  password: string;
  full_name: string;
  role: "superadmin" | "admin" | "appadmin";
}

const STAFF_TO_SEED: StaffSeed[] = [
  {
    email: process.env.SEED_SUPERADMIN_EMAIL || "admin@ren27.test",
    password: process.env.SEED_SUPERADMIN_PASSWORD || "admin123",
    full_name: "Priya Mehta (Demo Super Admin)",
    role: "superadmin",
  },
  {
    email: process.env.SEED_TEACHER1_EMAIL || "teacher1@ren27.test",
    password: process.env.SEED_TEACHER1_PASSWORD || "teach123",
    full_name: "Dr. Rajesh Sharma (Demo Teacher 1)",
    role: "admin",
  },
  {
    email: process.env.SEED_TEACHER2_EMAIL || "teacher2@ren27.test",
    password: process.env.SEED_TEACHER2_PASSWORD || "teach123",
    full_name: "Prof. Anita Verma (Demo Teacher 2)",
    role: "admin",
  },
  {
    email: process.env.SEED_GATE_EMAIL || "gate@ren27.test",
    password: process.env.SEED_GATE_PASSWORD || "gate123",
    full_name: "Rohan Joshi (Demo Gate Volunteer)",
    role: "appadmin",
  },
];

// Fake Indian student names (generated for dev only)
const FIRST_NAMES = [
  "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun",
  "Ishaan", "Kabir", "Rohan", "Devansh", "Karan",
  "Ananya", "Diya", "Saanvi", "Aanya", "Kavya",
  "Meera", "Nisha", "Riya", "Sneha", "Tanvi",
];

const LAST_NAMES = [
  "Sharma", "Gupta", "Jain", "Agarwal", "Verma",
  "Mehta", "Joshi", "Rathore", "Singh", "Khandelwal",
];

const BRANCHES = ["CSE", "IT", "ECE", "EE", "ME", "AI&DS"];
const YEARS = ["1st Year", "2nd Year", "3rd Year", "4th Year"];

function buildFakeStudents() {
  const rows = [];
  for (let i = 1; i <= 40; i++) {
    const padded = String(i).padStart(3, "0");
    const first = FIRST_NAMES[(i - 1) % FIRST_NAMES.length];
    const last = LAST_NAMES[Math.floor((i - 1) / 4) % LAST_NAMES.length];
    const branch = BRANCHES[(i - 1) % BRANCHES.length];
    const year = YEARS[(i - 1) % YEARS.length];

    // Roll Nos. like 25EJCCS001, 25EJCIT002, etc.
    const branchCode = branch.replace("&", "").slice(0, 2);
    const studentId = `25EJC${branchCode}${padded}`;
    const phone = `90000${String(10000 + i)}`;

    // Students #5 and #18 intentionally include "fail" so mock mailer simulates
    // an EMAIL_FAILED bounce during demos (easy to test Edit & Resend!)
    const email =
      i === 5 || i === 18
        ? `${first.toLowerCase()}.fail.${padded}@jecrc-demo.test`
        : `${first.toLowerCase()}.${last.toLowerCase()}.${padded}@jecrc-demo.test`;

    rows.push({
      student_id: studentId,
      name: `${first} ${last}`,
      branch,
      year,
      phone,
      email,
      status: "CASH_PENDING",
    });
  }
  return rows;
}

async function ensureStaffAccount(seed: StaffSeed) {
  const normalizedEmail = seed.email.trim().toLowerCase();

  // Check if auth user already exists
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) throw listErr;

  let userId = listData.users.find(
    (u) => u.email?.toLowerCase() === normalizedEmail
  )?.id;

  if (!userId) {
    const { data: created, error: createErr } =
      await supabase.auth.admin.createUser({
        email: normalizedEmail,
        password: seed.password,
        email_confirm: true,
      });
    if (createErr) throw createErr;
    userId = created.user.id;
    console.log(`Created Auth user: ${normalizedEmail} (${seed.role})`);
  } else {
    console.log(`Auth user already exists: ${normalizedEmail}`);
  }

  // Upsert staff role row (never changes an existing row's role unexpectedly)
  const { data: existingStaff } = await supabase
    .from("staff")
    .select("user_id, role")
    .eq("user_id", userId)
    .maybeSingle();

  if (!existingStaff) {
    const { error: staffErr } = await supabase.from("staff").insert({
      user_id: userId,
      full_name: seed.full_name,
      email: normalizedEmail,
      role: seed.role,
      is_active: true,
    });
    if (staffErr) throw staffErr;
    console.log(`Inserted staff row: ${normalizedEmail} -> ${seed.role}`);
  } else {
    console.log(`Staff row already exists: ${normalizedEmail} -> ${existingStaff.role}`);
  }
}

async function seedStudents() {
  const fakeStudents = buildFakeStudents();
  // ignoreDuplicates: true ensures re-running seed NEVER overwrites payment/ticket status
  const { error, count } = await supabase
    .from("students")
    .upsert(fakeStudents, {
      onConflict: "student_id",
      ignoreDuplicates: true,
      count: "exact",
    });

  if (error) throw error;
  console.log(`Students seed complete. Newly inserted: ${count ?? 0} (total fixture: 40).`);
}

async function main() {
  console.log("Seeding Renaissance '27 demo database...");
  for (const s of STAFF_TO_SEED) {
    await ensureStaffAccount(s);
  }
  await seedStudents();
  console.log("\nDone! Demo staff accounts:");
  for (const s of STAFF_TO_SEED) {
    console.log(`  - [${s.role}] ${s.email} (password from .env.local or default)`);
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
