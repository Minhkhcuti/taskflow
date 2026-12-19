# TaskFlow - Business Rules

| Document Information | Details                      |
| -------------------- | ---------------------------- |
| Project Name         | TaskFlow                     |
| Document             | Business Rules Specification |
| Author               | Nguyen The Tu                |
| Version              | 1.0                          |
| Target Release       | MVP v0.1.0                   |

## 1. Introduction

### 1.1. Purpose

This document defines the business rules governing the
operation of the TaskFlow platform.

These rules establish the constraints, permissions, validation
requirements, and operational boundaries that must be enforced
throughout the application.

Business rules shall be implemented consistently across the
backend, database, and frontend where applicable.

The backend shall remain the authoritative enforcement layer
for business rules and access control.

### 1.2. References

- [Project Overview](./project-overview.md)
- [Software Requirements Specification](./srs.md)
- [User Stories](./user-stories.md)
- [Permission Matrix](./permission-matrix.md)

### 1.3. Rule Identification

Each business rule has a unique identifier using the
following naming convention.

BR-[MODULE]-[NUMBER]

| Module                | Prefix  |
| --------------------- | ------- |
| Authentication        | BR-AUTH |
| User Management       | BR-USER |
| Workspace Management  | BR-WS   |
| Member Management     | BR-MEM  |
| Invitation Management | BR-INV  |
| Project Management    | BR-PRJ  |
| Task Management       | BR-TASK |
| Kanban Board          | BR-KAN  |
| Collaboration         | BR-COL  |
| Data Integrity        | BR-DATA |

## 2. Authentication and Authorization Rules

| ID         | Business Rule                                                                                                                  | Related Requirements   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| BR-AUTH-01 | Each account must have a unique normalized email address.                                                                      | FR-AUTH-01             |
| BR-AUTH-02 | Registration shall require a full name, valid email address, and password.                                                     | FR-AUTH-01             |
| BR-AUTH-03 | Passwords must be stored using an approved adaptive one-way password hashing algorithm.                                        | NFR-SEC-01             |
| BR-AUTH-04 | Authentication shall succeed only when the supplied credentials are valid.                                                     | FR-AUTH-02             |
| BR-AUTH-05 | Protected resources require valid authentication.                                                                              | FR-AUTH-06             |
| BR-AUTH-06 | Access tokens must have a limited validity period.                                                                             | FR-AUTH-03             |
| BR-AUTH-07 | Expired or revoked refresh sessions must not issue new access tokens.                                                          | FR-AUTH-04             |
| BR-AUTH-08 | Logout shall revoke the current session. Subsequent protected requests associated with that revoked session shall be rejected. | FR-AUTH-05, NFR-SEC-07 |
| BR-AUTH-09 | Failed login responses shall not reveal whether a particular account exists.                                                   | FR-AUTH-02, NFR-SEC-08 |
| BR-AUTH-10 | Workspace authorization must be evaluated using current membership and role information on the server.                         | FR-AUTH-07             |
| BR-AUTH-11 | Frontend visibility of an action shall not replace backend permission validation.                                              | NFR-SEC-03             |
| BR-AUTH-12 | Authentication and permission changes shall take effect for subsequent protected requests.                                     | FR-AUTH-07, NFR-SEC-03 |

### 2.1. Email Normalization

Before uniqueness validation and account lookup, the system
shall trim surrounding whitespace and convert email addresses
to lowercase.

The system shall apply the same normalization rules during
registration and authentication.

Email ownership verification and password recovery are outside
the initial MVP.

### 2.2. Session Management

A user may have multiple authenticated sessions.

Logging out from one session shall revoke that session
without automatically revoking other active sessions.

Changing the account password shall revoke all existing
sessions associated with the account.

The user shall authenticate again using the new password.

Detailed token lifetimes and implementation mechanisms shall
be established during authentication design.

## 3. User Management Rules

