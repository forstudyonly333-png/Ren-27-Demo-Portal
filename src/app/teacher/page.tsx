import { requirePageRole } from "@/lib/auth";
import { RoleNav } from "@/components/RoleNav";
import { TeacherDashboard } from "@/components/TeacherDashboard";

export const dynamic = "force-dynamic";

export default async function TeacherPortalPage() {
  // Server-side guard: only active `admin` (teacher) accounts may render this page
  const { staff } = await requirePageRole(["admin"]);

  return (
    <div className="min-h-screen">
      <RoleNav
        fullName={staff.full_name}
        email={staff.email}
        role={staff.role}
        links={[{ href: "/teacher", label: "Cash Desk" }]}
      />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <TeacherDashboard />
      </main>
    </div>
  );
}
