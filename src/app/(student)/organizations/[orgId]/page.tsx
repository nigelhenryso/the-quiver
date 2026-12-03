import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import OrganizationProducts from "@/src/components/ui/studentUi/campusOrgs/OrganizationProducts";
import { productCardClass, productImageClass } from "@/src/components/ui/studentUi/home/carouselStyles";
import OrganizationCartLink from "@/src/components/ui/studentUi/orders/OrganizationCartLink";
import { createClient } from "@/src/lib/supabase/server";
import { getOrganizationStorefront } from "@/src/services/organizationStorefrontService";
import { getOrgCartCount } from "@/src/services/productDetailsService";

export const metadata = {
  title: "Organization Storefront | The Quiver",
};

type Params = Promise<{ orgId: string }>;

const bannerClass = "h-[clamp(10rem,23vw,28rem)] overflow-hidden bg-[#D9D9D9] shadow-sm";
const headerClass = "relative mx-auto flex w-full max-w-[1600px] items-start gap-4 px-5 sm:gap-6 sm:px-8";
const logoClass = "-mt-10 size-24 shrink-0 overflow-hidden rounded-full bg-[#D9D9D9] sm:-mt-16 sm:size-36 lg:-mt-24 lg:size-52 xl:-mt-28 xl:size-60";

async function Storefront({ params }: { params: Params }) {
  await connection();
  const { orgId } = await params;
  if (!z.uuid().safeParse(orgId).success) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const org = await getOrganizationStorefront(supabase, orgId);
  if (!org) notFound();
  const cartCount = await getOrgCartCount(supabase, user.id, orgId);

  return (
    <>
      <title>{`${org.name} | The Quiver`}</title>
      <div className={bannerClass}>
        {org.bannerUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
          <img src={org.bannerUrl} alt="" className="size-full object-cover" />
        )}
      </div>
      <header className={headerClass}>
        <div className={logoClass}>
          {org.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
            <img src={org.logoUrl} alt="" className="size-full object-cover" />
          )}
        </div>
        <div className="min-w-0 py-3">
          <h1 className="break-words font-heading text-[clamp(1.8rem,4.5vw,4.5rem)] leading-none text-[#40A98A]">{org.name}</h1>
          {org.bio && <p className="mt-2 whitespace-pre-line break-words font-body text-sm text-[#506552] lg:text-lg">{org.bio}</p>}
        </div>
      </header>
      <OrganizationProducts products={org.products} />
      <OrganizationCartLink orgId={orgId} orgLabel={org.acronym || org.name} cartCount={cartCount} />
    </>
  );
}

function StorefrontSkeleton() {
  const block = "rounded bg-[#D5E8D0]";

  return (
    <>
      <p role="status" className="sr-only">Loading organization and products…</p>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        <div className={bannerClass} />
        <div className={headerClass}>
          <div className={`${logoClass} ring-2 ring-[#FCFCFC]`} />
          <div className="min-w-0 flex-1 py-3">
            <div className={`${block} h-[clamp(1.8rem,4.5vw,4.5rem)] w-3/4 max-w-md`} />
            <div className={`${block} mt-2 h-4 w-1/2 max-w-xs lg:h-6`} />
          </div>
        </div>
        <div className="mx-auto w-full max-w-[1600px] px-5 pb-24 pt-8 sm:px-8 lg:pb-36">
          <div className="mb-8 flex flex-wrap gap-2.5 lg:mb-9 lg:gap-3.5">
            {[64, 96, 88, 104, 80, 92].map((width) => (
              <div key={width} className="h-10 rounded-full bg-[#D5E8D0]" style={{ width }} />
            ))}
          </div>
          <div className="mx-auto max-w-[1230px]">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className={`${block} h-7 w-36`} />
              <div className="h-10 w-24 rounded-full bg-[#D5E8D0]" />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 lg:gap-4">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className={productCardClass}>
                  <div className={productImageClass} />
                  <div className={`${block} ml-auto mt-1.5 h-[15px] w-1/3`} />
                  <div className={`${block} mx-auto mt-1.5 h-5 w-2/3`} />
                  <div className={`${block} mx-auto mt-0.5 h-4 w-1/3`} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default function StudentOrganizationPage({ params }: { params: Params }) {
  return (
    <main className="min-h-screen bg-[#FCFCFC] pt-24 md:pt-0">
      <Suspense fallback={<StorefrontSkeleton />}>
        <Storefront params={params} />
      </Suspense>
    </main>
  );
}
