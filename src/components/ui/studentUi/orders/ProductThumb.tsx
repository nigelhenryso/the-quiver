/** Square product photo with a plain placeholder when there's none. */
export default function ProductThumb({ url, alt = "", size = "size-16 sm:size-20" }: { url: string | null; alt?: string; size?: string }) {
  return (
    <div className={`${size} shrink-0 overflow-hidden rounded bg-[#B9D8A6]`}>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
        <img src={url} alt={alt} className="size-full object-cover" />
      )}
    </div>
  );
}
