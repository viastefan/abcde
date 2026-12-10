/**
 * Linien-Icons für die Website — gleicher Strich-Stil wie die
 * Aufgaben-Icons der App (src/lib/taskicons.tsx): 24er-Raster,
 * runde Kappen, nur Kontur in currentColor.
 */
function Base({ children }: { children: React.ReactNode }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export const IconPin = () => (
  <Base>
    <path d="M12 21s-6.5-5.4-6.5-10.4A6.5 6.5 0 0 1 12 4a6.5 6.5 0 0 1 6.5 6.6C18.5 15.6 12 21 12 21Z" />
    <circle cx="12" cy="10.5" r="2.3" />
  </Base>
);

export const IconPause = () => (
  <Base>
    <circle cx="12" cy="12" r="8.2" />
    <path d="M10 9v6M14 9v6" />
  </Base>
);

export const IconStory = () => (
  <Base>
    <path d="M4 6.5h16M4 12h16M4 17.5h10" />
    <circle cx="4" cy="6.5" r="0.6" fill="currentColor" />
    <circle cx="4" cy="12" r="0.6" fill="currentColor" />
    <circle cx="4" cy="17.5" r="0.6" fill="currentColor" />
  </Base>
);

export const IconWalk = () => (
  <Base>
    <rect x="5" y="4.5" width="14" height="16" rx="2.5" />
    <path d="M9 4.5a3 3 0 0 1 6 0" />
    <path d="M8.8 14.2l2.2 2.2 4.2-4.4" />
  </Base>
);

export const IconTasks = () => (
  <Base>
    <rect x="4" y="4" width="16" height="16" rx="3.5" />
    <path d="M8.5 12.2l2.4 2.4 4.6-5" />
  </Base>
);

export const IconCompany = () => (
  <Base>
    <circle cx="9" cy="8.5" r="3.2" />
    <path d="M3.8 19.5c.6-3 2.6-4.5 5.2-4.5s4.6 1.5 5.2 4.5" />
    <path d="M15.5 5.7a3.2 3.2 0 0 1 0 5.9M17.8 15.3c1.4.7 2.2 2 2.5 4.2" />
  </Base>
);

export const IconCalendar = () => (
  <Base>
    <rect x="4" y="5.5" width="16" height="15" rx="2.5" />
    <path d="M4 10h16M8 3.8v3.4M16 3.8v3.4" />
  </Base>
);

export const IconInvoice = () => (
  <Base>
    <path d="M7 3.8h7.5L19 8.3v12H7z" />
    <path d="M14.3 3.8v4.7H19" />
    <path d="M9.8 13h4.4M9.8 16.4h4.4" />
  </Base>
);

export const IconComposer = () => (
  <Base>
    <path d="M12 4l1.7 4.3L18 10l-4.3 1.7L12 16l-1.7-4.3L6 10l4.3-1.7z" />
    <path d="M18.6 15.8l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
  </Base>
);

export const IconPhone = () => (
  <Base>
    <rect x="7" y="3.5" width="10" height="17" rx="2.5" />
    <path d="M10.5 17.8h3" />
  </Base>
);

export const IconGlobe = () => (
  <Base>
    <circle cx="12" cy="12" r="8.2" />
    <path d="M3.8 12h16.4M12 3.8c2.4 2.3 3.5 5 3.5 8.2s-1.1 5.9-3.5 8.2c-2.4-2.3-3.5-5-3.5-8.2s1.1-5.9 3.5-8.2Z" />
  </Base>
);
