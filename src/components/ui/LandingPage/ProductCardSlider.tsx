'use client';

import { useEffect, useState } from 'react';
import HomeProductCard from '../studentUi/home/productCard';
import { getFeaturedProducts } from '@/src/actions/landingActions';
import type { HomeProduct } from '@/src/types/StudentDashboard';

export type Product = HomeProduct;

interface ProductCardSliderProps {
  /** Products to show; when left out, random published products are loaded from the database. */
  products?: Product[];
}

export const ProductCardSlider = ({
  products: givenProducts,
}: ProductCardSliderProps) => {
  const [currentPage, setCurrentPage] = useState(0);
  const [loadedProducts, setLoadedProducts] = useState<Product[]>([]);

  useEffect(() => {
    if (givenProducts) return;
    let cancelled = false;
    void getFeaturedProducts().then((featured) => {
      if (!cancelled) setLoadedProducts(featured);
    });
    return () => { cancelled = true; };
  }, [givenProducts]);

  const products = givenProducts ?? loadedProducts;

  const productsPerPage = 3;
  const pageCount = Math.ceil(products.length / productsPerPage);

  const pages = Array.from({ length: pageCount }, (_, index) =>
    products.slice(
      index * productsPerPage,
      (index + 1) * productsPerPage,
    ),
  );

  /** Goes to the next page of products; stops at the last page. */
  const nextPage = () => {
    setCurrentPage((page) => Math.min(page + 1, pageCount - 1));
  };

  /** Goes to the previous page of products; stops at the first page. */
  const previousPage = () => {
    setCurrentPage((page) => Math.max(page - 1, 0));
  };

  if (pageCount === 0) {
    return null;
  }

  return (
    <section className="w-full min-w-0 py-8">
      <div className="relative mx-auto w-full max-w-[900px]">
        <button type="button"
          onClick={previousPage}
          disabled={currentPage === 0}
          aria-label="Previous products"
          className="absolute left-0 top-1/2 z-10 flex h-[24px] w-[24px] -translate-y-1/2 items-center justify-center rounded-full bg-[#244A36] text-white shadow-md transition hover:bg-[#3C7657] disabled:cursor-not-allowed disabled:opacity-30"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M15 4L7 12L15 20"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {/* Product slider viewport (px-8 keeps cards clear of the arrow buttons) */}
        <div className="w-full px-8">
        {/* Inner: clips the other pages */}
        <div className="w-full overflow-hidden py-4">
          {/* Sliding track */}
          <div
            className="flex transition-transform duration-500 ease-in-out"
            style={{
              transform: `translateX(-${currentPage * 100}%)`,
            }}
          >
            {pages.map((page, pageIndex) => (
              <div
                key={pageIndex}
                className="grid w-full min-w-0 flex-[0_0_100%] grid-cols-3 justify-items-center gap-2 px-1 sm:gap-4"
              >
                {page.map((product) => (
                  <div key={product.id} className="w-full min-w-0 max-w-[204px]">
                    <HomeProductCard product={product} linked={false} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

        {/* Next button */}
        <button
          type="button"
          onClick={nextPage}
          disabled={currentPage >= pageCount - 1}
          aria-label="Next products"
          className="absolute right-0 top-1/2 z-10 flex h-[24px] w-[24px] -translate-y-1/2 items-center justify-center rounded-full bg-[#244A36] text-white shadow-md transition hover:bg-[#3C7657] disabled:cursor-not-allowed disabled:opacity-30"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M9 4L17 12L9 20"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </section>
  );
};
