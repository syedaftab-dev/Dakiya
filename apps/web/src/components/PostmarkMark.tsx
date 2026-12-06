interface PostmarkMarkProps {
  label: string | number;
  tone?: 'postmark' | 'stamp';
  size?: number;
  rotate?: boolean;
}

export function PostmarkMark({
  label,
  tone = 'postmark',
  size = 30,
  rotate = true,
}: PostmarkMarkProps) {
  const stroke = tone === 'postmark' ? '#C0392B' : '#1F5FBF';
  const fill = tone === 'postmark' ? '#B03226' : '#1F5FBF';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      aria-label={`Rank ${label}`}
      className="shrink-0 select-none"
      style={{ transform: rotate ? 'rotate(-6deg)' : 'none' }}
    >
      <circle cx="18" cy="18" r="16.5" fill="#FFFFFF" stroke={stroke} strokeWidth="1.2" />
      <circle cx="18" cy="18" r="13" fill="none" stroke={stroke} strokeWidth="1" />
      <text
        x="18"
        y="22"
        textAnchor="middle"
        fontSize="12"
        fontWeight="600"
        fill={fill}
        fontFamily="Hanken Grotesk, sans-serif"
      >
        {label}
      </text>
    </svg>
  );
}