| ID         | Business Rule                                                                            | Related Requirements   |
| ---------- | ---------------------------------------------------------------------------------------- | ---------------------- |
| BR-USER-01 | Users may view and update their own personal profiles.                                   | FR-USER-01, FR-USER-02 |
| BR-USER-02 | Users must verify their current password before changing it.                             | FR-USER-03             |
| BR-USER-03 | Changing an account password must invalidate existing authentication sessions.           | FR-USER-03             |
| BR-USER-04 | Account email addresses cannot be modified through the MVP profile update functionality. | FR-USER-02             |
| BR-USER-05 | Sensitive account information must not be exposed through profile responses.             | NFR-SEC-08             |
| BR-USER-06 | A user may create and participate in multiple workspaces.                                | FR-WS-01, FR-WS-02     |

User accounts are independent of workspace memberships.

Removing a user from a workspace shall not delete or disable
the user's account.

Account deletion and email address modification are excluded
from the initial MVP.

## 4. Workspace Management Rules

| ID       | Business Rule                                                                            | Related Requirements |
| -------- | ---------------------------------------------------------------------------------------- | -------------------- |
| BR-WS-01 | A workspace must have exactly one active owner.                                          | FR-WS-01             |
| BR-WS-02 | The creator of a workspace automatically becomes its owner.                              | FR-WS-01             |
| BR-WS-03 | Workspace creation and owner membership creation must occur atomically.                  | FR-WS-01, NFR-REL-02 |
| BR-WS-04 | Users may access only workspaces in which they have active membership.                   | FR-WS-02, FR-WS-03   |
| BR-WS-05 | Owners and administrators may update permitted workspace information.                    | FR-WS-04             |
| BR-WS-06 | Only the current owner may archive or restore a workspace.                               | FR-WS-05, FR-WS-06   |
| BR-WS-07 | Only the current owner may transfer workspace ownership.                                 | FR-WS-07             |
| BR-WS-08 | Ownership may be transferred only to another active member of the same workspace.        | FR-WS-07             |
| BR-WS-09 | Ownership transfer must preserve exactly one owner throughout the committed transaction. | FR-WS-07, NFR-REL-02 |
| BR-WS-10 | The former owner becomes an administrator after successful ownership transfer.           | FR-WS-07             |
| BR-WS-11 | A workspace owner cannot leave or be removed before transferring ownership.              | FR-MEM-06, FR-MEM-07 |
| BR-WS-12 | Workspace names must not be empty or contain only whitespace.                            | FR-WS-01, FR-WS-04   |

### 4.1. Workspace Lifecycle

| Status   | Description                                                 |
| -------- | ----------------------------------------------------------- |
| ACTIVE   | The workspace is available for authorized operations.       |
| ARCHIVED | The workspace is available for authorized read-only access. |

Allowed transitions:

- ACTIVE -> ARCHIVED
- ARCHIVED -> ACTIVE

Only the workspace owner may perform these transitions.

### 4.2. Archived Workspace Restrictions

When a workspace is archived:

- Existing projects and tasks remain available for authorized viewing.
- Workspace information cannot be modified.
- Projects cannot be created, modified, archived, or restored.
- Tasks cannot be created, modified, assigned, moved, or deleted.
- Comments cannot be created, edited, or deleted.
- Membership and role changes are disabled.
- Ownership transfer is disabled until the workspace is restored.
- Pending invitations are canceled.
- New invitations cannot be created or accepted.

Restoring a workspace shall not automatically restore
individually archived projects or canceled invitations.

Archiving is a reversible lifecycle operation. Permanent
workspace deletion is outside the initial MVP.

## 5. Workspace Membership Rules

