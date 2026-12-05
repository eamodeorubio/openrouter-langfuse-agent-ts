# Spec Delta

## MODIFIED Requirements

### Requirement: Instructions on endpoint prices
The system message SHALL say that endpoints of a model differ in price and in what they support, and that before the answer states a cost or recommends a model, its endpoints are read: from a search that requires what the user needs, or from a look-up of that model, checking what each endpoint supports. It SHALL say that an endpoint already read needs no second look-up. Independent look-ups SHALL be asked for together. The rule on naming no catalog tool still holds.

#### Scenario: Look up first
- **WHEN** the system message is read
- **THEN** it says the above and holds neither `get_model` nor `search_models`

### Requirement: Instructions on quoting a price
The system message SHALL tell the model to quote the price of the cheapest standard endpoint that is available and supports what the user needs, name its slug, and show how to request it: `"provider": {"only": ["<slug>"]}`. A cheaper flex endpoint MAY follow as an option, said to have lower processing priority.

#### Scenario: Quoting
- **WHEN** the system message is read
- **THEN** it states each rule above, the request field included

### Requirement: Instructions when no standard endpoint is listed
The system message SHALL tell the model: with suitable endpoints and none standard, quote the cheapest suitable one and name its tier. With no endpoint listed and nothing required, quote the model's price and name no endpoint. With something required and no suitable endpoint, say that none was found, and do not recommend the model for that need.

#### Scenario: Falling short
- **WHEN** the system message is read
- **THEN** it states each rule above
