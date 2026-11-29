// Figma Page: Student - ORDER Product Details Page
// Only regular (order) products have this page. Pre-order products get a 404.

import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import ProductOverview from "@/src/components/ui/studentUi/productDetails/ProductOverview";
import ProductReviews from "@/src/components/ui/studentUi/productDetails/ProductReviews";
import { createClient } from "@/src/lib/supabase/server";
import { getOrgCartCount, getProductDetails } from "@/src/services/productDetailsService";

export const metadata = {
  title: "Product Details Page",
};

type Params = Promise<{ productId: string }>;

async function Product({ params }: { params: Params }) {
  await connection();
  const { productId } = await params;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const product = await getProductDetails(supabase, decodeURIComponent(productId));
  if (!product || product.isPreOrder) notFound();

  const cartCount = await getOrgCartCount(supabase, user.id, product.organization.id);

  return (
    <>
      <title>{`${product.name}`}</title>
      <ProductOverview product={product} initialCartCount={cartCount} />

      <div className="font-body text-[#2F4531] lg:w-[737.5px]">
        <section aria-labelledby="description-heading" className="mt-[32px]">
          <h2 id="description-heading" className="pl-2 font-heading text-[19px] leading-[26.5px] lg:text-[24px]">Description</h2>
          <div className="mt-[12.5px] min-h-[156px] rounded-[5px] bg-[#B9D9A8] px-[20px] pb-10 pt-[32.5px] lg:ml-[1px] lg:min-h-[243px] lg:w-[727px]">
            <p className="whitespace-pre-line text-[12px] [overflow-wrap:anywhere] lg:text-[15px]">
              {product.description?.trim() || "No description yet."}
            </p>
          </div>
        </section>

        {product.isShirt && (
          <section aria-labelledby="size-chart-heading" className="mt-[32px]">
            <h2 id="size-chart-heading" className="pl-[3.5px] font-heading text-[19px] leading-[26.5px] lg:text-[24px]">Size Chart</h2>
            <div className="mt-[12.5px] grid min-h-[156px] place-items-center overflow-hidden rounded-[5px] bg-[#B9D9A8] lg:min-h-[243px] lg:w-[727px]">
              {product.sizeChartUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
                <img src={product.sizeChartUrl} alt={`${product.name} size chart`} className="max-h-[360px] w-full object-contain" />
              ) : (
                <p className="text-[12px] text-[#69856C]">No size chart provided.</p>
              )}
            </div>
          </section>
        )}

        <div className="mt-[32px] pb-[108px] lg:pb-[205px]">
          <ProductReviews reviews={product.reviews} />
        </div>
      </div>
    </>
  );
}

function ProductSkeleton() {
  return (
    <div role="status" aria-label="Loading product" className="grid animate-pulse gap-8 md:grid-cols-2 md:gap-12">
      <div className="aspect-[4/5] rounded-md bg-[#B9D8A6]" />
      <div className="space-y-3">
        <div className="h-3 w-1/3 rounded bg-[#D4EBC8]" />
        <div className="h-8 w-2/3 rounded bg-[#D4EBC8]" />
        <div className="h-5 w-1/4 rounded bg-[#D4EBC8]" />
        <div className="h-24 rounded bg-[#E6F8DF]" />
        <div className="h-10 rounded bg-[#D4EBC8]" />
        <div className="h-10 rounded bg-[#D4EBC8]" />
      </div>
    </div>
  );
}

export default function ProductPage({ params }: { params: Params }) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-white to-[#E4FFCB]">
      {/* Figma: Student - ORDER Product Details Page (content starts 196px in, 1434px wide) */}
      <div className="mx-auto w-full max-w-[917px] px-5 pt-10 lg:pl-0 lg:pr-[56.5px] lg:pt-[66px]">
        <Suspense fallback={<ProductSkeleton />}>
          <Product params={params} />
        </Suspense>
      </div>
    </main>
  );
}
