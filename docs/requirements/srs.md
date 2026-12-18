# TaskFlow - Software Requirements Specification

| Document Information | Details                             |
| -------------------- | ----------------------------------- |
| Project Name         | TaskFlow                            |
| Document             | Software Requirements Specification |
| Author               | Nguyen The Tu                       |
| Version              | 1.0                                 |
| Status               | Initial Baseline                    |
| Target Release       | MVP v0.1.0                          |

## 1. Introduction

### 1.1. Purpose

This document defines the functional and non-functional requirements
of TaskFlow, a full-stack project management and team collaboration
platform.

The specification establishes the expected behavior, system scope,
user interactions, security requirements, and quality objectives.

It serves as the foundation for system architecture, database design,
API development, frontend implementation, and software testing.

### 1.2. Scope

TaskFlow enables users to organize collaborative work through
workspaces, projects, tasks, Kanban boards, and task discussions.

The initial release focuses on providing a complete and reliable
project management workflow for students and small teams.

Advanced functionality will be introduced in subsequent releases
according to the project roadmap.

### 1.3. References

- [TaskFlow Project Overview](./project-overview.md)

### 1.4. Definitions and Abbreviations

| Term      | Definition                                                        |
| --------- | ----------------------------------------------------------------- |
| SRS       | Software Requirements Specification                               |
| FR        | Functional Requirement                                            |
| NFR       | Non-functional Requirement                                        |
| MVP       | Minimum Viable Product                                            |
| RBAC      | Role-Based Access Control                                         |
| JWT       | JSON Web Token                                                    |
| REST API  | Representational State Transfer Application Programming Interface |
| Workspace | A shared environment containing members and projects              |
| Project   | An organized collection of related tasks                          |
| Task      | An individual unit of work                                        |
| Kanban    | Visual task management based on workflow statuses                 |
| Owner     | The primary owner of a workspace                                  |
| Admin     | An authorized workspace administrator                             |
| Member    | A regular workspace participant                                   |

## 2. Overall Description

### 2.1. Product Perspective

TaskFlow is a browser-based application consisting of a React
frontend, a Spring Boot backend, and a PostgreSQL relational
database.

The backend will follow a modular monolithic architecture,
with business modules organized according to their responsibilities.

The frontend communicates with the backend through RESTful APIs.

### 2.2. Operating Environment

| Component      | Environment                              |
| -------------- | ---------------------------------------- |
| Client         | Modern desktop and mobile web browsers   |
| Frontend       | React and TypeScript                     |
| Backend        | Java 21 and Spring Boot                  |
| Database       | PostgreSQL                               |
| Communication  | HTTP/HTTPS and JSON                      |
| Development OS | Windows 11                               |
| Deployment     | Container-compatible hosting environment |

### 2.3. User Classes

| Actor            | Description                                        |
| ---------------- | -------------------------------------------------- |
| Guest            | An unauthenticated system visitor                  |
| Registered User  | An authenticated user                              |
| Workspace Owner  | The primary owner of a workspace                   |
| Workspace Admin  | A member with administrative workspace permissions |
| Workspace Member | A regular workspace participant                    |

A registered user may participate in multiple workspaces and
hold a different role in each workspace.

### 2.4. Assumptions and Constraints

- Users must register before accessing protected resources.
- Workspace roles are scoped to individual workspaces.
- Each workspace must have exactly one owner.
- Each project belongs to exactly one workspace.
- Each task belongs to exactly one project.
- Each task has at most one primary assignee in the MVP.
- The MVP uses five predefined Kanban statuses.
- The application uses PostgreSQL as its primary database.
- Email delivery, WebSocket, Redis, and AI integrations are
  optional future enhancements.

## 3. Functional Requirements

### 3.1. Authentication and Authorization

| ID         | Requirement             | Description                                                                                 |
| ---------- | ----------------------- | ------------------------------------------------------------------------------------------- |
| FR-AUTH-01 | User Registration       | Guests shall register using a full name, email address, and password.                       |
| FR-AUTH-02 | User Login              | Registered users shall authenticate using their email and password.                         |
| FR-AUTH-03 | Access Token            | The system shall issue a signed access token after successful authentication.               |
| FR-AUTH-04 | Token Refresh           | Users with a valid refresh session shall obtain a new access token.                         |
| FR-AUTH-05 | User Logout             | Users shall terminate their current session.                                                |
| FR-AUTH-06 | Protected Resources     | The system shall reject unauthorized requests to protected resources.                       |
| FR-AUTH-07 | Workspace Authorization | Resource access shall be evaluated against the user's workspace membership and permissions. |

