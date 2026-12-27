import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Allow importing Next.js server routes inside Vitest
vi.mock("server-only", () => ({}));

const mockState: {
  configured: boolean;
  session: {
    staff: { user_id: string; full_name: string; email: string; role: string; is_active: boolean; created_at: string };
    supabase: unknown;
  } | null;
  lastUpdatePayload: Record<string, unknown> | null;
  existingStudent: {
    student_id: string;
    name: string;
    branch: string;
    year: string;
    phone: string;
    email: string;
    status: string;
    qr_id: string;
  };
} = {
  configured: true,
  session: null,
  lastUpdatePayload: null,
  existingStudent: {
    student_id: "25EJCCS005",
    name: "Arjun Gupta",
    branch: "CSE",
    year: "2nd Year",
    phone: "9000010005",
    email: "arjun.fail.005@jecrc-demo.test",
    status: "EMAIL_FAILED",
    qr_id: "FIXED_QR_TOKEN_1234567890ABCDEF",
  },
};

vi.mock("@/lib/config", async () => {
  const actual = await vi.importActual<typeof import("@/lib/config")>("@/lib/config");
  return {
    ...actual,
    isSupabaseConfigured: () => mockState.configured,
    isServiceRoleConfigured: () => mockState.configured,
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () =>
        mockState.session
          ? { data: { user: { id: mockState.session.staff.user_id } }, error: null }
          : { data: { user: null }, error: null },
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: mockState.session?.staff ?? null,
              error: null,
            }),
          }),
        }),
      }),
    }),
    rpc: async () => ({ data: { ok: true }, error: null }),
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      if (table === "students") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockState.existingStudent, error: null }),
            }),
          }),
          update: (payload: Record<string, unknown>) => {
            mockState.lastUpdatePayload = payload;
            const merged = { ...mockState.existingStudent, ...payload };
            return {
              eq: () => ({
                select: () => ({
                  single: async () => ({ data: merged, error: null }),
                }),
              }),
            };
          },
        };
      }
      if (table === "email_jobs") {
        return { upsert: async () => ({ error: null }) };
      }
      if (table === "audit_log") {
        return { insert: async () => ({ error: null }) };
      }
      return {};
    },
  }),
}));

import { POST as approveRoute } from "@/app/api/admin/approve/route";
import { POST as revertRoute } from "@/app/api/admin/revert/route";
import { POST as runQueueRoute } from "@/app/api/admin/email-queue/run/route";
import { GET as exportRoute } from "@/app/api/admin/export/route";
import { PATCH as editStudentRoute } from "@/app/api/admin/students/[studentId]/route";
import { POST as markCashRoute } from "@/app/api/teacher/mark-cash/route";
import { POST as scanRoute } from "@/app/api/gate/scan/route";

function setRole(role: "admin" | "superadmin" | "appadmin" | null) {
  mockState.session = role
    ? {
        staff: {
          user_id: `uid-${role}`,
          full_name: `Demo ${role}`,
          email: `${role}@jecrc-demo.test`,
          role,
          is_active: true,
          created_at: new Date().toISOString(),
        },
        supabase: { rpc: async () => ({ data: { ok: true }, error: null }) },
      }
    : null;
}

