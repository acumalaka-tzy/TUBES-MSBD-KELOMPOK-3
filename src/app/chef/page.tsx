import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getUserById } from "@/lib/auth/user-service";
import { getChefDashboardData } from "@/app/actions/chef";
import { ChefDashboardShell } from "@/components/chef/ChefDashboardShell";

async function ChefDashboardContent() {
  const session = await getSession();

  if (!session) {
    redirect("/login?redirect=/chef");
  }
  if (session.role !== "CHEF") {
    redirect("/unauthorized");
  }

  const dbUser = await getUserById(session.sub);
  if (dbUser && !dbUser.isActive) {
    redirect("/unauthorized");
  }

  const initialData = await getChefDashboardData();

  return (
    <ChefDashboardShell
      chefUser={{
        id: session.sub,
        name: session.name,
        phone: session.phone,
        role: session.role,
      }}
      initialData={initialData}
    />
  );
}

function ChefDashboardFallback() {
  return (
    <div className="min-h-screen bg-[#F4F7F6] p-6">
      <div className="mx-auto max-w-7xl animate-pulse space-y-6">
        <div className="h-16 rounded-2xl border border-border bg-white" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="h-28 rounded-2xl border border-border bg-white" />
          <div className="h-28 rounded-2xl border border-border bg-white" />
          <div className="h-28 rounded-2xl border border-border bg-white" />
        </div>
        <div className="h-96 rounded-2xl border border-border bg-white" />
      </div>
    </div>
  );
}

export default function ChefDashboardPage() {
  return (
    <Suspense fallback={<ChefDashboardFallback />}>
      <ChefDashboardContent />
    </Suspense>
  );
}
