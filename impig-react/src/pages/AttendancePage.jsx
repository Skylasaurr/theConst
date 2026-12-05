
import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { api } from "../services/apiClient";

export default function AttendancePage({ onBack }) {
  const [employeeId, setEmployeeId] = useState("");
  const [kioskPin, setKioskPin] = useState("");
  const [kioskToken, setKioskToken] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [currentTime, setCurrentTime] = useState(new Date());
  const [scanning, setScanning] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [records, setRecords] = useState([]);
  const [recordsError, setRecordsError] = useState("");

  const inputRef = useRef(null);
  const scannerRef = useRef(null);
  const processingRef = useRef(false);
  const lastScannedIdRef = useRef(null);
  const noQrFramesRef = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!kioskToken) return undefined;
    let active = true;
    let timer;
    const refreshRecords = async () => {
      try {
        const rows = await api("/attendance/kiosk", { authToken: kioskToken });
        if (active) {
          setRecords(rows);
          setRecordsError("");
        }
      } catch (error) {
        if (active) setRecordsError(error.message);
      }
    };
    const scheduleDailyRefresh = () => {
      const now = new Date();
      const nextDay = new Date(now);
      nextDay.setHours(24, 0, 0, 0);
      timer = setTimeout(() => {
        void refreshRecords();
        if (active) scheduleDailyRefresh();
      }, nextDay.getTime() - now.getTime());
    };

    void refreshRecords();
    scheduleDailyRefresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [kioskToken]);

  useEffect(() => {
    return () => {
      const scanner = scannerRef.current;

      if (scanner?.isScanning) {
        scanner.stop()
          .then(() => scanner.clear())
          .catch(() => {});
      } else if (scanner) {
        scanner.clear();
      }
    };
  }, []);

  const processAttendance = async (value, focusInput = true) => {
    const employeeNo = value.trim().toUpperCase();
    if (!employeeNo || processingRef.current) return;

    processingRef.current = true;
    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await api("/attendance/kiosk", {
        method: "POST",
        body: { employeeNo },
        authToken: kioskToken,
      });
      setFeedback({ type: "success", result });
      setRecords((current) => {
        const found = current.some((row) => row.employeeNo === result.employeeNo);
        const updated = current.map((row) => {
          if (row.employeeNo !== result.employeeNo) return row;
          return {
            ...row,
            [result.session.toLowerCase()]: {
              timeIn: result.timeIn,
              timeOut: result.timeOut,
            },
          };
        });
        if (found) return updated;
        return [{
          employeeNo: result.employeeNo,
          employeeName: result.employeeName,
          am: {},
          pm: {},
          [result.session.toLowerCase()]: { timeIn: result.timeIn, timeOut: result.timeOut },
        }, ...updated];
      });
    } catch (error) {
      setFeedback({ type: "error", message: error.message });
    } finally {
      setEmployeeId("");
      setSubmitting(false);
      processingRef.current = false;
      if (focusInput) inputRef.current?.focus();
    }
  };

  const submitAttendance = (e) => {
    e.preventDefault();
    void processAttendance(employeeId);
  };

  const unlockKiosk = async (e) => {
    e.preventDefault();
    setUnlocking(true);
    setAccessError("");
    try {
      const session = await api("/attendance/kiosk/session", {
        method: "POST",
        body: { pin: kioskPin },
        authToken: "",
      });
      setKioskToken(session.token);
      setKioskPin("");
    } catch (error) {
      setAccessError(error.message);
    } finally {
      setUnlocking(false);
    }
  };

  const showError = (message) => setFeedback({ type: "error", message });

  const startScanner = async () => {
    if (cameraStarting || scanning) return;

    let permissionStream = null;

    try {
      setCameraStarting(true);
      processingRef.current = false;
      lastScannedIdRef.current = null;
      noQrFramesRef.current = 0;

      permissionStream = await navigator.mediaDevices.getUserMedia({
        video: true,
      });

      const devices = await navigator.mediaDevices.enumerateDevices();

      const cameras = devices.filter(
        (device) => device.kind === "videoinput"
      );

      const selectedCamera =
        cameras.find((device) =>
          device.label.toLowerCase().includes("hp wide vision")
        ) || cameras[0];

      permissionStream.getTracks().forEach((track) => track.stop());
      permissionStream = null;

      if (!selectedCamera) {
        showError("No camera found. Please check your camera connection.");
        return;
      }

      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode("attendance-qr-reader");
      }

      const scanner = scannerRef.current;

      if (scanner.isScanning) return;

      await scanner.start(
        selectedCamera.deviceId,
        {
          fps: 10,
          qrbox: (width, height) => {
            const size = Math.floor(Math.min(width, height) * 0.7);
            return { width: size, height: size };
          },
          aspectRatio: 1,
        },
        (decodedText) => {
          noQrFramesRef.current = 0;

          if (processingRef.current) return;

          const scannedId = decodedText.trim().toLowerCase();
          if (scannedId === lastScannedIdRef.current) return;

          lastScannedIdRef.current = scannedId;
          void processAttendance(decodedText, false);
        },
        () => {
          if (!lastScannedIdRef.current) return;

          noQrFramesRef.current += 1;
          if (noQrFramesRef.current >= 20) {
            lastScannedIdRef.current = null;
            noQrFramesRef.current = 0;
          }
        },
      );

      setScanning(true);
    } catch (error) {
      console.error("Camera error:", error);

      if (error.name === "NotAllowedError") {
        showError(
          "Camera access denied. Please allow camera access in your browser."
        );
      } else {
        showError("Camera could not start. Please check your camera.");
      }
    } finally {
      if (permissionStream) {
        permissionStream.getTracks().forEach((track) => track.stop());
      }

      setCameraStarting(false);
    }
  };

  const stopScanner = async () => {
    const scanner = scannerRef.current;
    processingRef.current = true;
    lastScannedIdRef.current = null;
    noQrFramesRef.current = 0;

    if (scanner?.isScanning) {
      try {
        await scanner.stop();
      } catch {
        return;
      }
    }

    setScanning(false);
  };

  if (!kioskToken) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#003e30] p-4">
        <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl md:p-8">
          <p className="mb-1 text-sm font-bold tracking-[0.2em] text-amber-600">
            IMPIG CONSTRUCTION SUPPLY
          </p>
          <h1 className="mb-2 text-2xl font-extrabold text-[#123d30]">Attendance kiosk</h1>
          <p className="mb-6 text-sm text-gray-600">
            Enter the kiosk access code provided by your administrator.
          </p>
          <form onSubmit={unlockKiosk}>
            <label htmlFor="kiosk-access-code" className="mb-2 block text-sm font-bold text-gray-700">
              Kiosk access code
            </label>
            <input
              id="kiosk-access-code"
              type="password"
              value={kioskPin}
              onChange={(e) => {
                setKioskPin(e.target.value);
                setAccessError("");
              }}
              autoComplete="current-password"
              required
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
            />
            {accessError && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {accessError}
              </p>
            )}
            <button
              type="submit"
              disabled={unlocking || !kioskPin}
              className="mt-4 w-full rounded-lg bg-amber-500 px-4 py-3 font-bold text-gray-950 hover:bg-amber-400 disabled:cursor-wait disabled:opacity-60"
            >
              {unlocking ? "Unlocking..." : "Unlock kiosk"}
            </button>
          </form>
          <button
            type="button"
            onClick={onBack}
            className="mt-3 w-full rounded-lg border border-gray-300 px-4 py-3 font-semibold text-gray-700 hover:bg-gray-50"
          >
            Back to login
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-dvh w-full p-3 md:p-6">
      <div
        className="fixed inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url('${import.meta.env.BASE_URL}impig-attendance-background.png')` }}
      />
      <div className="fixed inset-0 bg-[#003e30]/75" />

      <div className="relative z-10 mx-auto max-w-7xl">

        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 text-white">
          <div>
            <p className="mb-1 text-sm font-bold tracking-[0.25em] text-amber-400">
              IMPIG CONSTRUCTION SUPPLY
            </p>

            <h1 className="text-2xl font-extrabold md:text-3xl">
              Employee Attendance
            </h1>

            <p className="mt-1 text-sm text-white/80">
              Time In and Time Out Monitoring
            </p>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="rounded-lg border border-white/40 bg-white/10 px-5 py-2 font-semibold text-white transition hover:bg-white/20"
          >
            Back
          </button>
        </header>

        <div className="grid items-start gap-5 lg:grid-cols-[0.9fr_1.1fr]">

          <section className="rounded-2xl border border-white/50 bg-white/95 p-5 shadow-2xl backdrop-blur-md md:p-7">

            <div className="mb-5 text-center">
              <p className="text-sm font-medium text-gray-500">
                {currentTime.toLocaleDateString("en-PH", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </p>

              <p className="mt-1 text-4xl font-extrabold tracking-tight text-[#064e3b] md:text-5xl">
                {currentTime.toLocaleTimeString("en-PH", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </p>
            </div>

            <h2 className="mb-4 text-center text-lg font-extrabold tracking-wide text-[#075c3b]">
              SCAN YOUR ID
            </h2>

            <div className="relative mx-auto h-[230px] w-[230px] max-w-full overflow-hidden rounded-xl bg-black">
              <div
                id="attendance-qr-reader"
                className="absolute inset-0 h-full w-full overflow-hidden [&_video]:h-full [&_video]:w-full [&_video]:object-cover"
              />

              {!scanning && (
                <button
                  type="button"
                  onClick={startScanner}
                  disabled={cameraStarting}
                  className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-amber-400 bg-[#fffbed] px-4 text-center transition hover:bg-amber-50 disabled:cursor-wait"
                  aria-label="Start QR scanner"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="42"
                    height="42"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#087443"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M7 3H5a2 2 0 0 0-2 2v2" />
                    <path d="M17 3h2a2 2 0 0 1 2 2v2" />
                    <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
                    <path d="M3 17v2a2 2 0 0 0 2 2h2" />
                    <rect x="7" y="7" width="10" height="10" rx="1" />
                    <path d="M10 10h4M10 13h4" />
                  </svg>

                  <span className="text-base font-extrabold text-[#172d25]">
                    {cameraStarting ? "OPENING CAMERA..." : "SCAN YOUR ID"}
                  </span>

                  <span className="text-xs text-gray-500">
                    Hold your QR code near the scanner
                  </span>
                </button>
              )}
            </div>

            {scanning && (
              <button
                type="button"
                onClick={stopScanner}
                className="mt-3 w-full rounded-lg bg-red-600 px-4 py-3 font-semibold text-white transition hover:bg-red-700"
              >
                Stop Camera
              </button>
            )}

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-gray-300" />

              <span className="text-xs font-medium text-gray-500">
                OR ENTER MANUALLY
              </span>

              <div className="h-px flex-1 bg-gray-300" />
            </div>

            <form onSubmit={submitAttendance}>
              <label
                htmlFor="attendance-id"
                className="mb-2 block text-sm font-bold text-gray-700"
              >
                Employee ID
              </label>

              <input
                ref={inputRef}
                id="attendance-id"
                value={employeeId}
                onChange={(e) => {
                  setEmployeeId(e.target.value);
                  setFeedback(null);
                }}
                placeholder="Enter Employee ID (e.g. E-001)"
                autoComplete="off"
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-center text-base text-gray-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
              />

              {feedback && (
                <div
                  role={feedback.type === "error" ? "alert" : "status"}
                  className={`mt-3 rounded-lg p-3 text-sm ${
                    feedback.type === "error"
                      ? "bg-red-50 text-red-700"
                      : "bg-green-50 text-green-800"
                  }`}
                >
                  {feedback.type === "error"
                    ? feedback.message
                    : `${feedback.result.employeeName} (${feedback.result.employeeNo}) ${feedback.result.session} ${feedback.result.action} at ${feedback.result.action === "in" ? feedback.result.timeIn : feedback.result.timeOut}.`}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !employeeId.trim()}
                className="mt-3 w-full rounded-lg bg-amber-500 px-4 py-3 font-bold text-gray-950 shadow-sm transition hover:bg-amber-400 disabled:cursor-wait disabled:opacity-60"
              >
                {submitting ? "Recording..." : "Submit Attendance"}
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-white/60 bg-white p-5 shadow-[0_12px_35px_rgba(0,0,0,0.20)] md:p-7">
            <div className="mb-5">
              <p className="text-xs font-bold tracking-[0.2em] text-amber-600">
                ATTENDANCE KIOSK
              </p>
              <h2 className="mt-1 text-2xl font-extrabold text-[#123d30]">
                Today's Log
              </h2>
            </div>

            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="m-0 text-sm text-gray-500">
                Employees who have timed in today
              </p>
              <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-800">
                {records.length}
              </span>
            </div>

            {recordsError && (
              <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                Could not load today's attendance: {recordsError}
              </p>
            )}

            <div className="max-h-[60dvh] space-y-3 lg:max-h-[440px] overflow-y-auto pr-1">
              {records.map((employee) => (
                <div
                  key={employee.employeeNo}
                  className="flex items-center justify-between gap-3 rounded-xl border border-green-100 bg-green-50 p-4"
                >
                  <div className="min-w-0">
                    <p className="m-0 truncate font-bold text-[#123d30]">
                      {employee.employeeName}
                    </p>
                    <p className="mb-0 mt-1 text-sm text-gray-600">
                      {employee.employeeNo} · AM: {employee.am?.timeIn ?? "-"} / {employee.am?.timeOut ?? "-"} · PM: {employee.pm?.timeIn ?? "-"} / {employee.pm?.timeOut ?? "-"}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                      employee.am?.timeIn && employee.am?.timeOut && employee.pm?.timeIn && employee.pm?.timeOut
                        ? "bg-gray-100 text-gray-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {employee.am?.timeIn && employee.am?.timeOut && employee.pm?.timeIn && employee.pm?.timeOut ? "Completed" : "In progress"}
                  </span>
                </div>
              ))}
              {!records.length && !recordsError && (
                <p className="m-0 rounded-xl bg-amber-50 p-5 text-sm text-amber-900">
                  No attendance has been recorded today.
                </p>
              )}
            </div>
          </section>
        </div>

        <footer className="mt-5 text-center text-xs text-white/75">
          IMPIG Construction Supply · Workflow Management System
        </footer>
      </div>
    </main>
  );
}