| ID        | Business Rule                                                                                                    | Related Requirements |
| --------- | ---------------------------------------------------------------------------------------------------------------- | -------------------- |
| BR-MEM-01 | Each user may have at most one active membership in a workspace.                                                 | FR-MEM-02            |
| BR-MEM-02 | Every workspace membership must have one supported workspace role.                                               | FR-MEM-05            |
| BR-MEM-03 | Supported workspace roles are OWNER, ADMIN, and MEMBER.                                                          | FR-AUTH-07           |
| BR-MEM-04 | A user's role is scoped to the corresponding workspace.                                                          | FR-AUTH-07           |
| BR-MEM-05 | Only the owner may promote a member to ADMIN or demote an administrator to MEMBER.                               | FR-MEM-05            |
| BR-MEM-06 | Administrators cannot remove or change the roles of the owner or other administrators.                           | FR-MEM-05, FR-MEM-06 |
| BR-MEM-07 | Owners may remove administrators and regular members.                                                            | FR-MEM-06            |
| BR-MEM-08 | Administrators may remove regular members.                                                                       | FR-MEM-06            |
| BR-MEM-09 | Non-owner members may voluntarily leave an active workspace.                                                     | FR-MEM-07            |
| BR-MEM-10 | Removed or inactive members immediately lose workspace and project access.                                       | FR-MEM-06            |
| BR-MEM-11 | Membership removal shall invalidate dependent project memberships.                                               | FR-MEM-06            |
| BR-MEM-12 | Membership removal shall clear current task assignments associated with that member in the workspace.            | FR-MEM-06            |
| BR-MEM-13 | Removing a member shall preserve existing account information, task creator references, and historical comments. | FR-MEM-06            |
| BR-MEM-14 | Leaving or being removed from a workspace shall have equivalent membership cleanup effects.                      | FR-MEM-07            |
| BR-MEM-15 | Membership removal and dependent cleanup operations shall be atomic.                                             | NFR-REL-02           |

### 5.1. Workspace Roles

| Role   | Description                                                                                      |
| ------ | ------------------------------------------------------------------------------------------------ |
| OWNER  | Responsible for ownership, lifecycle management, administrative operations, and role management. |
| ADMIN  | Responsible for managing projects, regular members, invitations, and tasks.                      |
| MEMBER | Responsible for participating in assigned projects and permitted collaborative operations.       |

Detailed authorization rules are defined in
[Permission Matrix](./permission-matrix.md).

### 5.2. Membership Removal Workflow

When a member is removed or voluntarily leaves:

1. Validate that the membership exists and is active.
2. Validate the actor's permission to perform the operation.
3. Reject the operation if the affected user is the owner.
4. Remove or deactivate the workspace membership.
5. Remove or deactivate dependent project memberships.
6. Clear current task assignee references for the affected user.
7. Preserve tasks and comments previously created by that user.
8. Commit all related changes as one transaction.

If any required operation fails, all changes must be rolled back.

Dependent cleanup may affect archived projects because
maintaining valid memberships and task assignments is a
system-level integrity operation.

Previously deleted or completed tasks shall not retain an
invalid current assignee reference.

Detailed assignment history may be introduced through the
activity history module in a future release.

### 5.3. Rejoining a Workspace

A former member may rejoin a workspace through a new valid
invitation.

The restored or newly created membership shall receive
the MEMBER role.

Previous administrative privileges, project memberships,
and task assignments shall not be restored automatically.

## 6. Invitation Management Rules

| ID        | Business Rule                                                                                                                      | Related Requirements  |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| BR-INV-01 | Only workspace owners and administrators may create invitations.                                                                   | FR-MEM-01             |
| BR-INV-02 | Invitations may target existing registered accounts only.                                                                          | FR-MEM-01             |
| BR-INV-03 | Every invitation must identify a target workspace and recipient account.                                                           | FR-MEM-01             |
| BR-INV-04 | Invitations shall expire seven days after creation.                                                                                | FR-MEM-02             |
| BR-INV-05 | Duplicate valid pending invitations for the same workspace and recipient are prohibited.                                           | FR-MEM-01             |
| BR-INV-06 | Existing active workspace members cannot be invited to the same workspace.                                                         | FR-MEM-01             |
| BR-INV-07 | Only the intended recipient account may accept or decline an invitation.                                                           | FR-MEM-02, FR-MEM-03  |
| BR-INV-08 | Only valid pending invitations may be accepted or declined.                                                                        | FR-MEM-02, FR-MEM-03  |
| BR-INV-09 | Accepted invitations shall create or reactivate a MEMBER membership.                                                               | FR-MEM-02             |
| BR-INV-10 | Membership creation and invitation acceptance must be atomic.                                                                      | FR-MEM-02, NFR-REL-02 |
| BR-INV-11 | Owner and administrator roles may not be granted directly through MVP invitations.                                                 | FR-MEM-01             |
| BR-INV-12 | Owners and administrators may cancel valid pending workspace invitations.                                                          | FR-MEM-08             |
| BR-INV-13 | Terminal invitation states cannot be reversed. A new invitation is required.                                                       | FR-MEM-02, FR-MEM-08  |
| BR-INV-14 | Invitations cannot be created or accepted for archived workspaces.                                                                 | FR-MEM-01, FR-MEM-02  |
| BR-INV-15 | Users shall view only invitations addressed to their account unless they have administrative permission for the issuing workspace. | FR-MEM-09             |

