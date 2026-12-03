import Link from "next/link";
import type { OrgSummary } from "@/src/types/StudentOrders";

export default function OrgCard({ org }: { org: OrgSummary }) {
  return (
    <Link
      href={`/organizations/${encodeURIComponent(org.id)}`}
      className="group flex h-full flex-col items-center gap-1.5 rounded-md px-1 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432] sm:px-2"
    >
      <span aria-hidden="true" className="block aspect-square w-full overflow-hidden rounded-full bg-[#B5D5A4]">
        {org.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
          <img src={org.logoUrl} alt="" loading="lazy" className="size-full object-cover" />
        )}
      </span>
      <span className="break-words font-heading text-[14px] leading-tight text-[#304938] group-hover:underline sm:text-[16px]">
        {org.name}
      </span>
    </Link>
  );
}