### 3.2. User Management

| ID         | Requirement     | Description                                                               |
| ---------- | --------------- | ------------------------------------------------------------------------- |
| FR-USER-01 | View Profile    | Authenticated users shall view their own profile.                         |
| FR-USER-02 | Update Profile  | Users shall update permitted personal information.                        |
| FR-USER-03 | Change Password | Users shall change their password after verifying their current password. |

The email address is the primary account identifier.
Email modification and password recovery are outside the initial MVP.

### 3.3. Workspace Management

| ID       | Requirement        | Description                                                           |
| -------- | ------------------ | --------------------------------------------------------------------- |
| FR-WS-01 | Create Workspace   | Authenticated users shall create a workspace.                         |
| FR-WS-02 | List Workspaces    | Users shall view workspaces in which they have membership.            |
| FR-WS-03 | View Workspace     | Authorized members shall view workspace information.                  |
| FR-WS-04 | Update Workspace   | Owners and authorized admins shall update workspace information.      |
| FR-WS-05 | Archive Workspace  | Workspace owners shall archive their workspaces.                      |
| FR-WS-06 | Restore Workspace  | Workspace owners shall restore archived workspaces.                   |
| FR-WS-07 | Transfer Ownership | An owner shall transfer ownership to another active workspace member. |

The workspace creator shall automatically become its owner.

Archived workspaces shall remain available for authorized
read-only access until restored. The owner may restore an
archived workspace.

### 3.4. Member Management

| ID        | Requirement        | Description                                                                                                               |
| --------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| FR-MEM-01 | Invite Member      | Owners and authorized admins shall invite an existing registered account to join a workspace.                             |
| FR-MEM-02 | Accept Invitation  | The invited account shall accept a valid pending invitation.                                                              |
| FR-MEM-03 | Decline Invitation | The invited account shall decline a pending invitation.                                                                   |
| FR-MEM-04 | View Members       | Authorized workspace members shall view the workspace member list.                                                        |
| FR-MEM-05 | Update Member Role | Authorized users shall update workspace roles according to permission rules.                                              |
| FR-MEM-06 | Remove Member      | Authorized users shall remove eligible workspace members.                                                                 |
| FR-MEM-07 | Leave Workspace    | Members shall leave a workspace according to ownership rules.                                                             |
| FR-MEM-08 | Cancel Invitation  | Authorized administrators shall cancel pending invitations.                                                               |
| FR-MEM-09 | View Invitations   | Invited users shall view their pending invitations, and administrators shall view invitations issued for their workspace. |

Invitations shall be associated with a specific registered
account and delivered through the application.

External email delivery is not required for the MVP.

Pending invitations shall expire after seven days.

The system shall prevent duplicate workspace memberships and
duplicate pending invitations for the same account and workspace.

Removing a workspace member shall revoke their access to projects
within that workspace and clear their active task assignments
without deleting historical contributions.

### 3.5. Project Management

| ID        | Requirement           | Description                                                                         |
| --------- | --------------------- | ----------------------------------------------------------------------------------- |
| FR-PRJ-01 | Create Project        | Authorized workspace owners and admins shall create projects.                       |
| FR-PRJ-02 | List Projects         | Users shall view projects accessible to them.                                       |
| FR-PRJ-03 | View Project          | Authorized users shall view project details.                                        |
| FR-PRJ-04 | Update Project        | Owners and authorized admins shall update project information.                      |
| FR-PRJ-05 | Add Project Member    | Authorized administrators shall add eligible workspace members to projects.         |
| FR-PRJ-06 | Remove Project Member | Authorized administrators shall remove eligible project members.                    |
| FR-PRJ-07 | Archive Project       | Authorized administrators shall archive projects.                                   |
| FR-PRJ-08 | Restore Project       | Authorized administrators shall restore archived projects within active workspaces. |
| FR-PRJ-09 | View Project Progress | Authorized users shall view task completion statistics.                             |

