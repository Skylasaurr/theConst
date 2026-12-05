export default function KpiGrid({ children, className = "" }) {
  return (
    <div className={`grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] overflow-hidden rounded-md border border-line bg-surface ${className}`}>
      {children}
    </div>
  );
}