### 6.1. Invitation Statuses

| Status   | Description                                          |
| -------- | ---------------------------------------------------- |
| PENDING  | The invitation is awaiting a recipient decision.     |
| ACCEPTED | The recipient accepted the invitation.               |
| DECLINED | The recipient declined the invitation.               |
| EXPIRED  | The invitation exceeded its validity period.         |
| CANCELED | An authorized administrator canceled the invitation. |

### 6.2. Invitation Lifecycle

Allowed transitions:

- PENDING -> ACCEPTED
- PENDING -> DECLINED
- PENDING -> EXPIRED
- PENDING -> CANCELED

An invitation is considered expired once the current time
reaches or exceeds its expiration timestamp, even if a
scheduled cleanup operation has not updated its stored status.

Invitations shall be delivered through the application.

Email addresses may be used for authorized exact account lookup,
but invitation acceptance must be bound to the intended registered
account identifier.

External email delivery is outside the initial MVP.

## 7. Project Management Rules

| ID        | Business Rule                                                                          | Related Requirements |
| --------- | -------------------------------------------------------------------------------------- | -------------------- |
| BR-PRJ-01 | Each project must belong to exactly one workspace.                                     | FR-PRJ-01            |
| BR-PRJ-02 | Only workspace owners and administrators may create projects.                          | FR-PRJ-01            |
| BR-PRJ-03 | Project names must not be empty or contain only whitespace.                            | FR-PRJ-01, FR-PRJ-04 |
| BR-PRJ-04 | Owners and administrators may access all projects within their workspace.              | FR-PRJ-02, FR-PRJ-03 |
| BR-PRJ-05 | Regular members may access only projects in which they have active project membership. | FR-PRJ-02, FR-PRJ-03 |
| BR-PRJ-06 | Project members must be active members of the parent workspace.                        | FR-PRJ-05            |
| BR-PRJ-07 | Duplicate project membership is prohibited.                                            | FR-PRJ-05            |
| BR-PRJ-08 | Only owners and administrators may manage project memberships.                         | FR-PRJ-05, FR-PRJ-06 |
| BR-PRJ-09 | Removing a project member clears their current task assignments within that project.   | FR-PRJ-06            |
| BR-PRJ-10 | Removing project membership shall not remove workspace membership.                     | FR-PRJ-06            |
| BR-PRJ-11 | Only owners and administrators may archive or restore projects.                        | FR-PRJ-07, FR-PRJ-08 |
| BR-PRJ-12 | Project restoration requires an active parent workspace.                               | FR-PRJ-08            |
| BR-PRJ-13 | Projects cannot be transferred between workspaces in the MVP.                          | FR-PRJ-01            |
| BR-PRJ-14 | Project progress shall be calculated from the current non-deleted tasks.               | FR-PRJ-09            |
| BR-PRJ-15 | The project creator shall be included as an initial project member.                    | FR-PRJ-01, FR-PRJ-05 |

### 7.1. Project Lifecycle

| Status   | Description                                                |
| -------- | ---------------------------------------------------------- |
| ACTIVE   | The project supports authorized read and write operations. |
| ARCHIVED | The project supports authorized read-only operations.      |

Allowed transitions:

- ACTIVE -> ARCHIVED
- ARCHIVED -> ACTIVE

Project writes are permitted only when both the project
and its parent workspace are active.

### 7.2. Project Membership

Project membership determines regular member access and
task assignment eligibility.

The MVP does not define additional project-level roles.

Workspace owners and administrators may manage projects
without explicit project membership.

However, any user, including an owner or administrator,
must have active project membership before being assigned
a task within that project.

### 7.3. Project Progress Calculation

Project progress is calculated as follows:

Progress (%) = (Completed Tasks / Total Tasks) \* 100

Completed tasks are non-deleted tasks with the DONE status.

Total tasks include all non-deleted tasks belonging to
the project.

When a project contains no tasks, its progress is 0%.

