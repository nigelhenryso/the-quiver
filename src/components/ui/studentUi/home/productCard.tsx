import Link from "next/link";
import { MdStarRate } from "react-icons/md";
import type { HomeProduct } from "@/src/types/StudentDashboard";
import { productCardClass, productImageClass } from "./carouselStyles";

const cardClass = `${productCardClass} relative font-body transition-all duration-200 ease-in-out hover:border-[#004D31] hover:shadow-lg motion-safe:hover:scale-105 text-[#506552] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432]`;

export default function HomeProductCard({ product, preOrderBadge = false }: { product: HomeProduct; preOrderBadge?: boolean }) {
  if (product.isPreOrder && !product.isPreOrderOpen) {
    return <div className={cardClass}><CardContent product={product} preOrderBadge={preOrderBadge} /></div>;
  }

  return (
    <Link href={`/${product.isPreOrder ? "preOrderProducts" : "products"}/${encodeURIComponent(product.id)}`} className={cardClass}>
      <CardContent product={product} preOrderBadge={preOrderBadge} />
    </Link>
  );
}

function CardContent({ product, preOrderBadge = false }: { product: HomeProduct; preOrderBadge?: boolean }) {
  return (
    <>
      {preOrderBadge ? (
        <span className="absolute left-1 top-3 z-10 rounded-full bg-[#244432] px-2 py-1 text-[9px] font-bold text-white">PRE-ORDER</span>
      ) : product.isPreOrderOpen && (
        <span className="absolute left-0 top-3 z-10 rounded-r-md bg-[#76CC2A] px-2 py-0.5 text-[10px] font-bold text-white shadow-[1px_2px_4px_#233B2540]">
          Pre-Orders opened!
        </span>
      )}
      {product.imgDir ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.imgDir} alt="" loading="lazy" decoding="async" className={productImageClass} />
      ) : (
        <div aria-hidden="true" className={productImageClass} />
      )}

      <div className="mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[10px]">
        <span className="shrink-0">
          {product.rating == null ? (
            <span className="leading-none italic text-[#506552]/50">No ratings yet</span>
          ) : (
            <span
              className="flex items-center gap-px leading-none"
              aria-label={`Rated ${product.rating.toFixed(1)} out of 5 from ${product.reviewCount ?? 0} review${product.reviewCount === 1 ? "" : "s"}`}
            >
              <MdStarRate aria-hidden="true" size={12} color="#00B775" className="block shrink-0 -translate-y-px" />
              <span aria-hidden="true" className="flex items-center leading-none">
                <span>{product.rating.toFixed(1)}</span>
                <span className="mx-1 h-2 w-px bg-current opacity-40" />
                <span>{product.reviewCount ?? 0} review{product.reviewCount === 1 ? "" : "s"}</span>
              </span>
            </span>
          )}
        </span>
        <span className="ml-auto min-w-0 max-w-full text-right italic [overflow-wrap:anywhere]">
          {product.orgName}
        </span>
      </div>

      <h4 className="mt-1.5 truncate text-center text-sm font-bold">
        {product.productName}
      </h4>
      <p className="mt-0.5 text-center text-xs">₱{product.price.toFixed(2)}</p>
    </>
  );
}
