import { Suspense, type ReactNode } from "react";
import AddProductFormSkeleton from "./AddProductFormSkeleton";
import { productFormPageWidthClass } from "./productFormLayout";

export default function ProductFormPage({ title, description, children }: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="min-h-[calc(100vh-59px)] bg-[#FDFFFC] pt-7">
      <div className={productFormPageWidthClass}>
        <h1 className="font-heading mb-0 text-[32px] text-[#004D31] sm:text-[36px]">{title}</h1>
        <p className="font-body mt-0 text-[14px] text-[#5C8F78]">{description}</p>
        <div className="mt-6 border-t border-[#DDE5E0]" />
      </div>
      <Suspense fallback={<div className={`${productFormPageWidthClass} pb-16`}><AddProductFormSkeleton /></div>}>
        {children}
      </Suspense>
    </main>
  );
}
