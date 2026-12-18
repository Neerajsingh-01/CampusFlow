# CampusFlow Database Architecture

## Scope and status

This document proposes the relational model for the Computer Applications / computing pilot at one campus. The model is designed to extend to more programs and campuses. It is an architecture document only: this task creates no entity classes, tables, migrations, controllers, or scheduling features.

The database is MySQL 8.0.46 with InnoDB. Table and column names below are logical names; implementation may use the project's chosen Java naming convention. Each main table uses a `BIGINT` surrogate primary key. Natural business identifiers are protected with unique constraints so that a retry cannot create a duplicate campus, program, room, or subject.

## 1. Architecture overview

The model separates four concerns:

1. **Academic structure** identifies the campus, year, program, semester, section, and smaller student batches.
2. **Catalogs and places** hold reusable subjects, faculty, buildings, floors, rooms, room types, and equipment.
3. **Scheduling inputs** describe which subject sessions a section needs, who may teach them, when resources are available, and which institutional rules apply.
4. **Schedule history** is reserved for immutable generated timetable versions, sessions, disruptions, candidate recovery schedules, and approval decisions.

The central academic join is `SectionSubject`: it says that a subject offered in a semester is taught to a particular section. `SchedulingRequirement` then expresses the required meeting pattern for that section or one of its student batches. This avoids putting lists of sections, faculty, equipment, or time slots into a single column.

### Common conventions

- Use `created_at` and `updated_at` audit timestamps where a record is mutable. Store event timestamps as UTC `TIMESTAMP(6)` values; store a campus IANA time-zone name on `Campus` for interpreting local teaching times.
- Use `DATE` and `TIME` for academic periods and recurring weekly schedules. A recurring Monday 09:00 class is a campus-local pattern, not a UTC instant.
- Use explicit status columns for records with history. Prefer marking a program, subject, faculty member, or room inactive over deleting a record already referenced by a timetable.
- Use foreign keys with `RESTRICT` for referenced academic and historical records. `CASCADE` is suitable for dependent junction rows such as `FacultyExpertise` or `RoomEquipment` when their parent is deliberately removed before it has history.
- Use MySQL-enforced `CHECK` constraints for simple row rules such as positive capacity and `start_time < end_time` (supported by MySQL 8.0.46).

## 2. Academic structure and catalog entities

| Entity | Primary key and important foreign keys | Purpose and important uniqueness |
|---|---|---|
| `Campus` | `campus_id` | A scheduling boundary with `campus_code`, name, IANA time zone, and optional latitude/longitude. `campus_code` is unique. The pilot has one row, while the model can hold multiple campuses. |
| `AcademicYear` | `academic_year_id`; FK `campus_id` | A named academic cycle with start/end dates and status. Unique `(campus_id, academic_year_code)`; check that the end follows the start. |
| `AcademicProgram` | `academic_program_id`; FK `campus_id` | A degree or program such as BCA, with code, name, award, and active status. Unique `(campus_id, program_code)`. |
| `Semester` | `semester_id`; FKs `academic_program_id`, `academic_year_id` | A program's scheduled term instance in an academic year. Stores semester number, dates, and status. Unique `(academic_program_id, academic_year_id, semester_number)`. This keeps the semester calendar for different programs/years explicit. |
| `Section` | `section_id`; FK `semester_id` | A teaching cohort in one semester, with section code and expected enrollment. Unique `(semester_id, section_code)`. |
| `StudentBatch` | `student_batch_id`; FK `section_id` | A subset of a section, commonly needed for practical/lab rotations. Unique `(section_id, batch_code)`; expected headcount must be positive when supplied. |
| `Subject` | `subject_id`; FK `campus_id` | A reusable campus catalog entry with subject code, title, and active status. Unique `(campus_id, subject_code)`. It does not store a semester because the same subject may be offered in many terms. |
| `SubjectOffering` | `subject_offering_id`; FKs `subject_id`, `semester_id` | Places a catalog subject in a program semester and holds term-specific details such as credits or compulsory/elective status. Unique `(semester_id, subject_id)`. The program is reached through `Semester`. |
| `SectionSubject` | `section_subject_id`; FKs `section_id`, `subject_offering_id` | Associates one offered subject with one section. Unique `(section_id, subject_offering_id)`. A composite FK including `semester_id` can ensure the section and offering belong to the same semester. |

