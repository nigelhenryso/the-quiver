import { MdStarRate } from "react-icons/md";

/** Five stars, each filled by its exact share of the rating (4.5 → four and a half), with an optional "(4.5)" label. Figma: material-symbols:star-rounded. */
export default function StarRating({
  rating,
  reviewCount,
  size = 14,
  showLabel = true,
  labelClassName = "ml-2 text-xs text-[#2F4531]",
  emptyLabel = "No reviews yet",
}: {
  rating: number | null;
  reviewCount?: number;
  size?: number;
  showLabel?: boolean;
  labelClassName?: string;
  emptyLabel?: string;
}) {
  const value = Math.min(5, Math.max(0, rating ?? 0));
  const label = rating === null
    ? emptyLabel
    : `${rating.toFixed(1)} out of 5${reviewCount === undefined ? "" : `, ${reviewCount} review${reviewCount === 1 ? "" : "s"}`}`;

  return (
    <div className="flex items-center font-body">
      <span role="img" aria-label={label} className="flex items-center">
        {Array.from({ length: 5 }, (_, index) => (
          <span key={index} aria-hidden="true" className="relative inline-block" style={{ width: size, height: size }}>
            <MdStarRate size={size} color="#C9DCC8" className="absolute inset-0" />
            {/* Green star clipped to this star's share of the rating. */}
            <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${Math.min(1, Math.max(0, value - index)) * 100}%` }}>
              <MdStarRate size={size} color="#00B775" className="max-w-none" />
            </span>
          </span>
        ))}
      </span>
      {showLabel && (
        <span aria-hidden="true" className={labelClassName}>
          {rating === null
            ? emptyLabel
            : <>({rating.toFixed(1)}){reviewCount !== undefined && <> · {reviewCount} review{reviewCount === 1 ? "" : "s"}</>}</>}
        </span>
      )}
    </div>
  );
}
