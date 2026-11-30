import { useEffect, useState } from "react";
import AdminLayout from "./layouts/AdminLayout";
import Panel from "./components/Panel";
import Toast from "./components/Toast";
import LoginPage from "./Pages/LoginPage";
import Dashboard from "./Pages/Dashboard";
import AttendancePage from "./Pages/AttendancePage";
import IWSEmployees from "./Pages/IWSEmployees";
import WeeklyDtr from "./Pages/WeeklyDTR";
import Expenses from "./Pages/Expenses";
import Inventory from "./Pages/Inventory";
import InventoryReport from "./Pages/InventoryReport";
import Reports from "./Pages/Reports";
import SalesReport from "./Pages/SalesReport";
import RequestsPage from "./Pages/RequestsPage";
import MyRequests from "./Pages/MyRequests";
import POS from "./Pages/POS";
import useAdminData from "./hooks/useAdminData";
import usePosCart from "./hooks/usePosCart";
import { fullName } from "./utils/format";
import { NAV, ROLES } from "./constants/navigation";
import { DEMO_USER, users } from "./data/accounts";

export default function App() {
  const [initialLoading, setInitialLoading] = useState(true);
  const [loggedIn, setLoggedIn] = useState(false);
  const [attendanceMode, setAttendanceMode] = useState(false);
  const [role, setRole] = useState("owner");
  const [page, setPage] = useState("dash");
  const [toast, setToast] = useState("");
  const [theme, setTheme] = useState(() =>
    matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
  );
  const data = useAdminData();
  const cart = usePosCart(data.products);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const timer = setTimeout(() => setInitialLoading(false), 5500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const logout = () => {
    cart.reset();
    setRole("owner");
    setPage("dash");
    setLoggedIn(false);
  };

  const user = users.find((u) => u.id === DEMO_USER[role]);
  const items = NAV[role];
  const roleLabel = ROLES.find(([value]) => value === role)?.[1];
  const title = (items.find(([id]) => id === page) || items[0])[1];

  const decide = (req, status) => {
    data.decideRequest(req.id, status);
    setToast(`Request ${status}`);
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
        <Dashboard role={role} user={user} data={data} onDecide={decide} onPage={setPage} />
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
          onBack={() => setPage("dash")}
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
          user={user}
          notify={setToast}
          onCreate={data.submitRequest}
        />
      );
    }
    return (
      <Panel title={title}>
        <p className="m-0 text-muted">This page belongs to the full system.</p>
      </Panel>
    );
  };

  if (attendanceMode) {
    return (
      <>
        <AttendancePage
          data={data}
          notify={setToast}
          onBack={() => {
            setAttendanceMode(false);
            setToast("");
          }}
        />
        <Toast message={toast} />
      </>
    );
  }

  if (!loggedIn) {
    return (
      <LoginPage
        loading={initialLoading}
        onAttendance={() => {
          setToast("");
          setAttendanceMode(true);
        }}
        onLogin={(account) => {
          setAttendanceMode(false);
          setRole(account.role);
          setPage("dash");
          setLoggedIn(true);
        }}
      />
    );
  }

  return (
    <>
      <AdminLayout
        roleLabel={roleLabel}
        user={user}
        items={items}
        page={page}
        title={title}
        badge={role === "owner" ? pendingCount : 0}
        theme={theme}
        onTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
        onPage={setPage}
        onLogout={logout}
      >
        {renderPage()}
      </AdminLayout>
      <Toast message={toast} />
    </>
  );
}