`Subject` is the reusable catalog; `SubjectOffering` is the subject's curriculum placement in a semester; `SectionSubject` is the section's actual teaching assignment. That separation makes curriculum reuse possible without duplicating subject names or codes on every section.

## 3. Faculty, rooms, and spatial data

| Entity | Primary key and important foreign keys | Purpose and important uniqueness |
|---|---|---|
| `Faculty` | `faculty_id`; FK `campus_id` | Faculty identity and contact fields, staff code, and active status. Unique `(campus_id, staff_code)`; a non-null institutional email can also be unique per campus. No performance rating or teacher ranking is stored. |
| `FacultyExpertise` | Composite PK `(faculty_id, subject_id)`; FKs to `Faculty`, `Subject` | Many-to-many relationship describing subject expertise or a credential/reference. Store a qualification or note if needed, not a performance score. |
| `Building` | `building_id`; FK `campus_id` | Building code, name, and optional latitude/longitude. Unique `(campus_id, building_code)`. Building coordinates support approximate cross-building travel estimates. |
| `Floor` | `floor_id`; FK `building_id` | Floor code and level number. Unique `(building_id, floor_code)` and `(building_id, level_number)`. |
| `RoomType` | `room_type_id` | Controlled values such as lecture room, computer lab, or seminar room. `room_type_code` is unique. |
| `Room` | `room_id`; FKs `floor_id`, `room_type_id` | Room code, capacity, accessibility flags, and optional local map coordinates. Unique `(floor_id, room_code)`; check `capacity > 0`. The floor identifies its building. |
| `Equipment` | `equipment_id` | Reusable equipment catalog such as projector or workstation; unique equipment code. |
| `RoomEquipment` | Composite PK `(room_id, equipment_id)`; FKs to `Room`, `Equipment` | Many-to-many room equipment with optional quantity and condition/status. Equipment is not stored as a comma-separated list or JSON array. |
| `RoomTravelTime` (optional pilot table) | Composite PK `(from_room_id, to_room_id)`; both FKs to `Room` | Directed estimated transition minutes, with optional route/accessibility metadata. It supports a future room-transition constraint. Reject self-links and non-positive durations. |

The physical hierarchy is `Campus → Building → Floor → Room`. Building coordinates provide coarse geographic information; room map coordinates are local to a floor. `RoomTravelTime` can hold known routes between rooms. For a larger campus, a route-node/edge graph may scale better than storing every room pair.

## 4. Scheduling configuration

