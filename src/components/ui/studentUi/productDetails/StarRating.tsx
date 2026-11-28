import { MdStarRate } from "react-icons/md";

/** Five stars (filled to the nearest whole star) with an optional "(4.5)" label. Figma: material-symbols:star-rounded. */
export default function StarRating({
  rating,
  reviewCount,
  size = 14,
  showLabel = true,
  labelClassName = "ml-2 text-xs text-[#2F4531]",
}: {
  rating: number | null;
  reviewCount?: number;
  size?: number;
  showLabel?: boolean;
  labelClassName?: string;
}) {
  const filled = Math.round(rating ?? 0);
  const label = rating === null
    ? "No reviews yet"
    : `${rating.toFixed(1)} out of 5${reviewCount === undefined ? "" : `, ${reviewCount} review${reviewCount === 1 ? "" : "s"}`}`;

  return (
    <div className="flex items-center font-body">
      <span role="img" aria-label={label} className="flex items-center">
        {Array.from({ length: 5 }, (_, index) => (
          <MdStarRate key={index} aria-hidden="true" size={size} color={index < filled ? "#00B775" : "#C9DCC8"} />
        ))}
      </span>
      {showLabel && (
        <span aria-hidden="true" className={labelClassName}>
          {rating === null
            ? "No reviews yet"
            : <>({rating.toFixed(1)}){reviewCount !== undefined && <> · {reviewCount} review{reviewCount === 1 ? "" : "s"}</>}</>}
        </span>
      )}
    </div>
  );
}
