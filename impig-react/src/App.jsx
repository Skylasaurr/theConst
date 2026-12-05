import { lazy, Suspense, useEffect, useState } from "react";
import AdminLayout from "./layouts/AdminLayout";
import Panel from "./components/Panel";
import Toast from "./components/Toast";
import LoginPage from "./pages/LoginPage";
import Dashboard from "./pages/Dashboard";
import IWSEmployees from "./pages/IWSEmployees";
import WeeklyDtr from "./pages/WeeklyDTR";
import Expenses from "./pages/Expenses";
import Inventory from "./pages/Inventory";
import InventoryReport from "./pages/InventoryReport";
import Reports from "./pages/Reports";
import SalesReport from "./pages/SalesReport";
import RequestsPage from "./pages/RequestsPage";
import MyRequests from "./pages/MyRequests";
import POS from "./pages/POS";
import useAdminData from "./hooks/useAdminData";
import usePosCart from "./hooks/usePosCart";
import { fullName } from "./utils/format";
import { NAV, ROLES } from "./constants/navigation";
import useHashRoute from "./hooks/useHashRoute";
import { clearSession, currentUser, hasSession, logout as signOut } from "./services/apiClient";

const AttendancePage = lazy(() => import("./pages/AttendancePage"));

export default function App() {
  const [initialLoading, setInitialLoading] = useState(() => !hasSession());
  const [restoringSession, setRestoringSession] = useState(() => hasSession());
  const [initError, setInitError] = useState("");
  const [bootAttempt, setBootAttempt] = useState(0);
  const [loggedIn, setLoggedIn] = useState(false);
  const [showAttendanceKiosk, setShowAttendanceKiosk] = useState(false);
  const [sessionUser, setSessionUser] = useState(null);
  const role = sessionUser?.role;
  const items = role ? (NAV[role] ?? []) : [];
  const { page, navigate, resetRoute } = useHashRoute(items.map(([id]) => id).filter((id) => id !== "out"));
  const [requestPrefill, setRequestPrefill] = useState(null);
  const [toast, setToast] = useState("");
  const [actionErrorVisible, setActionErrorVisible] = useState(false);
  const [theme, setTheme] = useState(() =>
    matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
  );
  const data = useAdminData(!!sessionUser);
  const cart = usePosCart(data.products);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    let active = true;
    setInitError("");
    if (!hasSession()) {
      setInitialLoading(true);
      setRestoringSession(false);
      const timer = setTimeout(() => {
        if (active) setInitialLoading(false);
      }, 2500);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }

    setInitialLoading(false);
    setRestoringSession(true);
    currentUser()
      .then((account) => ({ account }))
      .catch((error) => ({ error }))
      .then((result) => {
        if (!active) return;
        if (result.account) {
          setSessionUser(result.account);
          setLoggedIn(true);
        } else if (result.error && hasSession()) {
          setInitError(result.error.message);
        } else if (result.error) {
          clearSession();
        }
        setRestoringSession(false);
      });
    return () => { active = false; };
  }, [bootAttempt]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!data.actionError) {
      setActionErrorVisible(false);
      return;
    }

    setActionErrorVisible(true);
    const fadeTimer = setTimeout(() => setActionErrorVisible(false), 5000);
    const clearTimer = setTimeout(data.clearActionError, 5500);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(clearTimer);
    };
  }, [data.actionError, data.clearActionError]);

  const logout = () => {
    cart.reset();
    resetRoute();
    setSessionUser(null);
    setLoggedIn(false);
    signOut();
  };

  useEffect(() => {
    const onSessionExpired = () => logout();
    window.addEventListener("impig:session-expired", onSessionExpired);
    return () => window.removeEventListener("impig:session-expired", onSessionExpired);
  }, [logout]);

  const user = sessionUser;
  const roleLabel = ROLES.find(([value]) => value === role)?.[1];
  const title = (items.find(([id]) => id === page) || items[0] || ["", ""])[1];

  const decide = async (req, status, reason) => {
    const saved=await data.decideRequest(req.id, status, reason);
    if(saved) setToast(`Request ${status}`);
    return saved;
  };

  const roster = data.employees.map((e) => ({
    id: e.id,
    no: e.no,
    name: fullName(e),
    pos: e.pos,
  }));

  const pendingCount = data.requests.filter((r) => r.status === "pending").length;

  const renderPage = () => {
    if (page === "dash") {
      return (
        <Dashboard role={role} user={user} data={data} onDecide={decide} onPage={navigate} />
      );
    }
    if (page === "exp") {
      return <Expenses data={data} notify={setToast} role={role} submittedBy={user.name} />;
    }
    if (page === "dtr") {
      return <IWSEmployees data={data} notify={setToast} currentUserId={user.id} />;
    }
    if (page === "inv") {
      return (
        <Inventory
          data={data}
          notify={setToast}
          role={role}
          onSendRequest={(product) => {
            setRequestPrefill({ type: "Request Restock", productId: product.id });
            navigate("req");
          }}
          readOnly={role === "cashier"}
          canDelete={role === "owner"}
        />
      );
    }
    if (page === "att") {
      return (
        <WeeklyDtr
          employee={roster[0]}
          employees={roster}
          data={data}
          onBack={() => navigate("dash")}
        />
      );
    }
    if (page === "pos" && role === "cashier") {
      return <POS data={data} cart={cart} user={user} notify={setToast} />;
    }
    if (page === "rep" && role === "owner") {
      return <Reports data={data} notify={setToast} />;
    }
    if (page === "rep" && role === "cashier") {
      return <SalesReport data={data} notify={setToast} cashierName={user.name} />;
    }
    if (page === "rep" && role === "inventory") {
      return <InventoryReport data={data} notify={setToast} preparedBy={user.name} />;
    }
    if (page === "req" && role === "owner") {
      return <RequestsPage data={data} onDecide={decide} />;
    }
    if (page === "req") {
      return (
        <MyRequests
          role={role}
          requests={data.requests}
          products={data.products}
          categories={data.categories}
          notify={setToast}
          onCreate={data.submitRequest}
          onUpdate={data.updateRequest}
          onAppeal={data.appealRequest}
          initialRequest={requestPrefill}
          onClearInitialRequest={() => setRequestPrefill(null)}
        />
      );
    }
    return (
      <Panel title={title}>
        <p className="m-0 text-muted">This page belongs to the full system.</p>
      </Panel>
    );
  };

  if (initError) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#edf2ef] p-4 sm:p-6">
        <section className="max-w-xl rounded-2xl bg-white p-8 text-gray-800 shadow-xl">
          <h1 className="m-0 text-xl font-bold text-red-700">Could not start the system</h1>
          <p role="alert" className="mt-3">{initError}</p>
          <button className="mr-3 rounded bg-green-800 px-4 py-2 text-white" onClick={() => setBootAttempt((n) => n + 1)}>Retry</button>
          <button className="rounded border px-4 py-2" onClick={() => { clearSession(); setInitError(""); }}>Go to login</button>
        </section>
      </main>
    );
  }

  if (initialLoading) {
    return <LoginPage loading onLogin={() => {}} />;
  }

  if (restoringSession) {
    return <main className="min-h-dvh bg-[#edf2ef]" aria-busy="true" />;
  }

  if (!loggedIn && showAttendanceKiosk) {
    return (
      <Suspense fallback={<p className="p-6 text-center">Loading attendance kiosk...</p>}>
        <AttendancePage onBack={() => setShowAttendanceKiosk(false)} />
      </Suspense>
    );
  }

  if (!loggedIn) {
    return (
      <LoginPage
        loading={initialLoading}
        onAttendance={() => setShowAttendanceKiosk(true)}
        onLogin={(account) => {
          setShowAttendanceKiosk(false);
          setSessionUser(account);
          setLoggedIn(true);
        }}
      />
    );
  }

  if (data.loadError) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#edf2ef] p-4 sm:p-6">
        <section className="max-w-xl rounded-2xl bg-white p-8 shadow-xl">
          <h1 className="m-0 text-xl font-bold text-red-700">Could not load system data</h1>
          <p role="alert" className="mt-3 text-gray-700">{data.loadError}</p>
          <button className="mr-3 rounded bg-green-800 px-4 py-2 text-white" onClick={data.refresh}>Retry</button>
          <button className="rounded border px-4 py-2" onClick={logout}>Sign out</button>
        </section>
      </main>
    );
  }

  return (
    <>
      {data.actionError && (
        <div
          role="alert"
          className={`fixed left-1/2 top-3 z-[100] w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded-lg bg-red-700 px-4 py-3 text-sm font-semibold text-white shadow-lg transition-opacity duration-500 ${
            actionErrorVisible ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          {data.actionError}
          <button className="ml-3 text-white underline" onClick={data.clearActionError}>Dismiss</button>
        </div>
      )}
      <AdminLayout
        roleLabel={roleLabel}
        user={user}
        items={items}
        page={page}
        title={title}
        badge={role === "owner" ? pendingCount : 0}
        theme={theme}
        onTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
        onLogout={logout}
      >
        {renderPage()}
      </AdminLayout>
      <Toast message={toast} />
    </>
  );
}
