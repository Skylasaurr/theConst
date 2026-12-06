import { useCallback, useEffect, useState } from "react";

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

  useEffect(() => {
    if (signedIn && hash !== page) window.history.replaceState(null, "", `#/${page}`);
  }, [signedIn, hash, page]);

  const navigate = useCallback((id) => {
    if (readHash() !== id) window.location.hash = `/${id}`;
  }, []);

  const resetRoute = useCallback(() => {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setHash("");
  }, []);

  return { page, navigate, resetRoute };
}