| Entity | Primary key and important foreign keys | Purpose and important uniqueness |
|---|---|---|
| `TimeSlot` | `time_slot_id`; FK `campus_id` | A candidate weekly window with day of week, start/end time, label, and teaching-window flag. Unique `(campus_id, day_of_week, start_time, end_time)`; check end is after start. It is a timetable grid, not a fixed session duration. |
| `FacultyAvailability` | `faculty_availability_id`; FKs `faculty_id`, `academic_year_id` | A recurring allowed day/time window for a faculty member in an academic year. Index by `(faculty_id, academic_year_id, day_of_week, start_time)`. A row is an allowed window; no rows means availability has not been configured and should not silently be treated as unrestricted. |
| `RoomAvailability` | `room_availability_id`; FKs `room_id`, `academic_year_id` | Recurring allowed room windows, with the same interval and indexing approach as faculty availability. |
| `SchedulingRequirement` | `scheduling_requirement_id`; FK `section_subject_id`; optional FKs `student_batch_id`, `required_room_type_id` | Defines session category, sessions per week, minimum/maximum duration, duration increment, and optional room/capacity needs. It can target a whole section or a student batch. Use a composite FK or service validation to ensure the batch belongs to the section in `SectionSubject`. Durations are data, never a hard-coded lab length. |
| `RequirementFaculty` | Composite PK `(scheduling_requirement_id, faculty_id)`; FKs to `SchedulingRequirement`, `Faculty` | Faculty eligible to teach a requirement, optionally with a role. The solver can choose among eligible faculty while each session records the final assignment. |
| `FixedActivity` | `fixed_activity_id`; FK `semester_id` | A fixed class-independent block such as an assembly or reserved event, with title, recurrence/date, day, start/end, and effective dates. Check that the end follows the start and that the selected recurrence has the required date/day fields. |
| `FixedActivitySection` | Composite PK `(fixed_activity_id, section_id)` | Sections affected by an activity. |
| `FixedActivityFaculty` | Composite PK `(fixed_activity_id, faculty_id)` | Faculty affected by an activity. |
| `FixedActivityRoom` | Composite PK `(fixed_activity_id, room_id)` | Rooms reserved by an activity. |
| `SchedulingConstraint` | `scheduling_constraint_id`; required FKs `campus_id`, `academic_year_id` | Academic-year institutional rules such as a teaching-day boundary, maximum consecutive teaching time, or minimum room transition. Fields use typed values (minutes, time, count, or decimal weight), with a code identifying the rule. Unique `(campus_id, academic_year_id, constraint_code)`. Hard/soft strength and weight describe timetable preference only, not faculty performance. |

Availability rows describe recurring allowed intervals. Fixed activities describe known blocks that must be reserved. `SchedulingRequirement` describes what must be scheduled. These are separate because a course need, a room's opening window, and an institutional rule are different facts.

### Interval and conflict handling

MySQL unique constraints prevent exact duplicates, but they do not prevent two intervals for the same faculty member or room from partially overlapping. The scheduling service must check overlap with `existing.start_time < proposed.end_time AND existing.end_time > proposed.start_time` for the same day/resource. Before publishing a timetable, validate all resource collisions and serialize publication for that semester in a transaction (for example, by locking the semester row). Do not rely on a `UNIQUE` key over start times to enforce non-overlap.

## 5. Future timetable and disruption model

These are planned logical entities only; they are not implemented in this task.

