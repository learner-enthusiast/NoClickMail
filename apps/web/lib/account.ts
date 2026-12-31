/** Which of the person's Google accounts is open. Nothing is stored for the first one. */
const KEY = "orion.account";

export function getAccount(): string | null {
  return typeof window === "undefined" ? null : localStorage.getItem(KEY);
}

export function setAccount(id: string | null) {
  if (id) localStorage.setItem(KEY, id);
  else localStorage.removeItem(KEY);
}

/** Open another account. The page starts afresh, so nothing from the last one can linger. */
export function switchAccount(id: string | null, path = "/dashboard/today") {
  setAccount(id);
  window.location.assign(path);
}
