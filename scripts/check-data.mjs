/** Compatibility command for developers; the implementation only validates YAML. */
import { runCheck } from './check.mjs';
if (process.argv[1]) runCheck();
