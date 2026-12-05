import { useCallback, useEffect, useState } from "react";

// Minimal hash router (#/inventory). Hash URLs work on GitHub Pages without server rewrites,
// give working back/forward buttons, keep the current page on refresh and allow bookmarks.
const readHash = () => window.location.hash.replace(/^#\/?/, "");

export default function useHashRoute(allowed, fallback = "dash") {
  const [hash, setHash] = useState(readHash);

  useEffect(() => {
    const onChange = () => setHash(readHash());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const signedIn = allowed.length > 0;
  const page = allowed.includes(hash) ? hash : fallback;

  // Once signed in, replace an empty or forbidden hash with the real page (no extra history entry).
  useEffect(() => {
    if (signedIn && hash !== page) window.history.replaceState(null, "", `#/${page}`);
  }, [signedIn, hash, page]);

  const navigate = useCallback((id) => {
    if (readHash() !== id) window.location.hash = `/${id}`;
  }, []);

  /** Forget the current page (used on sign-out so the next user starts at the dashboard). */
  const resetRoute = useCallback(() => {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setHash("");
  }, []);

  return { page, navigate, resetRoute };
}
