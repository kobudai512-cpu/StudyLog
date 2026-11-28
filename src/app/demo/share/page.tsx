import Dashboard from "@/components/dashboard";
import { demoSnapshot } from "@/lib/demo";
import { toSharedStudy } from "@/lib/shared-study";
export const dynamic = "force-dynamic";
export default function DemoSharePage() {
  return (
    <Dashboard
      mode="demo"
      authenticated={false}
      authReady={false}
      shared={{
        sample: toSharedStudy({
          ...demoSnapshot(),
          mode: "demo",
          stale: false,
        }),
      }}
    />
  );
}
