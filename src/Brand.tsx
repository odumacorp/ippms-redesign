import { initials } from "./branding";

/** Square brand tile: the uploaded logo, or a gold badge with initials. */
export function BrandMark({ logo, text, size = 38 }: { logo: string | null; text: string; size?: number }) {
  return (
    <span className={`bmark ${logo ? "has-img" : ""}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }}>
      {logo ? <img src={logo} alt="" /> : initials(text)}
    </span>
  );
}
