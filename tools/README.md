# Developer tools

- wren-test.mjs: opt-in test channel client for an installed Wren instance. See its header for commands.
- wren-real.ps1 and outside-run.ps1: Windows app launch/install helpers.
- contactsheet.ps1: creates a contact sheet from recorded test frames.
- measure-idle.ps1, check-*.ps1 and check-*.mjs: performance probes and build checks.
- gate/*.mjs: individual UI smoke probes, using the relative test client import.

Private development journals, captured evidence, synchronization automation and the internal aggregate gate are omitted from this source showcase. The ordinary npm test, typecheck and web/native build commands do not depend on them.
