import { useEffect } from "react";

const itemClass = (active) =>
  `flex w-full cursor-pointer items-center justify-between rounded px-3 py-2.5 text-left ${active ? "bg-accent font-semibold text-accent-ink" : "hover:bg-white/10"}`;

export default function Sidebar({ items, page, badge, open, onClose, onLogout, topOffset }) {
  // Escape closes the mobile drawer.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      {open && (
        <div
          className="fixed inset-x-0 bottom-0 z-20 bg-black/50 lg:hidden"
          style={{ top: topOffset }}
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      {/* Closed drawer is `invisible` below lg so its links cannot be tabbed to or read by screen readers. */}
      <nav
        id="main-nav"
        aria-label="Main"
        className={`fixed bottom-0 left-0 z-30 w-[min(15rem,85vw)] overflow-y-auto bg-steel p-3 text-steel-ink transition-[transform,visibility] lg:visible lg:z-auto lg:w-[232px] lg:translate-x-0 ${open ? "visible translate-x-0" : "invisible -translate-x-full"}`}
        style={{ top: topOffset }}
      >
        <div className="mb-3 ml-0.5 border-l-4 border-accent px-2.5 pt-1.5 pb-4">
          <b className="block font-display text-[28px] leading-none tracking-wide text-white">IMPIG</b>
          <span className="text-[13px] opacity-80">Construction Supply</span>
        </div>
        {items.map(([id, label]) =>
          id === "out" ? (
            <button key={id} type="button" onClick={() => { onClose(); onLogout(); }} className={itemClass(false)}>
              {label}
            </button>
          ) : (
            <a
              key={id}
              href={`#/${id}`}
              onClick={onClose}
              aria-current={page === id ? "page" : undefined}
              className={itemClass(page === id)}
            >
              {label}
              {id === "req" && badge > 0 && (
                <span className="rounded-full bg-bad px-[7px] text-xs font-semibold text-white">
                  <span className="sr-only">{badge} pending: </span>
                  <span aria-hidden="true">{badge}</span>
                </span>
              )}
            </a>
          ),
        )}
      </nav>
    </>
  );
}
