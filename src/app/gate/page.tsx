import { requirePageRole } from "@/lib/auth";
import { RoleNav } from "@/components/RoleNav";
import { GateScannerClient } from "@/components/GateScannerClient";

export const dynamic = "force-dynamic";

export default async function GateScannerPage() {
  // Strictly gate volunteers (role: appadmin)
  const { staff } = await requirePageRole(["appadmin"]);

  return (
    <div className="min-h-screen">
      <RoleNav
        fullName={staff.full_name}
        email={staff.email}
        role={staff.role}
        links={[{ href: "/gate", label: "Scanner" }]}
      />
      <main className="mx-auto max-w-md px-4 py-6">
        <GateScannerClient />
      </main>
    </div>
  );
}
