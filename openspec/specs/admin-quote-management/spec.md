# admin-quote-management Specification

## Purpose

確保 `Staff` 在後台管理 `Quote` 時，特批手動折數能穩定持久化而不因局部修改被覆蓋，並明確區分一般儲存、正式報價發送／重寄與代標記確認的通知觸發行為，避免誤寄或漏寄信件。

## Requirements

### Requirement: Manual discount override persists across partial updates

The system SHALL persist an explicit `discount_rate_override` value (greater than 0 and less than or equal to 1) separately from the calculated discount tier, preserve it on partial updates that omit the field, and revert to automatic tier pricing only when explicitly cleared with `null`.

#### Scenario: Partial update without override field preserves manual discount

- **WHEN** a `Quote` has a saved manual discount override (such as `0.85`) and `Staff` sends a partial `PATCH` updating only `internalNotes` without `discountRateOverride`
- **THEN** the system preserves `discountRateOverride` as `0.85` and keeps the quote discount and total calculated using `0.85`

#### Scenario: Explicitly passing null clears manual discount

- **WHEN** a `Quote` has a saved manual discount override and `Staff` explicitly submits `discountRateOverride: null`
- **THEN** the system sets `discount_rate_override` to `NULL` and recalculates `discountRate` and `totalAmount` using the automatic tier discount

#### Scenario: Invalid override value is rejected

- **WHEN** `Staff` submits a `discountRateOverride` less than or equal to `0` or greater than `1`
- **THEN** the system rejects the update with HTTP `400` and does not modify the persisted `Quote`

#### Scenario: Admin quote editor restores saved override on reload

- **WHEN** `Staff` reloads the edit page of a `Quote` that has a saved `discountRateOverride`
- **THEN** the manual discount input field is pre-filled with that saved override value and subsequent saves preserve it unless cleared

### Requirement: Quote notification sends only on first quoting or explicit resend

The system SHALL send the formal quote notification email to the `Customer` only when a `Quote` transitions from a non-`quoted` status into `quoted`, or when `Staff` explicitly requests resending the quote notification for an already `quoted` record.

#### Scenario: Transitioning to quoted sends formal quote email

- **WHEN** `Staff` updates a `Quote` from `submitted` to `quoted`
- **THEN** the system sends the formal quote notification email to the `Customer`

#### Scenario: Routine save of already-quoted quote skips email

- **WHEN** a `Quote` is already in `quoted` status and `Staff` clicks routine save (without requesting resend notification)
- **THEN** the system saves the updated fields and does NOT resend the formal quote notification email to the `Customer`

#### Scenario: Explicit resend on already-quoted quote sends email

- **WHEN** a `Quote` is already in `quoted` status and `Staff` explicitly triggers resend formal quote (`sendQuoteNotification: true`)
- **THEN** the system sends the formal quote notification email to the `Customer`

### Requirement: Staff-initiated acceptance notifies customer without duplicating owner alerts

The system SHALL send the order confirmation email to the `Customer` when `Staff` transitions a `Quote` from a non-`accepted` status into `accepted` from the admin panel, while suppressing redundant Email and LINE push alerts to `Staff`.

#### Scenario: Staff marks quote accepted on behalf of customer

- **WHEN** `Staff` transitions a `Quote` from `quoted` (or `submitted` with all prices filled) to `accepted` via the admin API
- **THEN** the system sends the acceptance confirmation email to the `Customer` and does NOT send owner Email or LINE push notifications

#### Scenario: Saving already-accepted quote does not resend confirmation email

- **WHEN** a `Quote` is already in `accepted` status and `Staff` updates `internalNotes`
- **THEN** the system does NOT resend the acceptance confirmation email to the `Customer`
