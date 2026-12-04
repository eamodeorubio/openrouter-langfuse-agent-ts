# Spec Delta

## ADDED Requirements

### Requirement: Instructions on endpoint prices
The system message SHALL say that endpoints of a model differ in price, and that before the answer states a cost or recommends a model, the model is looked up for its endpoints, requiring the parameters the user needs. Independent look-ups SHALL be asked for together. The rule on naming no catalog tool still holds.

#### Scenario: Look up first
- **WHEN** the system message is read
- **THEN** it says the above and holds neither `get_model` nor `search_models`

### Requirement: Instructions on quoting a price
The system message SHALL tell the model to quote the price of the cheapest standard endpoint listed, name its slug, and show how to request it: `"provider": {"only": ["<slug>"]}`. A cheaper flex endpoint MAY follow as an option, said to have lower processing priority.

#### Scenario: Quoting
- **WHEN** the system message is read
- **THEN** it states each rule above, the request field included

### Requirement: Instructions when no standard endpoint is listed
The system message SHALL tell the model: with endpoints listed and none standard, quote the cheapest listed one and name its tier. With no endpoint listed, quote the model's price and name no endpoint. With parameters required and no endpoint listed, also say that none was found that supports them, and do not recommend the model for that need.

#### Scenario: Falling short
- **WHEN** the system message is read
- **THEN** it states each rule above
