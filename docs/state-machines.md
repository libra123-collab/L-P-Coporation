# Máy Trạng thái Nghiệp vụ (State Machines)

Triển khai tại `src/server/stateMachines.ts`, từ chối mọi chuyển trạng thái sai với HTTP `409 INVALID_STATE_TRANSITION`.

1. **service_request**: `DRAFT -> SUBMITTED -> UNDER_REVIEW -> ASSESSMENT_PENDING -> ASSESSED` | Nhánh: `NEEDS_INFO <-> UNDER_REVIEW/SUBMITTED`, `REJECTED`, `CANCELLED`.
2. **technical_assessment**: `ASSIGNED -> IN_PROGRESS -> FEASIBLE | NOT_FEASIBLE`.
3. **quote**: `DRAFT -> SENT -> ACCEPTED | REJECTED | EXPIRED | SUPERSEDED`.
4. **order**: `AWAITING_PAYMENT -> FUNDED -> ACTIVE -> AWAITING_SETTLEMENT -> FULFILLED -> CLOSED` | Nhánh: `CANCELLED`, `DISPUTED`.
5. **payment**: `PENDING -> PROCESSING -> VERIFIED | FAILED`; `VERIFIED -> REFUND_PENDING -> REFUNDED` (theo dõi `refundedMinor` độc lập, webhook trễ không làm lùi trạng thái).
6. **project**: `ASSIGNED -> PLANNED -> IN_PROGRESS -> REVIEW -> ACCEPTED -> HANDED_OVER -> CLOSED` | Nhánh: `REWORK`, `ON_HOLD`, `CANCELLED`.
7. **milestone**: `NOT_STARTED -> IN_PROGRESS -> SUBMITTED -> APPROVED | REWORK_REQUIRED | BLOCKED`.
8. **task**: `TODO <-> IN_PROGRESS <-> BLOCKED`, `IN_PROGRESS -> DONE`.
9. **qa_check**: `PENDING -> PASSED | FAILED`; `FAILED -> PENDING`.
10. **acceptance**: `PENDING -> APPROVED | REWORK_REQUIRED`.
11. **change_request**: `DRAFT -> EVALUATING -> PROPOSED -> APPROVED -> APPLIED` | Nhánh: `REJECTED`, `CANCELLED`.
12. **application**: `RECEIVED -> SCREENING -> INTERVIEW -> OFFERED -> HIRED` | Nhánh: `REJECTED`, `WITHDRAWN`.
13. **support_ticket**: `OPEN -> IN_PROGRESS <-> WAITING_CUSTOMER -> RESOLVED -> CLOSED`.
14. **job_post**: `DRAFT -> PENDING_APPROVAL -> PUBLISHED <-> PAUSED -> CLOSED`.
15. **document_access_grant**: `ACTIVE -> REVOKED | EXPIRED`.
16. **exception_approval**: `PENDING -> APPROVED | REJECTED`.
