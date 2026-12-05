# Changelog

## [1.3.2](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v1.3.1...v1.3.2) (2026-12-05)


### Bug Fixes

* show matching endpoints in search results and keep batch prices apart ([#76](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/76)) ([2bf247f](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/2bf247f2409fd5a748a03d3ce812070c3424cbf1))

## [1.3.1](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v1.3.0...v1.3.1) (2026-12-04)


### Bug Fixes

* quote the same price with or without filters, and name the endpoint ([#72](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/72)) ([2d34948](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/2d3494860f587f1387ac51b2f4ab43d9da18ee14))

## [1.3.0](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v1.2.3...v1.3.0) (2026-11-27)


### Features

* rank models by Artificial Analysis benchmark scores ([#68](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/68)) ([5c65f79](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/5c65f795f17d481dcb761b2f6a968bccdd61f380))

## [1.2.3](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v1.2.2...v1.2.3) (2026-11-27)


### Bug Fixes

* make searches by category work ([#66](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/66)) ([eb78b60](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/eb78b608989c2558647d57bfad0c4c09cac74ac5))

## [1.2.2](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v1.2.1...v1.2.2) (2026-11-20)


### Bug Fixes

* advise paid_only only for a paid question and read text booleans in any case ([#60](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/60)) ([fd9381c](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/fd9381c619c6acbfa5956c900c5dc8d374826077))

## [1.2.1](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v1.2.0...v1.2.1) (2026-11-19)


### Bug Fixes

* accept numbers and booleans sent as text in search_models ([#58](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/58)) ([f3f9869](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/f3f9869f60db38f44467e344a1d2ad0819c412ee))

## [1.2.0](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v1.1.0...v1.2.0) (2026-11-17)


### Features

* sort model searches by price on the tool side ([#54](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/54)) ([620ce35](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/620ce3554047c1dea068a749c69c319fbe1d5624))

## [1.1.0](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v1.0.1...v1.1.0) (2026-11-10)


### Features

* add the tool calls and the arguments to the --json object ([#42](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/42)) ([2ad74c9](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/2ad74c9945677f6e8add1e37ae4a3de368def7b8))

## [1.0.1](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v1.0.0...v1.0.1) (2026-10-25)


### Bug Fixes

* hang up the connection after a timeout, even after garbage collection ([#31](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/31)) ([3047d72](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/3047d72d6dc842a7333f8ba504620be013e66fa2))

## [1.0.0](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v0.5.0...v1.0.0) (2026-10-25)


### Features

* publish ask-openrouter to npm, with --help, --version and clearer errors ([#28](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/28)) ([6db425b](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/6db425be1c0c0d04fb658c4c6a1eaabfc286a4c5))

## [0.5.0](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v0.4.0...v0.5.0) (2026-10-25)


### Features

* add a --json flag for machine-readable output ([#26](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/26)) ([cc419c7](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/cc419c7e0568a9943547f3a64843104a9a625e10))

## [0.4.0](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v0.3.0...v0.4.0) (2026-10-25)


### Features

* flag the answer the user gets in the trace ([#25](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/25)) ([a5458ad](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/a5458adcba0e8b7cca7ee6eb2c504da4cdf5314b))
* trace the agent with Langfuse ([#23](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/23)) ([5087433](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/5087433f90a4a7f416cfe4119a9339ae3d1d259c))

## [0.3.0](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v0.2.0...v0.3.0) (2026-10-21)


### Features

* answer with live model data from OpenRouter ([#21](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/21)) ([0109d94](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/0109d94733a11ab92e761aadb43776a1951ad360))

## [0.2.0](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/compare/v0.1.0...v0.2.0) (2026-10-21)


### Features

* stream the answer and show the model's thinking ([#18](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/18)) ([6011aa5](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/6011aa5aa63fc766cfd24cb4a63fa8165fe981e0))

## 0.1.0 (2026-10-20)


### Features

* ask a question and get an answer from an OpenRouter model ([#15](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/issues/15)) ([cd5ca8f](https://github.com/eamodeorubio/openrouter-langfuse-agent-ts/commit/cd5ca8fabe2dbb3dce82ecec8e94a8c54a80a06a))
