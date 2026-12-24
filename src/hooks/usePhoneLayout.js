import { useEffect, useState } from "react";

/* The width where App.css stacks the game screen into one column. */
const PHONE = "(max-width:700px)";

/** Whether the game screen is in its one-column phone layout. */
export function usePhoneLayout() {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setPhone(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return phone;
}