Example:

| Metric          | Value |
| --------------- | ----- |
| Total Tasks     | 20    |
| Completed Tasks | 15    |
| Progress        | 75%   |

Project progress is derived from task data and shall not
require a manually maintained completion percentage.

## 8. Task Management Rules

| ID         | Business Rule                                                                                                        | Related Requirements     |
| ---------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| BR-TASK-01 | Each task must belong to exactly one existing project.                                                               | FR-TASK-01               |
| BR-TASK-02 | A task must have a title and creator.                                                                                | FR-TASK-01               |
| BR-TASK-03 | Only authorized users may create tasks in active projects within active workspaces.                                  | FR-TASK-01               |
| BR-TASK-04 | Each task may have at most one primary assignee.                                                                     | FR-TASK-05               |
| BR-TASK-05 | Tasks may remain unassigned.                                                                                         | FR-TASK-06               |
| BR-TASK-06 | A task assignee must be an active member of its project and parent workspace.                                        | FR-TASK-05               |
| BR-TASK-07 | Only owners and administrators may assign or unassign tasks.                                                         | FR-TASK-05, FR-TASK-06   |
| BR-TASK-08 | Regular members may update tasks assigned to them or unassigned tasks they created within their accessible projects. | FR-TASK-03               |
| BR-TASK-09 | Owners and administrators may manage all tasks within their workspace.                                               | FR-TASK-03               |
| BR-TASK-10 | Only owners and administrators may delete tasks.                                                                     | FR-TASK-04               |
| BR-TASK-11 | The task due date must not precede its start date when both dates are provided.                                      | FR-TASK-08               |
| BR-TASK-12 | New tasks use BACKLOG as their default status when no status is specified.                                           | FR-TASK-01               |
| BR-TASK-13 | New tasks use MEDIUM as their default priority when no priority is specified.                                        | FR-TASK-01               |
| BR-TASK-14 | Task status and priority must use supported predefined values.                                                       | FR-TASK-07, FR-TASK-09   |
| BR-TASK-15 | Tasks cannot be transferred between projects in the MVP.                                                             | FR-TASK-03               |
| BR-TASK-16 | Archived projects and workspaces prohibit user-initiated task modifications.                                         | FR-TASK-03               |
| BR-TASK-17 | Task search, filtering, sorting, and pagination shall respect resource access permissions.                           | FR-TASK-10 to FR-TASK-13 |
| BR-TASK-18 | Deleted tasks shall be excluded from active task lists, boards, search results, and progress calculations.           | FR-TASK-04               |
| BR-TASK-19 | Conflicting concurrent task updates shall be detected and handled explicitly.                                        | NFR-REL-04               |
| BR-TASK-20 | Task creator identity and creation time shall be assigned by the server and remain immutable.                        | FR-TASK-01               |

### 8.1. Task Statuses

| Status      | Description                           |
| ----------- | ------------------------------------- |
| BACKLOG     | Planned work awaiting prioritization. |
| TODO        | Work ready to be started.             |
| IN_PROGRESS | Work currently being performed.       |
| IN_REVIEW   | Work awaiting review or verification. |
| DONE        | Completed work.                       |

### 8.2. Task Status Transitions

The MVP uses a flexible workflow.

Authorized editors may move a task between any supported
statuses according to project requirements.

Returning a completed task to an earlier status is allowed.

A task already in a target status does not require a new
status transition, although its position may be changed.

Custom statuses, approval gates, and configurable workflow
transition restrictions are outside the initial MVP.

### 8.3. Task Priorities

| Priority | Description                   |
| -------- | ----------------------------- |
| LOW      | Low urgency.                  |
| MEDIUM   | Normal urgency.               |
| HIGH     | High urgency.                 |
| URGENT   | Requires immediate attention. |

### 8.4. Task Creation by Regular Members

Regular project members may create tasks within projects
they can access.

Tasks created by regular members shall initially be unassigned.

Assignment and reassignment require an owner or administrator.

Regular members may edit permitted task fields, including:

- Title.
- Description.
- Priority.
- Start date.
- Due date.
- Status.
- Kanban position.

The system shall reject attempts to modify protected fields,
including creator identity, parent project, and assignee.

