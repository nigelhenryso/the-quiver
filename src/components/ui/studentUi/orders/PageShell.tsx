import type { ReactNode } from "react";

/** Page background + green heading used by the cart, checkout and orders screens. */
export default function PageShell({ title, subtitle, children, width = "max-w-[960px]" }: {
  title?: ReactNode;
  subtitle?: string;
  children: ReactNode;
  width?: string;
}) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-[#FDFFFC] to-[#EBFFE0]">
      <div className={`mx-auto w-full ${width} px-5 py-8 sm:px-8`}>
        {title && (
          <header className="mb-6">
            <h1 className="font-heading text-2xl font-bold text-[#1C9C6E] sm:text-[28px]">{title}</h1>
            {subtitle && <p className="font-body text-xs text-[#8FA98B]">{subtitle}</p>}
          </header>
        )}
        {children}
      </div>
    </main>
  );
}

export function PanelSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="animate-pulse space-y-4">
      <div className="h-10 w-48 rounded-t-md bg-[#B9D8A6]" />
      {[0, 1, 2].map((key) => <div key={key} className="h-24 rounded-md bg-[#E6F8DF]" />)}
    </div>
  );
}
