# Spec Delta

## ADDED Requirements

### Requirement: Batch variants answer no price query
The queries `cheapest-blended`, `cheapest-input` and `within-budget` SHALL NOT return a batch variant, a model whose slug ends in `:batch`. The queries `matching` and `top-index` SHALL treat it as any model. This holds over what the requirements of those queries say they return.

#### Scenario: A cheaper batch variant
- **WHEN** `t/a:batch` meets every constraint and is cheaper than every other model
- **THEN** the results are as the table gives

| Query | Returns `t/a:batch` |
| --- | --- |
| `cheapest-blended`, `cheapest-input` | no: the cheapest of the others |
| `within-budget` | no |
| `matching` | yes |
| `top-index`, with the top score | yes |

#### Scenario: Another suffix
- **WHEN** the cheapest paid model is `t/a:tee`
- **THEN** `cheapest-blended` returns it
