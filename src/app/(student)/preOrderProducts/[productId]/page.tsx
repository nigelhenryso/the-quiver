import ProductDetailsPage from "@/src/components/ui/studentUi/productDetails/ProductDetailsPage";

export const metadata = { title: "Pre-Order Product | The Quiver" };

export default function PreOrderProductPage({ params }: { params: Promise<{ productId: string }> }) {
  return <ProductDetailsPage params={params} preOrder />;
}
