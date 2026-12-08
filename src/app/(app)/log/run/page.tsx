import { PageHeader } from "@/components/page-header";
import { RunForm } from "@/components/run-form";

export default function RunPage() {
  return (
    <div>
      <PageHeader title="Log a run" back="/log" />
      <RunForm />
    </div>
  );
}
