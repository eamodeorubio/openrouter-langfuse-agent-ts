# Spec Delta

## ADDED Requirements

### Requirement: Instructions on batch variants
The system message SHALL say that a model whose slug ends in `:batch` is a batch variant: its prices apply only to requests sent through the Batch API, which answers later, usually within 24 hours and with some providers within a few days, and does not stream. It SHALL say that all endpoints of such a model are batch endpoints, whatever tier they show, `standard` included. The rule on naming no catalog tool still holds.

#### Scenario: What a batch variant is
- **WHEN** the system message is read
- **THEN** it states each fact above

### Requirement: Instructions keep batch prices apart
The system message SHALL tell the model: write the slug of a batch variant with its suffix; never state its price as the price of another model or of a live request; do not recommend it where someone waits for the answer.

#### Scenario: Keeping apart
- **WHEN** the system message is read
- **THEN** it states each rule above

### Requirement: Instructions on stating a batch price
The system message SHALL tell the model that whenever the answer states the price of a batch variant, offered or asked about, it says that it is a batch price and shows the request: `POST https://openrouter.ai/api/v1/batches`, with `model` set to the slug without the suffix and, to pin an endpoint, `"provider": {"only": ["<slug>"]}` beside `model`. This replaces the request of a live endpoint.

#### Scenario: Stating
- **WHEN** the system message is read
- **THEN** it states each rule above, the address and both request fields included

### Requirement: Instructions on offering a batch variant
The system message SHALL say that when the user says the work can wait, the answer MAY offer a batch variant beside the price of a live request, and that otherwise it does not recommend one. A user who says nothing about waiting has live work.

#### Scenario: Offering
- **WHEN** the system message is read
- **THEN** it states each rule above