| Entity | Key relationships | Purpose |
|---|---|---|
| `GenerationRun` | FK `semester_id`; optional one-to-one output `TimetableVersion` | Audits a generation attempt: start/end time, status, solver/application version, input/config revision or hash, and concise result diagnostics. A failed run remains visible and does not replace a published schedule. |
| `TimetableVersion` | FK `semester_id`; optional unique FK `generation_run_id` | Immutable schedule snapshot with per-semester version number, draft/published/superseded state, and publication timestamps. Unique `(semester_id, version_number)`. |
| `TimetableSession` | FKs `timetable_version_id`, `scheduling_requirement_id` | One recurring meeting instance with weekday, start/end, and sequence number; optional calendar date for one-off sessions. The requirement identifies the section or student batch. Check positive duration and unique `(version_id, requirement_id, sequence_number)`. |
| `SessionFaculty` | Composite PK `(session_id, faculty_id)`; FKs to `TimetableSession`, `Faculty` | Final faculty assignment and role for a session. Index `(faculty_id, session_id)` for collision checks. |
| `SessionRoom` | Composite PK `(session_id, room_id)`; FKs to `TimetableSession`, `Room` | Final room assignment; a junction permits multiple rooms if a future teaching format needs them. Index `(room_id, session_id)`. |
| `SchedulingRequirementGroup` / `RequirementGroupMember` | Group belongs to `SectionSubject`; members reference requirements | Relates theory and practical requirements without embedding a list or a special-case column. The group can state a relationship such as same subject, batch rotation, or ordering preference. |
| `TimetableSessionLink` | Two FKs to `TimetableSession` | Connects actual session instances that must be paired or ordered, such as a particular theory meeting and its practical meeting. Store relationship type and enforce distinct session IDs. |
| `Disruption` | FK `campus_id`; optional FK to the affected/source timetable version | Records a dated disruption with category, affected time window, report time, status, and concise description. |
| `DisruptionAffectedSession` | Composite PK `(disruption_id, session_id)` | Identifies each timetable session affected by a disruption and the impact type. This explicit join avoids a polymorphic `resource_type/resource_id` reference with no enforceable FK. |
| `RecoveryProposal` | FK `disruption_id`, source timetable version | Groups one or more proposed recovery options and has a lifecycle status. |
| `RecoveryOption` | FK `recovery_proposal_id`; unique FK `proposed_timetable_version_id` | One candidate timetable version, with option number and feasibility metadata. A candidate is a draft snapshot; it does not become active until approved/published. |
| `RecoveryChange` | FK `recovery_option_id`; FKs to original and proposed `TimetableSession` | Records which original session was moved, replaced, or otherwise changed in a candidate. |
| `RecoveryDecision` | FK `recovery_proposal_id`; optional FK `recovery_option_id` | Append-only approval/rejection history with decision time, decision, comment, and future approver reference. Authentication is outside this task; later identity work can add a real approver FK. |

Published versions should be immutable. A correction creates a new version, preserving the prior schedule and the reasoning behind a recovery. MySQL does not provide a general partial unique index for “one published version per semester”; enforce one active version transactionally and validate before changing publication state.

## 6. Important constraints and indexes

### Uniqueness and checks

- Campus-scoped codes: unique campus/year code, campus/program code, campus/subject code, campus/building code, and campus/faculty staff code.
- Term-scoped codes: unique program/year/semester number; semester/section code; section/batch code; floor/building code; room/floor code.
- Curriculum joins: unique subject offering per semester and unique subject offering per section.
- Availability and time slots: unique exact resource/day/start/end window; end time after start time.
- Schedules: unique timetable version number per semester and unique session sequence per requirement/version.
- Positive values: capacity, session counts, duration step, and travel minutes must be greater than zero; min duration must not exceed max duration.
- Use composite FKs where practical to ensure records joined through a semester or section share the same parent. Add matching unique keys on the referenced parent columns as required by MySQL.

### Query indexes

In addition to primary/unique keys and indexes required by foreign keys, add indexes based on expected reads:

- `Semester(academic_year_id, academic_program_id, semester_number)` for term setup.
- `Section(semester_id, section_code)` and `SectionSubject(section_id, subject_offering_id)` for a section's curriculum.
- `Room(floor_id, room_type_id, capacity)` for room suitability searches.
- `FacultyAvailability(faculty_id, academic_year_id, day_of_week, start_time)` and `RoomAvailability(room_id, academic_year_id, day_of_week, start_time)` for window lookups.
- `SchedulingRequirement(section_subject_id, student_batch_id)` for generation inputs.
- `TimetableSession(timetable_version_id, day_of_week, start_time)` for timetable views.
- Reverse assignment indexes `SessionFaculty(faculty_id, session_id)` and `SessionRoom(room_id, session_id)` for faculty/room collision checks.
- `DisruptionAffectedSession(session_id, disruption_id)` for finding disruptions affecting one session.

Indexes should be checked against real query plans after the Stage 2 read/write endpoints exist; avoid indexing every column by default.

## 7. Normalization decisions

