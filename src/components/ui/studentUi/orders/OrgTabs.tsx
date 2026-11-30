import Link from "next/link";
import type { OrgSummary } from "@/src/types/StudentOrders";

export type OrgTab = { organization: OrgSummary; href?: string; onSelect?: () => void };

function OrgLogo({ org, active }: { org: OrgSummary; active: boolean }) {
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-white ${
        active ? "size-[31px] lg:size-[44.5px]" : "size-[27.5px] lg:size-[39px]"
      }`}
    >
      {org.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
        <img src={org.logoUrl} alt="" className="size-full object-cover" />
      ) : (
        <span aria-hidden="true" className="font-heading text-sm text-[#199E72]">{(org.acronym ?? org.name).slice(0, 2)}</span>
      )}
    </span>
  );
}

/**
 * Folder-style org tabs (Figma: Student - Orders / Order Shopping Cart).
 * The active org shows its logo and acronym; the rest show their logo. The row tucks 17px under the panel below it,
 * so that panel should be `relative z-10`.
 */
export default function OrgTabs({ tabs, activeId, label }: { tabs: OrgTab[]; activeId: string | null; label: string }) {
  if (tabs.length === 0) return null;
  return (
    <div role="tablist" aria-label={label} className="-mb-[10px] flex flex-wrap items-end font-body">
      {tabs.map(({ organization: org, href, onSelect }) => {
        const active = org.id === activeId;
        const name = org.acronym ?? org.name;
        // pb-[10px] matches the -mb-[10px] tuck, so the logo and name sit centered in the part you can see.
        const className = `flex items-center rounded-t-[8px] pb-[10px] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432] ${
          active
            ? "h-[56.5px] min-w-[114px] gap-2.5 bg-[#199E72] pl-[8px] pr-[18px] text-white lg:h-[71px] lg:min-w-[158px] lg:gap-3 lg:pl-[10px] lg:pr-[24px]"
            : "h-[48px] w-[43px] justify-center bg-[#B9D9A8] hover:bg-[#A7CC94] lg:h-[59.5px] lg:w-[60px]"
        }`;
        const content = (
          <>
            <OrgLogo org={org} active={active} />
            {active ? (
              <span className="font-heading text-[24px] leading-none lg:text-[36px]">{name}</span>
            ) : (
              <span className="sr-only">{name}</span>
            )}
          </>
        );
        return href ? (
          <Link key={org.id} href={href} role="tab" aria-selected={active} title={org.name} className={className} scroll={false}>
            {content}
          </Link>
        ) : (
          <button key={org.id} type="button" role="tab" aria-selected={active} title={org.name} onClick={onSelect} className={className}>
            {content}
          </button>
        );
      })}
    </div>
  );
}
