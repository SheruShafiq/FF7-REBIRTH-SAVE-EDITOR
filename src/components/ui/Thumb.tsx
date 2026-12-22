import { thumbSrc } from "./thumbSrc";

/** Small decorative picture next to a name. */
export function Thumb({ src, className }: { src: string; className?: string }) {
  return <img className={className} src={thumbSrc(src)} alt="" loading="lazy" decoding="async" />;
}
