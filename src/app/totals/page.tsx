import { authorized } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-policy";
import Dashboard from "@/components/dashboard";
export const dynamic = "force-dynamic";
export default async function TotalsPage() {
  return (
    <Dashboard
      mode="live"
      view="totals"
      authenticated={await authorized()}
      authReady={authConfigured()}
    />
  );
}
