import Dashboard from "@/components/dashboard";
export const dynamic = "force-dynamic";
export default function DemoTotalsPage() {
  return (
    <Dashboard
      mode="demo"
      view="totals"
      authenticated={false}
      authReady={false}
    />
  );
}
