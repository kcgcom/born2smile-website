export function NaverBookingIcon({
  size = 20,
  variant = "default",
}: {
  size?: number;
  variant?: "default" | "inverted";
}) {
  if (variant === "inverted") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        className="shrink-0"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M13.27 10.6L6.49 1H1v18h5.73V9.4L13.51 19H19V1h-5.73z" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      className="shrink-0 rounded bg-white p-0.5"
      fill="#03C75A"
      aria-hidden="true"
    >
      <path d="M13.27 10.6L6.49 1H1v18h5.73V9.4L13.51 19H19V1h-5.73z" />
    </svg>
  );
}