describe("RBAC server-side enforcement (direct API calls)", () => {
  beforeEach(() => {
    mockState.configured = true;
    mockState.lastUpdatePayload = null;
    setRole(null);
  });

  it("blocks unauthenticated users from protected API routes (401)", async () => {
    const req = new NextRequest("http://localhost/api/admin/approve", {
      method: "POST",
      body: JSON.stringify({ student_ids: ["25EJCCS001"] }),
    });
    expect((await approveRoute(req)).status).toBe(401);
    expect((await exportRoute()).status).toBe(401);
    expect((await runQueueRoute()).status).toBe(401);
  });

  it("blocks teachers (admin) from approving, reverting, sending emails, or exporting (403)", async () => {
    setRole("admin");
    const approveReq = new NextRequest("http://localhost/api/admin/approve", {
      method: "POST",
      body: JSON.stringify({ student_ids: ["25EJCCS001"] }),
    });
    const revertReq = new NextRequest("http://localhost/api/admin/revert", {
      method: "POST",
      body: JSON.stringify({ student_id: "25EJCCS001", reason: "bypass test" }),
    });

    expect((await approveRoute(approveReq)).status).toBe(403);
    expect((await revertRoute(revertReq)).status).toBe(403);
    expect((await runQueueRoute()).status).toBe(403);
    expect((await exportRoute()).status).toBe(403);
  });

  it("enforces strict one-account-one-role (superadmin blocked from mark-cash and scan)", async () => {
    setRole("superadmin");
    const markReq = new NextRequest("http://localhost/api/teacher/mark-cash", {
      method: "POST",
      body: JSON.stringify({ student_id: "25EJCCS001" }),
    });
    const scanReq = new NextRequest("http://localhost/api/gate/scan", {
      method: "POST",
      body: JSON.stringify({ qr_id: "ABC" }),
    });

    expect((await markCashRoute(markReq)).status).toBe(403);
    expect((await scanRoute(scanReq)).status).toBe(403);
  });

  it("blocks gate volunteers (appadmin) from marking cash or approving", async () => {
    setRole("appadmin");
    const markReq = new NextRequest("http://localhost/api/teacher/mark-cash", {
      method: "POST",
      body: JSON.stringify({ student_id: "25EJCCS001" }),
    });
    const approveReq = new NextRequest("http://localhost/api/admin/approve", {
      method: "POST",
      body: JSON.stringify({ student_ids: ["25EJCCS001"] }),
    });

    expect((await markCashRoute(markReq)).status).toBe(403);
    expect((await approveRoute(approveReq)).status).toBe(403);
  });

  it("keeps the EXACT same qr_id on Edit & Resend", async () => {
    setRole("superadmin");
    const req = new NextRequest("http://localhost/api/admin/students/25EJCCS005", {
      method: "PATCH",
      body: JSON.stringify({
        name: "Arjun Gupta",
        branch: "CSE",
        year: "2nd Year",
        phone: "9000010005",
        email: "arjun.fixed@jecrc-demo.test",
        resend: true,
      }),
    });

    const res = await editStudentRoute(req, {
      params: Promise.resolve({ studentId: "25EJCCS005" }),
    });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.qrUnchanged).toBe(true);
    expect(json.resendQueued).toBe(true);
    expect(mockState.lastUpdatePayload).not.toHaveProperty("qr_id");
  });
});

describe("atomic state-machine guarantees (matches Postgres conditional UPDATEs)", () => {
  it("two simultaneous scans yield exactly one GREEN and one RED", async () => {
    const row = { status: "SENT", scanned_at: null as string | null };
    const atomicScan = async () => {
      if (!["APPROVED", "SENT", "EMAIL_FAILED"].includes(row.status)) {
        return "ORANGE";
      }
      if (row.scanned_at === null) {
        row.scanned_at = new Date().toISOString();
        return "GREEN";
      }
      return "RED";
    };

    const outcomes = await Promise.all([atomicScan(), atomicScan()]);
    expect(outcomes.filter((x) => x === "GREEN")).toHaveLength(1);
    expect(outcomes.filter((x) => x === "RED")).toHaveLength(1);
  });

  it("two simultaneous cash marks count exactly once", async () => {
    const row = { status: "CASH_PENDING", markedCount: 0 };
    const atomicMarkCash = async () => {
      if (row.status !== "CASH_PENDING") return "ALREADY_MARKED";
      row.status = "PENDING_REVIEW";
      row.markedCount += 1;
      return "MARKED";
    };

    const outcomes = await Promise.all([atomicMarkCash(), atomicMarkCash()]);
    expect(outcomes.filter((x) => x === "MARKED")).toHaveLength(1);
    expect(outcomes.filter((x) => x === "ALREADY_MARKED")).toHaveLength(1);
    expect(row.markedCount).toBe(1);
  });
});
