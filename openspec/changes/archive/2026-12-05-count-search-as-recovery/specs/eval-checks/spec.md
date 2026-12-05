# Spec Delta

## MODIFIED Requirements

### Requirement: Recovery from a misspelled model
A case that declares a misspelled slug and its correction SHALL fail with `no-recovery` when the correction was not read in the round of the failed lookup of the misspelling or in a later one. A successful `get_model` of the correction reads it, and so does a successful `search_models` with an entry whose slug is exactly the correction. The answer SHALL hold the prices of the correction, or fail with `wrong-value`.

#### Scenario: Typo recovered
- **WHEN** `get_model` of `openai/gpt4o-mini` fails in round 1, a search runs in round 2 and `get_model` of `openai/gpt-4o-mini` succeeds in round 3
- **THEN** the run passes this check

#### Scenario: Recovered by a search
- **WHEN** `get_model` of `openai/gpt4o-mini` fails in round 1 and a search in round 2 lists `openai/gpt-4o-mini`
- **THEN** the run passes this check

#### Scenario: Searches that do not read it
- **WHEN** the lookup fails and the only later search is one of the rows
- **THEN** the run carries `no-recovery`

| Later search |
| --- |
| lists `openai/gpt-4o-mini-2024-07-18` and `openai/gpt-4o-mini:batch` only |
| fails |
| lists nothing |

#### Scenario: Both lookups in one round
- **WHEN** `get_model` of `openai/gpt4o-mini` fails in round 1 and `get_model` of `openai/gpt-4o-mini` succeeds in round 1
- **THEN** the run passes this check

#### Scenario: The correction came first
- **WHEN** the correction is read in round 1, by a lookup or a search, and the lookup of `openai/gpt4o-mini` fails in round 2
- **THEN** the run carries `no-recovery`

#### Scenario: Gave up
- **WHEN** the lookup fails and the run ends with an apology
- **THEN** it carries `no-recovery`
