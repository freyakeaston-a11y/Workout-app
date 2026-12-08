import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function PageHeader({ title, back, right }: { title: string; back?: string; right?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
      {back && (
        <Link href={back} aria-label="Back" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-mute active:bg-raised">
          <ChevronLeft size={24} />
        </Link>
      )}
      <h1 className="font-display flex-1 truncate text-[26px] font-bold">{title}</h1>
      {right}
    </header>
  );
}