- **First normal form:** each field stores one value. Room equipment, eligible faculty, fixed-activity participants, and session assignments use junction tables instead of comma-separated values.
- **Second normal form:** attributes of a many-to-many relationship (for example, equipment quantity or faculty role) belong to the junction row and depend on its full key.
- **Third normal form:** campus, program, semester, room type, subject, and equipment descriptions are stored once in their own tables. A session points to a requirement; its section/batch is derived through the curriculum relation instead of copying section labels onto every session.
- **Historical consistency:** published timetable versions and decisions are retained. Referenced master data is made inactive instead of deleted.
- **No teacher scoring:** the schema stores eligibility, availability, and assignment only. It has no teacher performance ranking or score.

## 8. Mermaid ER diagrams

### Academic structure, catalog, and campus spaces

```mermaid
erDiagram
    CAMPUS ||--o{ ACADEMIC_YEAR : organizes
    CAMPUS ||--o{ ACADEMIC_PROGRAM : hosts
    ACADEMIC_PROGRAM ||--o{ SEMESTER : defines
    ACADEMIC_YEAR ||--o{ SEMESTER : contains
    SEMESTER ||--o{ SECTION : contains
    SECTION ||--o{ STUDENT_BATCH : subdivides
    CAMPUS ||--o{ SUBJECT : catalogs
    SEMESTER ||--o{ SUBJECT_OFFERING : offers
    SUBJECT ||--o{ SUBJECT_OFFERING : appears_in
    SECTION ||--o{ SECTION_SUBJECT : studies
    SUBJECT_OFFERING ||--o{ SECTION_SUBJECT : assigned_to
    CAMPUS ||--o{ FACULTY : employs
    FACULTY ||--o{ FACULTY_EXPERTISE : has
    SUBJECT ||--o{ FACULTY_EXPERTISE : matches
    CAMPUS ||--o{ BUILDING : contains
    BUILDING ||--o{ FLOOR : has
    FLOOR ||--o{ ROOM : contains
    ROOM_TYPE ||--o{ ROOM : classifies
    ROOM ||--o{ ROOM_EQUIPMENT : equipped_with
    EQUIPMENT ||--o{ ROOM_EQUIPMENT : installed_as
    ROOM ||--o{ ROOM_TRAVEL_TIME : route_origin
    ROOM ||--o{ ROOM_TRAVEL_TIME : route_destination

    CAMPUS {
        BIGINT campus_id PK
        VARCHAR campus_code UK
        VARCHAR name
        VARCHAR time_zone
    }
    ACADEMIC_YEAR {
        BIGINT academic_year_id PK
        BIGINT campus_id FK
        VARCHAR academic_year_code
        DATE starts_on
        DATE ends_on
    }
    ACADEMIC_PROGRAM {
        BIGINT academic_program_id PK
        BIGINT campus_id FK
        VARCHAR program_code
        VARCHAR name
    }
    SEMESTER {
        BIGINT semester_id PK
        BIGINT academic_program_id FK
        BIGINT academic_year_id FK
        SMALLINT semester_number
    }
    SECTION {
        BIGINT section_id PK
        BIGINT semester_id FK
        VARCHAR section_code
        INT expected_enrollment
    }
    STUDENT_BATCH {
        BIGINT student_batch_id PK
        BIGINT section_id FK
        VARCHAR batch_code
    }
    SUBJECT {
        BIGINT subject_id PK
        BIGINT campus_id FK
        VARCHAR subject_code
        VARCHAR title
    }
    SUBJECT_OFFERING {
        BIGINT subject_offering_id PK
        BIGINT semester_id FK
        BIGINT subject_id FK
        DECIMAL credits
    }
    SECTION_SUBJECT {
        BIGINT section_subject_id PK
        BIGINT section_id FK
        BIGINT subject_offering_id FK
    }
    FACULTY {
        BIGINT faculty_id PK
        BIGINT campus_id FK
        VARCHAR staff_code
        VARCHAR name
    }
    FACULTY_EXPERTISE {
        BIGINT faculty_id PK, FK
        BIGINT subject_id PK, FK
    }
    BUILDING {
        BIGINT building_id PK
        BIGINT campus_id FK
        VARCHAR building_code
        DECIMAL latitude
        DECIMAL longitude
    }
    FLOOR {
        BIGINT floor_id PK
        BIGINT building_id FK
        VARCHAR floor_code
        SMALLINT level_number
    }
    ROOM_TYPE {
        BIGINT room_type_id PK
        VARCHAR room_type_code UK
        VARCHAR name
    }
    ROOM {
        BIGINT room_id PK
        BIGINT floor_id FK
        BIGINT room_type_id FK
        INT capacity
        DECIMAL map_x
        DECIMAL map_y
    }
    EQUIPMENT {
        BIGINT equipment_id PK
        VARCHAR equipment_code UK
        VARCHAR name
    }
    ROOM_EQUIPMENT {
        BIGINT room_id PK, FK
        BIGINT equipment_id PK, FK
        INT quantity
    }
    ROOM_TRAVEL_TIME {
        BIGINT from_room_id PK, FK
        BIGINT to_room_id PK, FK
        SMALLINT estimated_minutes
    }
```

