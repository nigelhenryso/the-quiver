import ProductDetailsPage from "@/src/components/ui/studentUi/productDetails/ProductDetailsPage";

export const metadata = { title: "Product Details Page" };

export default function ProductPage({ params }: { params: Promise<{ productId: string }> }) {
  return <ProductDetailsPage params={params} />;
}
