// Pass only runtime/tool locations to child processes, never application secrets,
// dotenvx keys, NODE_OPTIONS, or developer VITE_* build configuration.
export function pipelineEnvironment() {
  const environment = {};
  for (const name of [
    "PATH",
    "HOME",
    "TMPDIR",
    "TMP",
    "TEMP",
    "SystemRoot",
    "COMSPEC",
    "PATHEXT",
    "LOCALAPPDATA",
    "LANG",
    "LC_ALL",
    "PLAYWRIGHT_BROWSERS_PATH",
  ]) {
    if (process.env[name] !== undefined) environment[name] = process.env[name];
  }
  return {
    ...environment,
    CI: "true",
    HUSKY: "0",
    NODE_ENV: "test",
    RUN_DATABASE_TESTS: "0",
    DATABASE_URL: "postgresql://pipeline:pipeline@127.0.0.1:5432/pipeline_test",
  };
}
