import { Palette, PackageOpen, type LucideIcon } from "lucide-react";

// UI-only symbols. The route registry remains the source of labels, order and fallback icons.
const silhouettes = {
  home: <>
    <path d="M3 10.6c0-.96.43-1.87 1.18-2.48l6.17-5a2.62 2.62 0 0 1 3.3 0l6.17 5A3.2 3.2 0 0 1 21 10.6v7.56A2.84 2.84 0 0 1 18.16 21h-3.5v-6.15c0-.78-.63-1.4-1.4-1.4h-2.52c-.77 0-1.4.62-1.4 1.4V21h-3.5A2.84 2.84 0 0 1 3 18.16Z"/>
  </>,
  journal: <>
    <rect x="4.5" y="2.5" width="16.1" height="19" rx="3.4"/>
    <path className="glyph-detail" d="M10 8.3h6.3M10 12.1h4.1"/>
    <path className="glyph-binding" d="M2.4 7h3.9M2.4 12h3.9M2.4 17h3.9"/>
  </>,
  timeline: <>
    <path className="glyph-rule" d="M1.75 12h20.5M6.75 8v4m10.5 0v4"/>
    <rect x="2.75" y="2.75" width="8" height="5.25" rx="1.7"/>
    <rect x="13.25" y="16" width="8" height="5.25" rx="1.7"/>
    <circle cx="6.75" cy="12" r="1.55" fill="currentColor" stroke="none"/>
    <circle cx="17.25" cy="12" r="1.55" fill="currentColor" stroke="none"/>
  </>,
};

const alternatives: Record<string, LucideIcon> = { studio: Palette, materials: PackageOpen };

export function NavigationGlyph({ name, fallback }: { name: string; fallback: LucideIcon }) {
  if (Object.prototype.hasOwnProperty.call(silhouettes, name)) {
    return <svg data-nav-glyph={name} aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
      {silhouettes[name as keyof typeof silhouettes]}
    </svg>;
  }
  const Icon = alternatives[name] ?? fallback;
  return <Icon data-nav-glyph={name} size={22} aria-hidden="true"/>;
}
