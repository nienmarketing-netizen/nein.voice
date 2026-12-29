interface BrandWordmarkProps {
  className?: string;
  dotClassName?: string;
}

export function BrandWordmark({
  className = 'text-xl sm:text-2xl text-[#111111]',
  dotClassName = 'text-[#C81E1E]',
}: BrandWordmarkProps) {
  return (
    <span
      className={`inline-block font-sans normal-case leading-none whitespace-nowrap ${className}`}
    >
      <span className="font-extrabold tracking-[-0.035em]">nein</span>
      <span className={`font-extrabold ${dotClassName}`}>.</span>{' '}
      <span className="font-medium tracking-[-0.02em]">Voice</span>
    </span>
  );
}
