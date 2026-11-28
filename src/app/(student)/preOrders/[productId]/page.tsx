// Pre-order product page — placeholder: shows only the product's id for now.

import { Suspense } from "react";

export const metadata = {
  title: "Pre-Order | The Quiver",
};

type Params = Promise<{ productId: string }>;

async function ProductId({ params }: { params: Params }) {
  const { productId } = await params;
  return <p>{decodeURIComponent(productId)}</p>;
}

export default function PreOrderProductPage({ params }: { params: Params }) {
  return (
    <Suspense>
      <ProductId params={params} />
    </Suspense>
  );
}