### Scheduling inputs and availability

```mermaid
erDiagram
    CAMPUS ||--o{ TIME_SLOT : grids
    CAMPUS ||--o{ SCHEDULING_CONSTRAINT : configures
    ACADEMIC_YEAR ||--o{ SCHEDULING_CONSTRAINT : applies_to
    FACULTY ||--o{ FACULTY_AVAILABILITY : has
    ACADEMIC_YEAR ||--o{ FACULTY_AVAILABILITY : bounds
    ROOM ||--o{ ROOM_AVAILABILITY : has
    ACADEMIC_YEAR ||--o{ ROOM_AVAILABILITY : bounds
    SECTION_SUBJECT ||--o{ SCHEDULING_REQUIREMENT : requires
    STUDENT_BATCH o|--o{ SCHEDULING_REQUIREMENT : optionally_targets
    ROOM_TYPE o|--o{ SCHEDULING_REQUIREMENT : optionally_needs
    SCHEDULING_REQUIREMENT ||--o{ REQUIREMENT_FACULTY : permits
    FACULTY ||--o{ REQUIREMENT_FACULTY : eligible_for
    SEMESTER ||--o{ FIXED_ACTIVITY : reserves
    FIXED_ACTIVITY ||--o{ FIXED_ACTIVITY_SECTION : affects
    SECTION ||--o{ FIXED_ACTIVITY_SECTION : attends
    FIXED_ACTIVITY ||--o{ FIXED_ACTIVITY_FACULTY : blocks
    FACULTY ||--o{ FIXED_ACTIVITY_FACULTY : reserved_for
    FIXED_ACTIVITY ||--o{ FIXED_ACTIVITY_ROOM : reserves
    ROOM ||--o{ FIXED_ACTIVITY_ROOM : blocked_by

    TIME_SLOT {
        BIGINT time_slot_id PK
        BIGINT campus_id FK
        TINYINT day_of_week
        TIME start_time
        TIME end_time
    }
    FACULTY_AVAILABILITY {
        BIGINT faculty_availability_id PK
        BIGINT faculty_id FK
    BIGINT academic_year_id FK
        TINYINT day_of_week
        TIME start_time
        TIME end_time
    }
    ROOM_AVAILABILITY {
        BIGINT room_availability_id PK
        BIGINT room_id FK
        BIGINT academic_year_id FK
        TINYINT day_of_week
        TIME start_time
        TIME end_time
    }
    SCHEDULING_REQUIREMENT {
        BIGINT scheduling_requirement_id PK
        BIGINT section_subject_id FK
        BIGINT student_batch_id FK
        VARCHAR session_kind
        SMALLINT sessions_per_week
        SMALLINT min_duration_minutes
        SMALLINT max_duration_minutes
    }
    REQUIREMENT_FACULTY {
        BIGINT scheduling_requirement_id PK, FK
        BIGINT faculty_id PK, FK
        VARCHAR role
    }
    SCHEDULING_CONSTRAINT {
        BIGINT scheduling_constraint_id PK
        BIGINT campus_id FK
        BIGINT academic_year_id FK
        VARCHAR constraint_code
        VARCHAR strength
    }
    FIXED_ACTIVITY {
        BIGINT fixed_activity_id PK
        BIGINT semester_id FK
        VARCHAR recurrence_type
        TINYINT day_of_week
        TIME start_time
        TIME end_time
    }
    FIXED_ACTIVITY_SECTION {
        BIGINT fixed_activity_id PK, FK
        BIGINT section_id PK, FK
    }
    FIXED_ACTIVITY_FACULTY {
        BIGINT fixed_activity_id PK, FK
        BIGINT faculty_id PK, FK
    }
    FIXED_ACTIVITY_ROOM {
        BIGINT fixed_activity_id PK, FK
        BIGINT room_id PK, FK
    }
```

