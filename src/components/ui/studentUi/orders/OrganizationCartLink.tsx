import Link from "next/link";
import { MdShoppingCart } from "react-icons/md";

export default function OrganizationCartLink({ orgId, orgLabel, cartCount }: { orgId: string; orgLabel: string; cartCount: number }) {
  return (
    <Link
      href={`/cart?org=${orgId}`}
      className="group fixed bottom-above-footer left-4 z-40 flex items-center font-body transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432] motion-reduce:hover:scale-100 lg:left-[51.5px]"
    >
      <span className="relative z-10 grid size-[57.5px] place-items-center rounded-full bg-[#2F4531] text-white shadow-[0px_4px_8px_rgba(0,0,0,0.3)] lg:h-[87px] lg:w-[90px]">
        <MdShoppingCart aria-hidden="true" className="size-[35px] lg:size-[54px]" />
        <span className="absolute -top-1 right-[1px] grid size-[21.5px] place-items-center rounded-full border-2 border-[#2F4531] bg-[#F5FEF2] text-[12px] font-extrabold text-[#4B6644] lg:-top-2 lg:right-[-4px] lg:size-[30.5px] lg:text-[17px]">
          {cartCount > 99 ? "99+" : cartCount}
        </span>
      </span>
      <span className="-ml-[33.5px] flex h-[45.5px] w-[132px] flex-col items-center justify-center rounded-[30px] border border-[#C0BFBF] bg-[#F5FEF2] pl-[33.5px] text-center text-[12px] font-extrabold leading-tight text-[#4B6644]/80 lg:-ml-[63.5px] lg:h-[70px] lg:w-[198px] lg:pl-[63.5px] lg:text-[14.5px]">
        <span>{orgLabel}</span>
        <span>Cart</span>
        <span className="sr-only">, {cartCount} item{cartCount === 1 ? "" : "s"}</span>
      </span>
    </Link>
  );
}