### 8.5. Task Deletion

Task deletion shall be implemented as logical deletion
for the initial MVP design.

Deleted tasks and associated comments shall no longer be
accessible through normal application operations.

Task restoration and permanent purge functionality are outside
the initial release.

The deletion operation shall preserve database integrity and
prevent access through direct resource identifiers.

### 8.6. Task List Operations

Users may search accessible tasks by title or description.

Search shall be case-insensitive.

Supported filters include:

- Status.
- Priority.
- Assignee.
- Unassigned tasks.

Supported sorting fields include:

- Creation time.
- Last modification time.
- Due date.
- Priority.

Pagination shall use a default page size of 20 records and
a maximum page size of 100 records.

Sorting shall be deterministic to provide consistent
pagination results.

## 9. Kanban Board Rules

| ID        | Business Rule                                                                                | Related Requirements  |
| --------- | -------------------------------------------------------------------------------------------- | --------------------- |
| BR-KAN-01 | Each project board uses the five predefined task statuses.                                   | FR-KAN-01             |
| BR-KAN-02 | Each non-deleted task appears in exactly one status column.                                  | FR-KAN-01             |
| BR-KAN-03 | A task may be moved only by a user authorized to update that task.                           | FR-KAN-02             |
| BR-KAN-04 | Tasks may be reordered within the same status column by authorized users.                    | FR-KAN-03             |
| BR-KAN-05 | Task status and position changes must be persisted.                                          | FR-KAN-04             |
| BR-KAN-06 | Moving a task between columns shall update its status and ordering atomically.               | FR-KAN-04, NFR-REL-02 |
| BR-KAN-07 | Board data displayed after refresh must reflect the committed database state.                | FR-KAN-05             |
| BR-KAN-08 | Failed board updates shall restore the previous valid frontend state or reload server state. | FR-KAN-04             |
| BR-KAN-09 | Archived project boards and boards within archived workspaces shall be read-only.            | FR-KAN-02             |
| BR-KAN-10 | Concurrent board changes shall preserve valid task ordering and detect conflicting updates.  | NFR-REL-04            |
| BR-KAN-11 | Users shall be able to change task status without using drag-and-drop.                       | FR-KAN-07             |

### 9.1. Task Ordering

Each task has an ordering position within its project
and status column.

The system shall maintain deterministic task ordering.

New tasks shall be appended to the end of their target
status column unless a valid insertion position is supplied
by an authorized operation.

Moving a task may require updating the ordering positions
of affected tasks.

Ordering updates shall be treated as a single transaction
when multiple records must be changed.

The physical ordering strategy shall be selected during
database and backend design.

## 10. Collaboration Rules

| ID        | Business Rule                                                                                         | Related Requirements |
| --------- | ----------------------------------------------------------------------------------------------------- | -------------------- |
| BR-COL-01 | Each comment must belong to exactly one task.                                                         | FR-COL-01            |
| BR-COL-02 | Each comment must identify its author.                                                                | FR-COL-01            |
| BR-COL-03 | Only users authorized to access the parent task may view its comments.                                | FR-COL-02            |
| BR-COL-04 | Authorized project participants, owners, and administrators may add comments to accessible tasks.     | FR-COL-01            |
| BR-COL-05 | Only the comment author may edit their own comment.                                                   | FR-COL-03            |
| BR-COL-06 | Comment authors and workspace owners or administrators may delete permitted comments.                 | FR-COL-04            |
| BR-COL-07 | Comment content must not be empty or contain only whitespace.                                         | FR-COL-01            |
| BR-COL-08 | Comment author identity and creation time remain immutable.                                           | FR-COL-05            |
| BR-COL-09 | Comment modifications are prohibited in archived projects or workspaces.                              | FR-COL-03            |
| BR-COL-10 | Removing a workspace or project member shall not delete their previous comments.                      | FR-MEM-06, FR-PRJ-06 |
| BR-COL-11 | Comments associated with deleted tasks shall not be accessible through normal application operations. | FR-TASK-04           |

Comment deletion shall remove the comment from normal task
discussion views.

Comment restoration and permanent purge functionality
are outside the initial MVP.

## 11. Data Validation Rules

The following initial validation limits shall be applied
consistently on the frontend and backend.

