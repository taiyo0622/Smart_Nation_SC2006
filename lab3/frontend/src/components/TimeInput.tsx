import { useId, useState, type InputHTMLAttributes } from "react";
import { clockTime } from "../timeDisplay";
/** A native editor with a deterministic AM/PM companion, independent of browser locale. */
export function TimeInput(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">,
) {
  const id = useId();
  const [localValue, setLocalValue] = useState(props.defaultValue ?? "");
  const value = props.value ?? localValue;
  return (
    <>
      <input
        {...props}
        type="time"
        onChange={(event) => {
          setLocalValue(event.target.value);
          props.onChange?.(event);
        }}
        aria-describedby={[props["aria-describedby"], id]
          .filter(Boolean)
          .join(" ")}
      />
      <span id={id} className="fine-print time-preview" aria-hidden="true">
        {value ? clockTime(String(value)) : "Not set"}
      </span>
    </>
  );
}
