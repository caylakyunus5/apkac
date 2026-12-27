type Props = { slug: string; title: string; hasIcon: boolean; accent: string; version: number; className?: string };

export function SiteIcon({ slug, title, hasIcon, accent, version, className = "size-14" }: Props) {
  if (hasIcon) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/sites/${slug}/icon?v=${version}`} alt="" className={`${className} shrink-0 rounded-[22%] object-contain`} />;
  }
  return (
    <span
      aria-hidden
      className={`${className} grid shrink-0 place-items-center rounded-[22%] font-display text-2xl font-bold text-white`}
      style={{ background: accent }}
    >
      {title.charAt(0).toLocaleUpperCase("tr")}
    </span>
  );
}
