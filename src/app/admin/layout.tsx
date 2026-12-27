import { requirePageRole } from "@/lib/auth";
import { RoleNav } from "@/components/RoleNav";

export const dynamic = "force-dynamic";

const ADMIN_LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/pending", label: "Pending Review" },
  { href: "/admin/students", label: "All Students" },
  { href: "/admin/queries", label: "Queries" },
  { href: "/admin/import", label: "Excel Import" },
  { href: "/admin/audit", label: "Audit Log" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Protects EVERY /admin/* route on the server
  const { staff } = await requirePageRole(["superadmin"]);

  return (
    <div className="min-h-screen">
      <RoleNav
        fullName={staff.full_name}
        email={staff.email}
        role={staff.role}
        links={ADMIN_LINKS}
      />
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
