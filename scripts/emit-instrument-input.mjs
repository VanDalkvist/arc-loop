import { copyFileSync } from "node:fs";

// The developer lock is an input to the build, not an attestation of what
// npm installs. Put its exact bytes inside the emitted distribution so both
// npm 11 and 12 carry the mandatory fingerprint input.
copyFileSync(new URL("../package-lock.json", import.meta.url),
  new URL("../dist/dependency-input.json", import.meta.url));