Workspace owners and admins may access all projects in their
workspace for administrative purposes.

Regular workspace members may access only projects in which
they have active project membership.

A task assignee must be an active member of the corresponding project.

### 3.6. Task Management

| ID         | Requirement    | Description                                                               |
| ---------- | -------------- | ------------------------------------------------------------------------- |
| FR-TASK-01 | Create Task    | Authorized users shall create tasks within accessible active projects.    |
| FR-TASK-02 | View Task      | Authorized users shall view task details.                                 |
| FR-TASK-03 | Update Task    | Authorized users shall update permitted task information.                 |
| FR-TASK-04 | Delete Task    | Workspace owners and authorized admins shall delete tasks.                |
| FR-TASK-05 | Assign Task    | Authorized administrators shall assign tasks to eligible project members. |
| FR-TASK-06 | Unassign Task  | Authorized administrators shall remove the current task assignment.       |
| FR-TASK-07 | Set Priority   | Authorized users shall set a task priority.                               |
| FR-TASK-08 | Set Schedule   | Authorized users shall define task start and due dates.                   |
| FR-TASK-09 | Change Status  | Authorized users shall update task workflow status.                       |
| FR-TASK-10 | Search Tasks   | Users shall search accessible tasks by title or description.              |
| FR-TASK-11 | Filter Tasks   | Users shall filter accessible tasks by status, priority, and assignee.    |
| FR-TASK-12 | Sort Tasks     | Users shall sort task lists by supported fields.                          |
| FR-TASK-13 | Paginate Tasks | The system shall support pagination for task list queries.                |

#### Task Attributes

| Attribute   | Description                         | Required |
| ----------- | ----------------------------------- | -------- |
| Title       | Short task identifier               | Yes      |
| Description | Detailed task information           | No       |
| Project     | Parent project                      | Yes      |
| Creator     | User who created the task           | Yes      |
| Assignee    | Primary responsible member          | No       |
| Status      | Current workflow status             | Yes      |
| Priority    | Task urgency level                  | Yes      |
| Start Date  | Planned starting date               | No       |
| Due Date    | Planned completion deadline         | No       |
| Position    | Task order within its Kanban column | Yes      |
| Created At  | Task creation timestamp             | Yes      |
| Updated At  | Last modification timestamp         | Yes      |

#### Task Statuses

| Status      | Description                          |
| ----------- | ------------------------------------ |
| BACKLOG     | Planned work awaiting prioritization |
| TODO        | Work ready to be started             |
| IN_PROGRESS | Work currently being performed       |
| IN_REVIEW   | Work awaiting review or verification |
| DONE        | Completed work                       |

#### Task Priorities

| Priority | Description                  |
| -------- | ---------------------------- |
| LOW      | Low urgency                  |
| MEDIUM   | Normal urgency               |
| HIGH     | High urgency                 |
| URGENT   | Immediate attention required |

New tasks shall use BACKLOG as their default status and MEDIUM
as their default priority.

The due date shall not precede the start date when both dates
are provided.

Regular project members may create tasks and update tasks assigned
to them or unassigned tasks they created, subject to the permission
rules. Administrators may manage all tasks in their workspace.

### 3.7. Kanban Board

| ID        | Requirement              | Description                                                           |
| --------- | ------------------------ | --------------------------------------------------------------------- |
| FR-KAN-01 | Display Board            | The system shall display tasks grouped by workflow status.            |
| FR-KAN-02 | Move Task                | Authorized users shall move tasks between status columns.             |
| FR-KAN-03 | Reorder Task             | Authorized users shall change task positions within a column.         |
| FR-KAN-04 | Persist Board            | Task status and position changes shall be stored in the database.     |
| FR-KAN-05 | Refresh Board            | The board shall display persisted data after page refresh.            |
| FR-KAN-06 | View Task Details        | Users shall open task details directly from the board.                |
| FR-KAN-07 | Accessible Status Update | Users shall have a non-drag-and-drop method for updating task status. |

Changing a task's status through the Kanban board shall use
the same authorization rules as other task status updates.

If a task movement fails, the frontend shall restore the
previous valid board state or reload the current server state.

### 3.8. Collaboration

