import type { OrgSummary } from "@/src/types/StudentOrders";
import CarouselTrack from "../../home/CarouselTrack";
import { carouselPanelClass, carouselTrackClass } from "../../home/carouselStyles";
import OrgCard from "./OrgCard";

export default function OrgSection({ id, title, orgs, maxRows, empty }: {
  id: string;
  title: string;
  orgs?: OrgSummary[];
  maxRows: number;
  empty: string;
}) {
  const rows = orgs?.length ? Math.min(maxRows, Math.ceil(orgs.length / 7)) : 0;
  const rowSize = orgs && rows ? Math.ceil(orgs.length / rows) : 0;

  return (
    <section aria-labelledby={id} className="min-w-0">
      <h2 id={id} className="mb-3 pl-2 font-heading text-[27px] text-[#40A98A] sm:pl-5 sm:text-[32px]">{title}</h2>
      {orgs ? (
        rows > 0 ? (
          <div className="space-y-2.5">
            {Array.from({ length: rows }, (_, row) => (
              <div key={row} className={carouselPanelClass}>
                <CarouselTrack labelledBy={id} itemsLabel={`organizations in ${title}, row ${row + 1}`}>
                  {orgs.slice(row * rowSize, (row + 1) * rowSize).map((org) => (
                    <li key={org.id} className="min-w-0 snap-start"><OrgCard org={org} /></li>
                  ))}
                </CarouselTrack>
              </div>
            ))}
          </div>
        ) : (
          <p className={`${carouselPanelClass} font-body text-[14px] text-[#506552]`}>{empty}</p>
        )
      ) : (
        <div role="status" aria-label={`Loading ${title.toLowerCase()}`} className={carouselPanelClass}>
          <div aria-hidden="true" className={`${carouselTrackClass} overflow-hidden motion-safe:animate-pulse`}>
            {Array.from({ length: 7 }, (_, index) => (
              <div key={index} className="px-1 sm:px-2">
                <div className="aspect-square rounded-full bg-[#B5D5A4]" />
                <div className="mx-auto my-2 h-3 w-2/3 rounded-full bg-[#B5D5A4]" />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
