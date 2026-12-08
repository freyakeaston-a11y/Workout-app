import { BottomNav } from "@/components/bottom-nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main className="safe-top safe-bottom">{children}</main>
      <BottomNav />
    </>
  );
}