| ID        | Requirement                 | Description                                                                   |
| --------- | --------------------------- | ----------------------------------------------------------------------------- |
| FR-COL-01 | Add Comment                 | Authorized project participants shall comment on tasks.                       |
| FR-COL-02 | View Comments               | Authorized users shall view task discussions.                                 |
| FR-COL-03 | Edit Comment                | Comment authors shall edit their own comments.                                |
| FR-COL-04 | Delete Comment              | Comment authors and authorized administrators shall delete eligible comments. |
| FR-COL-05 | Display Comment Information | The system shall display the comment author and creation time.                |

Comments shall belong to exactly one task and retain their
author association.

## 4. Non-functional Requirements

### 4.1. Security

| ID         | Requirement          | Target                                                                                                               |
| ---------- | -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| NFR-SEC-01 | Password Protection  | Passwords shall be stored using an adaptive one-way password hashing algorithm such as BCrypt.                       |
| NFR-SEC-02 | Token Validation     | Protected requests shall require valid authentication.                                                               |
| NFR-SEC-03 | Resource Isolation   | Users shall not access workspace resources outside their authorized scope.                                           |
| NFR-SEC-04 | Input Validation     | Backend APIs shall validate incoming data before processing.                                                         |
| NFR-SEC-05 | Secure Communication | Public deployments shall use HTTPS.                                                                                  |
| NFR-SEC-06 | Secret Management    | Database passwords, signing keys, and credentials shall be excluded from version control.                            |
| NFR-SEC-07 | Session Revocation   | Revoked or expired refresh sessions shall not issue new access tokens.                                               |
| NFR-SEC-08 | Error Disclosure     | API responses shall not expose sensitive information or internal stack traces.                                       |
| NFR-SEC-09 | Abuse Protection     | Authentication endpoints shall implement request throttling or equivalent abuse protection before public deployment. |

Access tokens shall have a limited lifetime.

Logout shall revoke the corresponding refresh session.
The handling of already-issued access tokens shall be defined
and verified during authentication implementation.

Token storage and refresh mechanisms shall be designed with
appropriate protection against XSS and CSRF risks.

### 4.2. Performance

| ID          | Requirement       | Proposed Target                                                                                                            |
| ----------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| NFR-PERF-01 | API Response Time | The 95th percentile response time for common read APIs should be below 500 milliseconds in the reference test environment. |
| NFR-PERF-02 | Concurrent Usage  | The MVP should support at least 20 concurrent simulated users during a controlled load test.                               |
| NFR-PERF-03 | Pagination        | Task list endpoints shall use bounded result sizes.                                                                        |
| NFR-PERF-04 | Query Efficiency  | Frequently used filtering and relationship queries shall use suitable database indexes.                                    |

The initial performance test dataset should contain approximately:

- 1,000 users.
- 100 workspaces.
- 500 projects.
- 10,000 tasks.
- 20,000 comments.

The hardware configuration, workload, test duration, and actual
measurements shall be documented during performance testing.

These targets are proposed acceptance goals and do not represent
measured performance results.

### 4.3. Reliability and Data Integrity

| ID         | Requirement            | Description                                                                                      |
| ---------- | ---------------------- | ------------------------------------------------------------------------------------------------ |
| NFR-REL-01 | Referential Integrity  | Database relationships shall enforce valid references.                                           |
| NFR-REL-02 | Transaction Management | Multi-step operations affecting related records shall be atomic.                                 |
| NFR-REL-03 | Consistent Data        | Failed operations shall not leave partially updated business records.                            |
| NFR-REL-04 | Concurrent Updates     | Concurrent modifications shall be handled without silently overwriting conflicting task updates. |
| NFR-REL-05 | Error Handling         | The system shall return consistent and meaningful error responses.                               |

### 4.4. Usability and Accessibility

| ID         | Requirement       | Description                                                                                    |
| ---------- | ----------------- | ---------------------------------------------------------------------------------------------- |
| NFR-USA-01 | Responsive Design | Core workflows shall support desktop and mobile screen sizes.                                  |
| NFR-USA-02 | Consistency       | Common interface components shall follow consistent visual and interaction patterns.           |
| NFR-USA-03 | User Feedback     | The application shall provide loading, success, empty, and error states.                       |
| NFR-USA-04 | Accessibility     | Interactive elements shall provide accessible names and keyboard interaction where applicable. |
| NFR-USA-05 | Error Messages    | Validation errors shall clearly indicate the relevant input problem.                           |

