"""Mock-related entry points live in the HTTP handler in phase 1."""
# The mock schema/storage already lives in storage.migrations and its route is
# handled by server.handler. This module exists to establish the target domain
# boundary without changing current behavior.