### Generated schedules and disruption recovery (future)

```mermaid
erDiagram
    SEMESTER ||--o{ GENERATION_RUN : generates
    GENERATION_RUN ||--o| TIMETABLE_VERSION : produces
    SEMESTER ||--o{ TIMETABLE_VERSION : versions
    TIMETABLE_VERSION ||--o{ TIMETABLE_SESSION : contains
    SCHEDULING_REQUIREMENT ||--o{ TIMETABLE_SESSION : fulfills
    TIMETABLE_SESSION ||--o{ SESSION_FACULTY : assigned
    FACULTY ||--o{ SESSION_FACULTY : teaches
    TIMETABLE_SESSION ||--o{ SESSION_ROOM : assigned
    ROOM ||--o{ SESSION_ROOM : hosts
    SCHEDULING_REQUIREMENT_GROUP ||--o{ REQUIREMENT_GROUP_MEMBER : groups
    SCHEDULING_REQUIREMENT ||--o{ REQUIREMENT_GROUP_MEMBER : linked
    TIMETABLE_SESSION ||--o{ TIMETABLE_SESSION_LINK : first_session
    TIMETABLE_SESSION ||--o{ TIMETABLE_SESSION_LINK : second_session
    CAMPUS ||--o{ DISRUPTION : records
    TIMETABLE_VERSION o|--o{ DISRUPTION : source_schedule
    DISRUPTION ||--o{ DISRUPTION_AFFECTED_SESSION : affects
    TIMETABLE_SESSION ||--o{ DISRUPTION_AFFECTED_SESSION : impacted
    DISRUPTION ||--o{ RECOVERY_PROPOSAL : prompts
    RECOVERY_PROPOSAL ||--o{ RECOVERY_OPTION : offers
    TIMETABLE_VERSION ||--o{ RECOVERY_OPTION : candidate_version
    RECOVERY_OPTION ||--o{ RECOVERY_CHANGE : changes
    TIMETABLE_SESSION ||--o{ RECOVERY_CHANGE : original_session
    TIMETABLE_SESSION ||--o{ RECOVERY_CHANGE : proposed_session
    RECOVERY_PROPOSAL ||--o{ RECOVERY_DECISION : records
    RECOVERY_OPTION o|--o{ RECOVERY_DECISION : selected_option

    GENERATION_RUN {
        BIGINT generation_run_id PK
        BIGINT semester_id FK
        VARCHAR run_status
        VARCHAR solver_version
        TIMESTAMP started_at
        TIMESTAMP completed_at
    }
    TIMETABLE_VERSION {
        BIGINT timetable_version_id PK
        BIGINT semester_id FK
        BIGINT generation_run_id FK
        INT version_number
        VARCHAR publication_status
    }
    TIMETABLE_SESSION {
        BIGINT timetable_session_id PK
        BIGINT timetable_version_id FK
        BIGINT scheduling_requirement_id FK
        TINYINT day_of_week
        TIME start_time
        TIME end_time
    }
    SESSION_FACULTY {
        BIGINT timetable_session_id PK, FK
        BIGINT faculty_id PK, FK
        VARCHAR assignment_role
    }
    SESSION_ROOM {
        BIGINT timetable_session_id PK, FK
        BIGINT room_id PK, FK
    }
    DISRUPTION {
        BIGINT disruption_id PK
        BIGINT campus_id FK
        BIGINT source_version_id FK
        TIMESTAMP reported_at
        VARCHAR category
    }
    DISRUPTION_AFFECTED_SESSION {
        BIGINT disruption_id PK, FK
        BIGINT timetable_session_id PK, FK
    }
    RECOVERY_PROPOSAL {
        BIGINT recovery_proposal_id PK
        BIGINT disruption_id FK
        VARCHAR proposal_status
        TIMESTAMP created_at
    }
    RECOVERY_OPTION {
        BIGINT recovery_option_id PK
        BIGINT recovery_proposal_id FK
        BIGINT proposed_version_id FK
        INT option_number
    }
    RECOVERY_CHANGE {
        BIGINT recovery_change_id PK
        BIGINT recovery_option_id FK
        BIGINT original_session_id FK
        BIGINT proposed_session_id FK
    }
    RECOVERY_DECISION {
        BIGINT recovery_decision_id PK
        BIGINT recovery_proposal_id FK
        BIGINT recovery_option_id FK
        VARCHAR decision
        TIMESTAMP decided_at
    }
```