### 4.5. Maintainability and Testability

| ID          | Requirement            | Description                                                                            |
| ----------- | ---------------------- | -------------------------------------------------------------------------------------- |
| NFR-MAIN-01 | Modular Architecture   | Backend functionality shall be organized into business modules.                        |
| NFR-MAIN-02 | Separation of Concerns | API handling, business logic, and data persistence shall have clear responsibilities.  |
| NFR-MAIN-03 | API Documentation      | REST APIs shall be documented using OpenAPI.                                           |
| NFR-MAIN-04 | Automated Testing      | Critical authentication, authorization, and task workflows shall have automated tests. |
| NFR-MAIN-05 | Schema Management      | Database schema changes shall be managed using versioned migration scripts.            |
| NFR-MAIN-06 | Configuration          | Environment-dependent configuration shall be separated from application source code.   |

### 4.6. Portability and Deployment

| ID         | Requirement            | Description                                                                                                               |
| ---------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| NFR-DEP-01 | Reproducible Build     | Frontend and backend dependencies shall be managed using project configuration files and supported lock or wrapper files. |
| NFR-DEP-02 | Local Environment      | Developers shall be able to run the application using documented setup instructions.                                      |
| NFR-DEP-03 | Containerization       | The portfolio release shall support Docker-based deployment.                                                              |
| NFR-DEP-04 | Continuous Integration | Automated build and test workflows shall be configured before the portfolio release.                                      |

## 5. External Interface Requirements

### 5.1. User Interface

The application shall provide the following primary screens:

- Login and registration.
- Personal profile.
- Workspace list.
- Workspace overview and settings.
- Workspace member management.
- Invitation management.
- Project list.
- Project details.
- Kanban board.
- Task list.
- Task details and discussion.
- Basic project progress view.

### 5.2. Software Interfaces

| Interface  | Purpose                                    |
| ---------- | ------------------------------------------ |
| REST API   | Communication between frontend and backend |
| PostgreSQL | Persistent relational data storage         |
| OpenAPI    | API specification and documentation        |

### 5.3. Communication Interfaces

- HTTP shall be supported for local development.
- HTTPS shall be used for public deployment.
- REST API request and response bodies shall use JSON where applicable.
- Standard HTTP methods and status codes shall be used consistently.

## 6. Business Constraints

The following constraints establish the initial business boundaries.

1. A user may participate in multiple workspaces.
2. Workspace membership shall be unique for each user and workspace.
3. Every workspace shall have exactly one owner.
4. An owner must transfer ownership before leaving a workspace.
5. A project must belong to an existing workspace.
6. A project member must be an active member of its parent workspace.
7. A task must belong to an existing project.
8. A task assignee must be an active member of its project.
9. A comment must belong to an existing task.
10. Archived projects and workspaces shall restrict write operations.
11. Workspace access shall be checked on every protected resource operation.
12. Task priorities and statuses shall use supported predefined values.

Detailed business rules and the authorization matrix will be
documented separately in the next requirements analysis task.

## 7. Acceptance Scenarios

### AC-01. Successful Registration

Related requirement: FR-AUTH-01

- Given a guest provides valid registration information.
- When the guest submits the registration form.
- Then the system creates an account with a securely hashed password.

### AC-02. Duplicate Registration

Related requirement: FR-AUTH-01

- Given an account already exists with the supplied email address.
- When a guest attempts to register using the same normalized email.
- Then the system rejects the duplicate account creation.

### AC-03. Successful Login

Related requirement: FR-AUTH-02

- Given a registered user provides valid credentials.
- When the user submits the login request.
- Then the system authenticates the user and creates a valid session.

### AC-04. Invalid Login

Related requirement: FR-AUTH-02

- Given a user provides invalid credentials.
- When the login request is submitted.
- Then the system rejects authentication without exposing account details.

### AC-05. Workspace Creation

Related requirement: FR-WS-01

- Given an authenticated user provides valid workspace information.
- When the workspace is created.
- Then the user becomes its owner through an associated membership record.

