/** One request cycle at a time; no work in hidden tabs, immediate catch-up on return. */
export function startVisiblePolling(
  task: (signal: AbortSignal) => Promise<void>,
  interval: number,
) {
  let stopped = false,
    running = false,
    wake = false,
    failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined,
    controller: AbortController | undefined;
  const visible = () => document.visibilityState === "visible";
  function schedule() {
    if (!stopped && visible())
      timer = setTimeout(
        () => void run(),
        Math.min(60_000, interval * 2 ** failures),
      );
  }
  async function run() {
    if (stopped || running || !visible()) return;
    running = true;
    controller = new AbortController();
    try {
      await task(controller.signal);
      if (!controller.signal.aborted) failures = 0;
    } catch {
      if (!controller.signal.aborted) failures = Math.min(4, failures + 1);
    } finally {
      running = false;
      if (!stopped && wake && visible()) {
        wake = false;
        void run();
      } else schedule();
    }
  }
  function visibility() {
    clearTimeout(timer);
    if (!visible()) {
      wake = false;
      controller?.abort();
    } else {
      failures = 0;
      if (running) wake = true;
      else void run();
    }
  }
  document.addEventListener("visibilitychange", visibility);
  schedule();
  return () => {
    stopped = true;
    clearTimeout(timer);
    controller?.abort();
    document.removeEventListener("visibilitychange", visibility);
  };
}