## 9. Decisions and trade-offs

- **Semester is a term instance.** It belongs to both a program and an academic year, so the same semester number can recur without overwriting dates or status from an earlier year.
- **Course catalog is separate from delivery.** A subject can be offered in several semesters and assigned to several sections without duplicate subject records.
- **Batch targeting is optional.** Theory can target a whole section; practicals can target one or more batches. Session duration is configurable through requirement data and is not fixed to a particular number of hours.
- **Room capability is relational.** Room type and equipment are searchable and constrainable without parsing free-form labels.
- **Travel data is optional.** Campus/building/floor/room location is captured from the start. A pilot can populate only known room travel times and later move to a route graph if pairwise routes become too large.
- **Constraints are typed and versioned per academic year.** A rule code plus typed value fields avoids arbitrary JSON and allows a rule catalog to be validated by application code. Copy campus defaults into each new academic year's rule set to preserve a term-specific snapshot. If rules later need per-faculty or per-room scope, add explicit scope tables with foreign keys instead of a generic `entity_type/entity_id` pair.
- **Historical schedules are immutable snapshots.** This costs storage but gives reproducibility, auditability, and a safe basis for disruption recovery.
- **Overlap checks belong in scheduling transactions.** MySQL has no general exclusion constraint for time ranges. Validate overlaps in the service and serialize publication; keep DB constraints for identity and simple row-level invariants.

## 10. Existing implementation risks to address before entity rollout

The current `application.properties` uses `spring.jpa.hibernate.ddl-auto=update` and `spring.jpa.show-sql=true`. No entity classes exist today, but as entities are added, `update` may change schema at application startup without a reviewed migration. Before the first Stage 2 entity is introduced, decide on a versioned schema migration workflow (for example, checked-in SQL migrations) and move Hibernate to schema validation in production-like environments. Keep SQL statement logging limited to local development. This task intentionally does not change either setting or add a migration dependency.

The database configuration points to `campusflow_db` and resolves the username/password from environment placeholders. During this verification, both variables were present in the Maven shell environment (presence only was checked), but MySQL returned an authentication rejection. No authenticated JDBC connection was established. The Spring context test still passed because it verifies application-context loading, not successful authentication with MySQL. Resolve and verify the environment/database account before treating persistence as ready for Stage 2 entity work. Never put credential values in this document or logs shared for review.
