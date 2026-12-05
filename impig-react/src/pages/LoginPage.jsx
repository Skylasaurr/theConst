import { useState } from "react";
import { login } from "../services/apiClient";
import bg from "../assets/iws-map.png";

function Logo({ large = false }) {
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 220 48" className={large ? "h-12 w-56" : "h-9 w-40"}>
        <path
          d="M60 38 L110 5 L160 38 L145 32 L110 12 L75 32 Z"
          fill="#ffab00"
        />
      </svg>
      <h1
        className={`font-black leading-none tracking-tight text-white ${
          large ? "text-6xl md:text-7xl" : "text-4xl"
        }`}
      >
        IMPIG
      </h1>
      <p
        className={`mt-1 font-bold tracking-wide text-white ${
          large ? "text-lg md:text-2xl" : "text-xs"
        }`}
      >
        CONSTRUCTION SUPPLY
      </p>
    </div>
  );
}

export default function LoginPage({ onLogin, onAttendance, loading }) {
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const account = await login(employeeId.trim(), password);
      onLogin?.(account);
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#003b2b] text-white">

        <div
          className="loading-bg absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${bg})` }}
        />

        <div className="absolute inset-0 bg-[#003b2b]/75" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#002c20]/40 via-transparent to-[#001b13]/90" />

        <div className="loading-light pointer-events-none absolute -inset-y-20 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent" />

        <div className="loading-glow absolute left-[12%] top-[18%] h-40 w-40 rounded-full bg-green-300/10 blur-3xl" />
        <div className="loading-glow absolute bottom-[12%] right-[12%] h-56 w-56 rounded-full bg-amber-400/10 blur-3xl" />

        <div className="relative z-10 flex w-full flex-col items-center px-5 text-center">
          <div className="loading-logo">
            <Logo large />
          </div>

          <p className="loading-title mt-5 text-lg italic tracking-wide text-white md:text-2xl">
            Workflow Management System
          </p>

          <div className="loading-progress mt-12 w-80 max-w-[85%]">
            <div className="h-5 overflow-hidden rounded-full bg-white/25 shadow-inner">
              <div className="loading-bar h-full rounded-full bg-gradient-to-r from-[#ff9100] via-[#ffb000] to-[#ffd166] shadow-[0_0_18px_rgba(255,171,0,0.8)]" />
            </div>

            <p className="mt-5 animate-pulse text-sm font-semibold tracking-wide text-white">
              Loading system...
            </p>
          </div>
        </div>

        <p className="absolute bottom-6 z-10 text-xs tracking-wider text-white/70">
          © IMPIG Construction Supply. All rights reserved.
        </p>
      </div>
    );
  }

  return (
    <main className="min-h-dvh bg-[#edf2ef] p-1 sm:p-3">
      <div className="grid min-h-[calc(100dvh-0.5rem)] overflow-hidden rounded-2xl bg-white shadow-xl sm:min-h-[calc(100dvh-1.5rem)] lg:grid-cols-[58%_42%]">
        <section
          className="relative flex min-h-[22rem] flex-col justify-between overflow-hidden bg-cover bg-center p-6 text-white sm:p-8 lg:min-h-full lg:p-12"
          style={{ backgroundImage: `url(${bg})` }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-[#003d2b]/95 via-[#00452f]/75 to-[#003d2b]/20" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#002e21]/60 via-transparent to-transparent" />

          <div className="relative z-10">
            <Logo />
          </div>

          <div className="relative z-10 my-10 max-w-xl lg:my-0">
            <div className="mb-7 h-1.5 w-20 rounded-full bg-[#ffab00]" />

            <p className="mb-5 text-xs font-bold tracking-[0.25em] text-[#ffb300] sm:text-sm">
              WORKFLOW MANAGEMENT SYSTEM
            </p>

            <h2 className="text-4xl font-extrabold leading-tight sm:text-5xl xl:text-6xl">
              Build Better.
              <br />
              <span className="text-[#ffb300]">Work Smarter.</span>
            </h2>

            <p className="mt-6 max-w-lg text-base leading-7 text-white sm:text-lg">
              Manage construction supplies, employee records, attendance, and
              daily business operations in one system.
            </p>
          </div>

          <div className="relative z-10 border-t border-white/30 pt-6">
            <p className="text-sm text-white">
              © IMPIG Construction Supply. All rights reserved.
            </p>
          </div>
        </section>

        <section className="flex items-center justify-center bg-[#f8faf9] px-4 py-8 sm:px-8 lg:px-10">
          <div className="w-full max-w-md rounded-3xl border border-gray-100 bg-white px-5 py-8 shadow-lg sm:px-7">
            <div className="mb-6 text-center">
              <p className="text-sm font-bold uppercase tracking-widest text-green-800">
                Welcome to IMPIG
              </p>

              <h2 className="mt-2 text-3xl font-extrabold text-[#123c2b] sm:text-4xl">
                Welcome Back!
              </h2>

              <p className="mt-2 text-base text-gray-500">
                Workflow Management System
              </p>
            </div>

            <form onSubmit={submit} className="space-y-3">
              <input
                className="w-full rounded-xl border border-gray-200 bg-white px-5 py-3.5 text-gray-800 shadow-sm outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-700/20"
                value={employeeId}
                onChange={(e) => {
                  setEmployeeId(e.target.value);
                  setError("");
                }}
                placeholder="Employee ID or username"
                aria-label="Employee ID or username"
                autoComplete="username"
                required
              />

              <div className="relative">
                <input
                  type={show ? "text" : "password"}
                  className="w-full rounded-xl border border-gray-200 bg-white px-5 py-3.5 pr-20 text-gray-800 shadow-sm outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-700/20"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                  }}
                  placeholder="Enter your password"
                  aria-label="Password"
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  onClick={() => setShow(!show)}
                  aria-label={show ? "Hide password" : "Show password"}
                  aria-pressed={show}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-green-800"
                >
                  {show ? "Hide" : "Show"}
                </button>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg bg-red-50 p-3 text-sm text-red-600"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#006333] px-5 py-3.5 font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:bg-[#004d28]"
              >
                {submitting ? "Signing In..." : "Sign In"}
              </button>
            </form>

            <div className="mt-5">
              <button
                type="button"
                onClick={onAttendance}
                className="w-full rounded-full bg-amber-500 px-5 py-3 font-bold text-gray-950 shadow-md transition hover:bg-amber-400"
              >
                Attendance
              </button>
            </div>

            <div className="mt-5 text-center">
              <p className="text-xs text-gray-500">
                IMPIG Construction Supply
                <span className="mx-2 text-orange-500">•</span>
                Workflow Management System
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
