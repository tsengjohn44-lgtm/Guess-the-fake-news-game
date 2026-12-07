type AvatarSize = 'sm' | 'md' | 'lg';

type AvatarProps = {
  emoji: string;
  /** CSS color, usually a var(--cast-n) from castColors. */
  color: string;
  size?: AvatarSize;
};

const SIZES: Record<AvatarSize, string> = {
  sm: 'h-6 w-6 text-sm',
  md: 'h-8 w-8 text-lg',
  lg: 'h-10 w-10 text-xl',
};

/** Emoji in a circle tinted with the character's color. Decorative: names carry the meaning. */
export const Avatar = ({ emoji, color, size = 'md' }: AvatarProps) => (
  <span
    aria-hidden="true"
    className={`inline-flex shrink-0 select-none items-center justify-center rounded-full leading-none ${SIZES[size]}`}
    style={{
      backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`,
      boxShadow: `inset 0 0 0 1.5px color-mix(in srgb, ${color} 45%, transparent)`,
    }}
  >
    {emoji}
  </span>
);