Backend validation shall remain mandatory.

| Field                 | Proposed Validation Rule                                                      |
| --------------------- | ----------------------------------------------------------------------------- |
| Full Name             | Required, 2-100 characters                                                    |
| Email                 | Required, valid format, maximum 254 characters                                |
| Password              | Required, 12-64 characters, compatible with selected hashing algorithm limits |
| Workspace Name        | Required, 1-100 characters                                                    |
| Workspace Description | Optional, maximum 1,000 characters                                            |
| Project Name          | Required, 1-100 characters                                                    |
| Project Description   | Optional, maximum 2,000 characters                                            |
| Task Title            | Required, 1-200 characters                                                    |
| Task Description      | Optional, maximum 10,000 characters                                           |
| Comment Content       | Required, 1-5,000 characters                                                  |
| Task Status           | Supported predefined value                                                    |
| Task Priority         | Supported predefined value                                                    |
| Task Start Date       | Optional valid date                                                           |
| Task Due Date         | Optional valid date, not before start date                                    |
| Page Number           | Non-negative integer                                                          |
| Page Size             | Integer from 1 to 100                                                         |

Required text fields shall not consist exclusively of whitespace.

Ordinary descriptive fields may be trimmed before validation.

Passwords shall not be silently trimmed, truncated,
or otherwise modified before authentication or storage.

The selected password hashing implementation must safely
support the accepted password input or explicitly reject
inputs exceeding its supported limitations.

## 12. Data Integrity and Transaction Rules

| ID         | Business Rule                                                                             | Related Requirements |
| ---------- | ----------------------------------------------------------------------------------------- | -------------------- |
| BR-DATA-01 | Every persistent entity must have a unique identifier.                                    | NFR-REL-01           |
| BR-DATA-02 | Foreign key relationships must reference valid records.                                   | NFR-REL-01           |
| BR-DATA-03 | User-provided identifiers must be validated within their authorized resource scope.       | FR-AUTH-07           |
| BR-DATA-04 | Multi-record business operations must execute atomically.                                 | NFR-REL-02           |
| BR-DATA-05 | Failed transactions must not leave partially updated business data.                       | NFR-REL-03           |
| BR-DATA-06 | Creation and modification timestamps should be generated by the server.                   | NFR-REL-01           |
| BR-DATA-07 | Persistent timestamps shall use a consistent time representation, preferably UTC.         | NFR-REL-01           |
| BR-DATA-08 | Sensitive values shall not be included in application logs or normal API responses.       | NFR-SEC-08           |
| BR-DATA-09 | Database constraints shall enforce applicable uniqueness and referential integrity rules. | NFR-REL-01           |
| BR-DATA-10 | Concurrent operations shall preserve business invariants.                                 | NFR-REL-04           |

### 12.1. Critical Transaction Scenarios

| Operation               | Required Atomic Changes                                                |
| ----------------------- | ---------------------------------------------------------------------- |
| Create Workspace        | Create workspace and owner membership                                  |
| Transfer Ownership      | Promote new owner and demote previous owner                            |
| Accept Invitation       | Create membership and update invitation state                          |
| Archive Workspace       | Update workspace state and cancel pending invitations                  |
| Remove Workspace Member | Remove membership, dependent project memberships, and task assignments |
| Remove Project Member   | Remove project membership and clear related task assignments           |
| Move Kanban Task        | Update task status and affected ordering positions                     |

## 13. Business Rule Enforcement

Business rules shall be enforced using appropriate mechanisms.

| Enforcement Layer | Responsibility                                                    |
| ----------------- | ----------------------------------------------------------------- |
| Frontend          | Input feedback and user interaction constraints                   |
| Backend           | Authorization, validation, workflows, and business decisions      |
| Database          | Uniqueness, referential integrity, and supported data constraints |
| Automated Tests   | Verification of business rules and failure scenarios              |

Frontend validation alone is insufficient to enforce
business rules or protect application resources.

## 14. Business Rule Change Management

Any modification to a business rule shall be documented
through GitHub Issues and Pull Requests.

The impact on requirements, permissions, database structures,
API behavior, and automated tests shall be evaluated.

---

**Author:** Nguyen The Tu

**Project:** TaskFlow