### AC-06. Unauthorized Workspace Access

Related requirement: FR-AUTH-07

- Given a user is not a member of the requested workspace.
- When the user attempts to access its protected resources.
- Then the server rejects the request without exposing protected data.

### AC-07. Accept Workspace Invitation

Related requirement: FR-MEM-02

- Given a registered account receives a valid pending invitation.
- When that account accepts the invitation.
- Then one workspace membership is created and the invitation is marked accepted.

### AC-08. Invalid Invitation

Related requirement: FR-MEM-02

- Given an invitation is expired, canceled, or belongs to another account.
- When a user attempts to accept it.
- Then the system rejects the operation without creating membership.

### AC-09. Task Assignment

Related requirement: FR-TASK-05

- Given an authorized administrator and an eligible project member.
- When the administrator assigns a task.
- Then the selected member becomes the primary assignee.

### AC-10. Invalid Task Assignment

Related requirement: FR-TASK-05

- Given the selected user is not an active member of the task's project.
- When assignment is attempted.
- Then the system rejects the operation.

### AC-11. Invalid Task Schedule

Related requirement: FR-TASK-08

- Given a supplied due date precedes the start date.
- When a task is created or updated.
- Then the system rejects the invalid schedule.

### AC-12. Kanban Status Update

Related requirements: FR-KAN-02, FR-KAN-04

- Given an authorized user views a task on an active project board.
- When the task is moved to another status column.
- Then its new status and position are persisted.

### AC-13. Board Refresh

Related requirement: FR-KAN-05

- Given task status and position changes have been saved.
- When the page is refreshed.
- Then the board displays the persisted state.

### AC-14. Archived Project Restriction

Related requirement: FR-PRJ-07

- Given a project has been archived.
- When a user attempts to create or modify its tasks.
- Then the system rejects the write operation.

### AC-15. Task Collaboration

Related requirement: FR-COL-01

- Given an authorized project participant.
- When the participant submits a valid comment.
- Then the comment is associated with the correct task and author.

### AC-16. Concurrent Task Modification

Related requirement: NFR-REL-04

- Given two users have loaded the same task version.
- When one user saves a modification before the other.
- Then a conflicting stale update shall be rejected or resolved
  through an explicit conflict-handling mechanism.

## 8. Requirements Traceability

| Project Objective             | Related Requirements                        |
| ----------------------------- | ------------------------------------------- |
| OBJ-01 Centralized Management | FR-WS, FR-PRJ, FR-TASK                      |
| OBJ-02 Team Collaboration     | FR-MEM, FR-COL                              |
| OBJ-03 Task Management        | FR-TASK                                     |
| OBJ-04 Progress Visualization | FR-KAN, FR-PRJ-09                           |
| OBJ-05 Access Control         | FR-AUTH, NFR-SEC                            |
| OBJ-06 Project Analytics      | FR-PRJ-09 and future analytics requirements |
| OBJ-07 Maintainability        | NFR-MAIN, NFR-REL                           |
| OBJ-08 Deployment             | NFR-DEP                                     |

## 9. Release Scope

### 9.1. MVP Release

- Authentication and authorization.
- User profile management.
- Workspace management.
- Membership and role management.
- Project management.
- Task management.
- Kanban board.
- Task comments.
- Basic project progress.

### 9.2. Portfolio Release

- Notifications.
- File attachments.
- Checklists and subtasks.
- Analytics dashboard.
- Activity history.
- Docker-based deployment.
- CI/CD workflows.
- Public demonstration environment.

### 9.3. Advanced Release

- OAuth 2.0 login.
- WebSocket-based collaboration.
- Calendar and Gantt views.
- Recurring tasks.
- Time tracking.
- GitHub integration.
- AI-assisted planning.

Detailed requirements for future releases shall be introduced
when their implementation is scheduled.

## 10. Requirements Change Management

Requirement changes shall be documented through GitHub Issues
and Pull Requests.

Significant changes shall be evaluated for their impact on:

- Project scope.
- Business rules.
- Database schema.
- API contracts.
- User interfaces.
- Testing and deployment.

The requirements documentation shall be updated together with
the corresponding implementation changes.

---

**Author:** Nguyen The Tu

**Project:** TaskFlow
