# Spring Boot project scan fix

This release fixes API Discovery collapsing constant-based Spring mappings to only the application context path.

## Behavior
- Scans all supported source/config files below the selected project root.
- Ignores build/generated directories including target, build, dist, node_modules, vendor, .git, .idea, .gradle, out, .next, coverage and virtual environments.
- Supports up to 5,000 relevant files / 64 MiB of relevant source after ignore filtering.
- Resolves Spring mapping constants across Java/Kotlin files, including interface String constants, static/final strings, Kotlin const val, aliases and concatenation.
- Structural Spring parsing is authoritative for constant-based mappings; javalang is fallback-only.
- Supports class and method mappings, multiline annotations, value/path forms, arrays and RequestMapping methods.
- Structural matches include source line and source symbol metadata.

## Regression
`tests/check_discovery_spring_constants.py` covers class-level and method-level constants plus target directory exclusion.
