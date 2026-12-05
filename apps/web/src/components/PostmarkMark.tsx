interface PostmarkMarkProps {
  label: string | number;
  tone?: 'postmark' | 'stamp';
  size?: number;
}

export function PostmarkMark({ label, tone = 'postmark', size = 36 }: PostmarkMarkProps) {
  const color = tone === 'postmark' ? '#B8352A' : '#1F5C8B';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-label={`Rank ${label}`}
      className="shrink-0 select-none"
      style={{ transform: 'rotate(-6deg)' }}
    >
      <circle cx="20" cy="20" r="18" fill="none" stroke={color} strokeWidth="1.25" />
      <circle cx="20" cy="20" r="14.5" fill="none" stroke={color} strokeWidth="0.9" strokeDasharray="2 1.5" />
      <text
        x="20"
        y="24"
        textAnchor="middle"
        fontSize="12"
        fontWeight="600"
        fill={color}
        fontFamily="Hanken Grotesk, sans-serif"
      >
        {label}
      </text>
    </svg>
  );
}
