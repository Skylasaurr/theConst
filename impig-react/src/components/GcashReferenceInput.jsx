import { useLayoutEffect, useRef } from "react";
import { inputClass } from "./Field";
import { GCASH_REF_DIGITS, formatGcashRef, gcashRefDigits } from "../utils/format";

// Numbers only, max 13 digits, auto-spaced as "0000 000 000000".
// Keeps the caret in the right place when editing in the middle of the value.
export default function GcashReferenceInput({ value, onChange, className = inputClass, ...rest }) {
  const ref = useRef(null);
  const caretDigits = useRef(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || caretDigits.current === null) return;
    let seen = 0;
    let pos = 0;
    while (pos < el.value.length && seen < caretDigits.current) {
      if (/\d/.test(el.value[pos])) seen += 1;
      pos += 1;
    }
    el.setSelectionRange(pos, pos);
    caretDigits.current = null;
  });

  const handleChange = (e) => {
    const raw = e.target.value;
    const caret = e.target.selectionStart ?? raw.length;
    caretDigits.current = gcashRefDigits(raw.slice(0, caret)).length;
    onChange(formatGcashRef(raw));
  };

  return (
    <input
      {...rest}
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={GCASH_REF_DIGITS + 2}
      pattern="\d{4} \d{3} \d{6}"
      title="13-digit GCash reference number"
      placeholder="0000 000 000000"
      value={formatGcashRef(value)}
      onChange={handleChange}
      className={className}
    />
  );
}
