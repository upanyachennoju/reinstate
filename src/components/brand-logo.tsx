type BrandLogoProps = {
  iconOnly?: boolean;
};

export function BrandLogo({ iconOnly = false }: BrandLogoProps) {
  return <span className="brand-logo">
    <svg className="brand-logo-icon" viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="14" fill="#245b43"/>
      <path d="M13 15.5v-2a3 3 0 0 1 3-3h12" fill="none" stroke="#a9ccb4" strokeWidth="2.5" strokeLinecap="round"/>
      <path d="M19 15h10l6 6v3M19 15a3 3 0 0 0-3 3v15a3 3 0 0 0 3 3h8" fill="none" stroke="#f7f8f6" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M28 29h9m-4-4 4 4-4 4" fill="none" stroke="#b9dfc3" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
    {!iconOnly && <b className="brand-logo-wordmark">reinstate</b>}
  </span>;
}
