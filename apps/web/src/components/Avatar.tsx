const AVATAR_TONES = [
  'bg-[#DCE8FB] text-[#1F4E99]',
  'bg-[#DDF1E6] text-[#17724A]',
  'bg-[#FBEBCB] text-[#8A5A00]',
  'bg-[#FAE0E0] text-[#9F2A1E]',
] as const;

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

function hashToneIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return hash % AVATAR_TONES.length;
}

export function Avatar({
  name,
  size = 'md',
  toneIndex,
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  toneIndex?: number;
}) {
  const tone = AVATAR_TONES[(toneIndex ?? hashToneIndex(name)) % AVATAR_TONES.length];
  const dims =
    size === 'sm'
      ? 'w-[34px] h-[34px] text-[12px]'
      : size === 'lg'
        ? 'w-11 h-11 text-[14px]'
        : 'w-[38px] h-[38px] text-[13px]';

  return (
    <span
      aria-hidden="true"
      className={`${dims} ${tone} rounded-full inline-grid place-items-center font-semibold shrink-0 select-none`}
    >
      {getInitials(name)}
    </span>
  );
}

export function StartupBadge({ name }: { name: string }) {
  const letter = name.trim().charAt(0).toUpperCase() || 'S';
  return (
    <span
      aria-hidden="true"
      className="w-[26px] h-[26px] rounded-[8px] inline-grid place-items-center bg-[#EDF1F6] text-ink font-bold text-[12px] shrink-0 select-none"
    >
      {letter}
    </span>
  );
}
