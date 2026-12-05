import { useEffect, useLayoutEffect, useRef, useState } from "react";

const fromISO = (s) => new Date(s + "T00:00:00");
const toISO = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTHS = Array.from({ length: 12 }, (_, month) =>
  new Date(2000, month, 1).toLocaleDateString("en-PH", { month: "long" }),
);
const pad = (n) => String(n).padStart(2, "0");

export default function Calendar({ value, onPick, onClose, maxDate, marks = {}, ariaLabel = "Choose a date", anchorRef }) {
  const today = toISO(new Date());
  const maximumISO = maxDate && maxDate < today ? maxDate : today;
  const [shown, setShown] = useState(() =>
    value && value <= today ? fromISO(value) : fromISO(today),
  );
  const [yearOpen, setYearOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const popupRef = useRef(null);
  const selectedYearRef = useRef(null);
  const year = shown.getFullYear();
  const month = shown.getMonth();
  const maximum = fromISO(maximumISO);
  const minimumYear = Math.min(1900, year);
  const maximumYear = maximum.getFullYear();
  const years = Array.from(
    { length: maximumYear - minimumYear + 1 },
    (_, index) => maximumYear - index,
  );

  useEffect(() => {
    const closeOnOutsidePointer = (event) => {
      if (popupRef.current?.contains(event.target)) return;
      if (anchorRef?.current?.contains(event.target)) return;
      onClose();
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [anchorRef, onClose]);

  useLayoutEffect(() => {
    if (!anchorRef?.current) return;

    const updatePosition = () => {
      const anchor = anchorRef.current.getBoundingClientRect();
      const popup = popupRef.current?.getBoundingClientRect();
      const width = popup?.width ?? 288;
      const height = popup?.height ?? 320;
      const top =
        anchor.bottom + height + 4 <= window.innerHeight
          ? anchor.bottom + 4
          : Math.max(8, anchor.top - height - 4);
      const left = Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8));

      setPosition({ top, left });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [anchorRef, year, month]);

  const blanks = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [
    ...Array(blanks).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const move = (n) => {
    setYearOpen(false);
    setShown(new Date(year, month + n, 1));
  };
  const pick = (iso) => {
    onPick(iso);
    onClose();
  };

  useLayoutEffect(() => {
    if (yearOpen) {
      selectedYearRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [yearOpen, year]);

  return (
    <>
      <div
        ref={popupRef}
        role="dialog"
        aria-label={ariaLabel}
        className={`${anchorRef ? "fixed w-[min(18rem,calc(100vw-16px))]" : "absolute left-0 w-72"} z-30 rounded-md border-2 border-ink bg-surface p-2 text-ink shadow-lg`}
        style={anchorRef ? { ...position, visibility: position ? "visible" : "hidden" } : undefined}
      >
        <div className="mb-2 flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => move(-1)}
            aria-label="Previous month"
            className="cursor-pointer px-2 text-xl"
          >
            &lsaquo;
          </button>
          <select
            value={month}
            onChange={(event) => {
              setYearOpen(false);
              setShown(new Date(year, Number(event.target.value), 1));
            }}
            aria-label="Select month"
            className="min-w-0 flex-1 rounded border border-line bg-surface px-1 py-1 font-display text-base uppercase"
          >
            {MONTHS.map((name, index) => (
              <option
                key={name}
                value={index}
                disabled={year === maximumYear && index > maximum.getMonth()}
              >
                {name}
              </option>
            ))}
          </select>
          <div className="relative">
            <button
              type="button"
              onClick={() => setYearOpen((open) => !open)}
              aria-label="Select year"
              aria-haspopup="listbox"
              aria-expanded={yearOpen}
              className="w-[5.25rem] rounded border border-line bg-surface px-1 py-1 font-display text-base font-bold"
            >
              {year}
            </button>
            {yearOpen && (
              <div
                role="listbox"
                aria-label="Year options"
                className="absolute right-0 top-full z-40 mt-1 max-h-40 w-full overflow-y-auto overscroll-contain rounded border border-line bg-surface py-1 shadow-lg"
              >
                {years.map((optionYear) => (
                  <button
                    key={optionYear}
                    ref={optionYear === year ? selectedYearRef : undefined}
                    type="button"
                    role="option"
                    aria-selected={optionYear === year}
                    onClick={() => {
                      const nextMonth =
                        optionYear === maximumYear
                          ? Math.min(month, maximum.getMonth())
                          : month;
                      setShown(new Date(optionYear, nextMonth, 1));
                      setYearOpen(false);
                    }}
                    className={`h-8 w-full px-2 text-left text-sm hover:bg-accent hover:text-accent-ink ${optionYear === year ? "bg-accent font-bold text-accent-ink" : ""}`}
                  >
                    {optionYear}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => move(1)}
            disabled={new Date(year, month + 1, 1) > new Date(maximum.getFullYear(), maximum.getMonth(), 1)}
            aria-label="Next month"
            className="cursor-pointer px-2 text-xl disabled:cursor-not-allowed disabled:opacity-40"
          >
            &rsaquo;
          </button>
        </div>

        <div className="grid grid-cols-7 bg-soft text-center text-[10px] font-bold">
          {DAYS.map((d) => (
            <div key={d} className="border border-line py-0.5">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {cells.map((day, i) => {
            if (!day) return <div key={i} className="h-9 border border-line" />;
            const iso = `${year}-${pad(month + 1)}-${pad(day)}`;
            const disabled = iso > maximumISO;
            return (
              <button
                key={i}
                type="button"
                onClick={() => pick(iso)}
                disabled={disabled}
                className={`h-9 cursor-pointer border border-line p-1 text-left align-top text-xs hover:bg-accent hover:text-accent-ink disabled:cursor-not-allowed disabled:opacity-35 ${iso === value ? "bg-accent font-bold text-accent-ink" : ""}`}
              >
                {day}
                {marks[iso] && (
                  <span title={marks[iso].title} className="ml-1 rounded bg-warn/20 px-0.5 text-[9px] font-bold text-warn">
                    {marks[iso].tag}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}