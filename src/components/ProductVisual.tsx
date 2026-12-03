import { useState } from 'react';

interface ProductVisualProps {
  imageUrl?: string;
  name: string;
  categorySlug?: string;
  brand?: string;
  className?: string;
}

export function ProductVisual({
  imageUrl,
  name,
  categorySlug = '',
  brand = '',
  className = '',
}: ProductVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imageUrl && !imgFailed) {
    return (
      <img
        src={imageUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  // Bespoke studio-style SVG packaging illustration for secondary SKUs
  const palette = categorySlug.includes('dal')
    ? { bg: 'from-slate-50 to-blue-50/60', accent: '#1D4ED8', fill: '#FEF3C7', stroke: '#D97706', label: 'PULSES' }
    : categorySlug.includes('dairy') || name.toLowerCase().includes('tea')
      ? { bg: 'from-slate-50 to-sky-50/70', accent: '#0369A1', fill: '#E0F2FE', stroke: '#0284C7', label: 'PANTRY' }
      : categorySlug.includes('snack') || name.toLowerCase().includes('almond')
        ? { bg: 'from-slate-50 to-indigo-50/60', accent: '#1E40AF', fill: '#FEF9C3', stroke: '#CA8A04', label: 'DRY FRUITS' }
        : categorySlug.includes('home')
          ? { bg: 'from-slate-50 to-blue-50/80', accent: '#1D4ED8', fill: '#DBEAFE', stroke: '#2563EB', label: 'HOME CARE' }
          : { bg: 'from-slate-50 to-blue-50/50', accent: '#1D4ED8', fill: '#EFF6FF', stroke: '#3B82F6', label: 'ESSENTIALS' };

  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br ${palette.bg} p-4 select-none ${className}`}
    >
      <svg viewBox="0 0 120 120" className="h-24 w-24 drop-shadow-sm" aria-hidden="true">
        {/* Minimalist Grocery Stand-up Pouch / Jar SVG */}
        <rect x="26" y="18" width="68" height="84" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
        <path d="M26 30 H94" stroke="#E2E8F0" strokeWidth="1.5" />
        <rect x="34" y="40" width="52" height="44" rx="6" fill={palette.fill} stroke={palette.stroke} strokeWidth="1.5" />
        <circle cx="60" cy="56" r="9" fill={palette.accent} opacity="0.15" />
        <circle cx="60" cy="56" r="4.5" fill={palette.accent} />
        <rect x="42" y="70" width="36" height="4" rx="2" fill={palette.accent} opacity="0.7" />
        <rect x="48" y="77" width="24" height="3" rx="1.5" fill="#64748B" opacity="0.5" />
      </svg>
      <span className="mt-1.5 text-[10px] font-semibold tracking-widest text-slate-400 uppercase">
        {brand || palette.label}
      </span>
    </div>
  );
}
