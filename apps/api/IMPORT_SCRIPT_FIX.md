# Import pre-request and post-response scripts

The Postman collection importer now preserves JavaScript hooks instead of importing only the HTTP request.

Supported sources:
- collection-level `prerequest` and `test` events;
- folder-level `prerequest` and `test` events;
- request-level `prerequest` and `test` events;
- tolerant aliases `pre-request`, `postresponse`, and `post-response`;
- third-party exports that place an `event` array inside the `request` object.

Because the workspace flattens Postman folders, inherited scripts are composed into each imported request using Postman's execution order:
- Pre-request: collection -> outer folder -> inner folder -> request.
- Post-response/tests: request -> inner folder -> outer folder -> collection.

Postman export now writes both `preRequest` and `tests`, making script round-trips lossless.
