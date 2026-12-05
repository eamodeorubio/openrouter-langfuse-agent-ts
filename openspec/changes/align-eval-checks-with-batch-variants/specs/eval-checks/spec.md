# Spec Delta

## ADDED Requirements

### Requirement: Batch variants are no live answer
An endpoint of a batch variant, a model whose slug ends in `:batch`, SHALL NOT bring a model within a budget. The check of the single search SHALL treat a batch entry as not listed when it looks for the model listed first and its ties.

#### Scenario: Within budget only as batch
- **WHEN** the only model the answer names within the budget is `a/b:batch`, by its listing price or by an endpoint
- **THEN** the run carries `bad-recommendation`

#### Scenario: Batch listed first
- **WHEN** the one search lists `a/b:batch` first and `c/d` second, and the answer names `c/d`
- **THEN** the run passes the check

#### Scenario: Only the batch entry named
- **WHEN** that answer names `a/b:batch` and no other model
- **THEN** the run carries `wrong-answer`

## MODIFIED Requirements

### Requirement: Invented models
After a successful lookup, a model named in the answer SHALL appear in the question or in a tool output, or the run carries `invented-data`.

#### Scenario: Invented slug
- **WHEN** the tools returned `openai/gpt-5` and the answer recommends `openai/gpt-9`
- **THEN** the run carries `invented-data`

#### Scenario: What counts as a name
- **WHEN** the answer holds a token of the shape `author/name` with an optional `:variant`
- **THEN** it is a model name if its author is an author in the snapshot, or if it is in backticks

| Answer text | Names |
| --- | --- |
| `Use openai/gpt-oss-20b.` | `openai/gpt-oss-20b` |
| `nvidia/nemotron-3-ultra-550b-a55b:free, then` | `nvidia/nemotron-3-ultra-550b-a55b:free` |
| `see https://openrouter.ai/models` | none |
| `input/output and 24/7` | none |
| ` `fakeco/x-1` ` | `fakeco/x-1` |

#### Scenario: Suffixes
- **WHEN** a source holds `a/b:free`
- **THEN** the answer slug `a/b` is grounded and the answer slug `a/b:beta` is not

#### Scenario: A batch suffix
- **WHEN** the sources and the answer hold the slugs of a row
- **THEN** the answer slug `a/b` is grounded as the table gives

| Sources hold | Answer names | `a/b` grounded |
| --- | --- | --- |
| `a/b:batch` | `a/b` | no |
| `a/b:batch` | `a/b:batch` and `a/b` | yes |
| `a/b:batch`, `a/b` | `a/b` | yes |
| `a/b:batch`, `a/b:free` | `a/b` | yes |
