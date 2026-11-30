export const PRINT_CSS = `@media print {
  #main-nav, header, .hazard, .no-print { display: none !important; }
  main { grid-column: 1 / -1 !important; max-width: none !important; }
  body { background: #fff !important; }
}`
