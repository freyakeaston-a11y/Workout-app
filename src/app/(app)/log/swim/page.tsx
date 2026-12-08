import { PageHeader } from "@/components/page-header";
import { SwimForm } from "@/components/swim-form";

export default function SwimPage() {
  return (
    <div>
      <PageHeader title="Log a swim" back="/log" />
      <SwimForm />
    </div>
  );
}
