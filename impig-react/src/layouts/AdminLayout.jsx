import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import TopBar from "../components/TopBar";
import Sidebar from "../components/Sidebar";
import Button from "../components/Button";
import Modal from "../components/Modal";

export default function AdminLayout({
  roleLabel,
  user,
  items,
  page,
  title,
  badge,
  theme,
  onTheme,
  onLogout,
  children,
}) {
  const headerRef = useRef(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [navOpen, setNavOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    const update = () => setHeaderHeight(header.getBoundingClientRect().height);
    const observer = new ResizeObserver(update);
    observer.observe(header);
    update();

    return () => observer.disconnect();
  }, []);

  const closeNav = useCallback(() => setNavOpen(false), []);

  // Screen readers and keyboard users: name the page in the tab title and move focus to its heading on navigation.
  const headingRef = useRef(null);
  const previousTitle = useRef(title);
  useEffect(() => {
    document.title = `${title} · IMPIG`;
    if (previousTitle.current !== title) {
      headingRef.current?.focus({ preventScroll: true });
      previousTitle.current = title;
    }
  }, [title]);

  return (
    <>
      <a
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          headingRef.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-2 focus:font-semibold focus:text-accent-ink"
      >
        Skip to main content
      </a>
      <div ref={headerRef} className="sticky top-0 z-40">
        <div className="hazard" />
        <TopBar
          roleLabel={roleLabel}
          theme={theme}
          onTheme={onTheme}
          navOpen={navOpen}
          onNav={() => setNavOpen(!navOpen)}
        />
      </div>

      <div className="grid min-h-dvh lg:grid-cols-[232px_minmax(0,1fr)]">
        <Sidebar
          items={items}
          page={page}
          badge={badge}
          open={navOpen}
          onClose={closeNav}
          onLogout={() => setConfirmLogout(true)}
          topOffset={headerHeight}
        />

        <main id="main-content" className="w-full max-w-none min-w-0 p-4 md:p-[22px] lg:col-start-2">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="m-0 font-display text-[28px] leading-[1.1] font-bold outline-none md:text-[32px]"
            >
              {title}
            </h1>

            <div className="sm:ml-auto sm:text-right">
              <div className="text-base text-muted sm:text-lg">
                {user.name}, {user.pos}
              </div>
              <div className="text-sm text-muted">
                {new Date().toLocaleDateString("en-PH", {
                  weekday: "long",
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </div>
            </div>
          </div>

          {children}
        </main>
      </div>

      <Modal
        open={confirmLogout}
        title="Log out?"
        onClose={() => setConfirmLogout(false)}
      >
        <p className="m-0 mb-4 text-muted">Are you sure you want to log out?</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setConfirmLogout(false)}>Cancel</Button>
          <Button
            variant="warning"
            onClick={() => {
              setConfirmLogout(false);
              onLogout();
            }}
          >
            Yes, log out
          </Button>
        </div>
      </Modal>
    </>
  );
}
