# TaskFlow - System Architecture

| Document Information | Details                           |
| -------------------- | --------------------------------- |
| Project Name         | TaskFlow                          |
| Document             | System Architecture Specification |
| Author               | Nguyen The Tu                     |
| Version              | 1.0                               |
| Target Release       | MVP v0.1.0                        |
| Architecture Style   | Modular Monolith                  |

## 1. Introduction

### 1.1. Purpose

This document defines the proposed software architecture
of TaskFlow.

It describes the system components, architectural layers,
module boundaries, communication mechanisms, security model,
transaction management, deployment strategy, and source
code organization.

The architecture establishes a technical foundation for
implementing the functional and non-functional requirements.

### 1.2. References

- [Project Overview](../requirements/project-overview.md)
- [Software Requirements Specification](../requirements/srs.md)
- [Business Rules](../requirements/business-rules.md)
- [User Stories](../requirements/user-stories.md)
- [Permission Matrix](../requirements/permission-matrix.md)

## 2. Architectural Goals

| ID      | Goal            | Description                                                                          |
| ------- | --------------- | ------------------------------------------------------------------------------------ |
| ARCH-01 | Modularity      | Organize business functionality into clearly defined modules.                        |
| ARCH-02 | Maintainability | Maintain clear responsibilities and manageable dependencies.                         |
| ARCH-03 | Security        | Protect user sessions and enforce workspace-scoped resource authorization.           |
| ARCH-04 | Data Integrity  | Preserve business invariants through database constraints and transactions.          |
| ARCH-05 | Testability     | Support isolated testing and integration testing of critical workflows.              |
| ARCH-06 | Scalability     | Support future growth without introducing unnecessary distributed system complexity. |
| ARCH-07 | Deployability   | Provide reproducible application builds and deployment configurations.               |
| ARCH-08 | Extensibility   | Enable future features without requiring substantial changes to core modules.        |

## 3. Architectural Style

### 3.1. Modular Monolith

TaskFlow shall use a modular monolithic backend architecture.

All backend business modules shall operate within a single
Spring Boot application.

The modules shall maintain clear internal responsibilities
and controlled dependency relationships.

The frontend shall be developed as a separate React application
that communicates with the backend through RESTful APIs.

PostgreSQL shall provide persistent relational storage.

### 3.2. Architecture Rationale

The selected architecture provides:

- Structured business module organization.
- Simplified local development and deployment.
- Transactional consistency across related operations.
- Reduced operational complexity for a personal project.
- An application structure that supports future enhancements.
- Clear boundaries for business logic and data persistence.

Distributed microservices are outside the initial project scope.

### 3.3. System Context

```mermaid
flowchart TD
    U["User"] --> FE["React Web Application"]
    FE -->|"HTTPS / JSON"| BE["Spring Boot API"]
    BE -->|"Database access"| DB[("PostgreSQL")]
```

The frontend shall access persistent business data through
authorized backend operations.

The database shall not be directly accessible from the browser.

## 4. High-Level System Architecture

```mermaid
flowchart TD
    B["Web Browser"] --> F["React and TypeScript"]

    subgraph Backend["Spring Boot Modular Monolith"]
        S["Spring Security"]
        C["REST Controllers"]
        SV["Business Services"]
        R["Repositories"]
        S --> C
        C --> SV
        SV --> R
    end

    F -->|"REST API"| S
    R --> P["JPA / Hibernate / JDBC"]
    P --> DB[("PostgreSQL")]
```

### 4.1. Component Responsibilities

| Component         | Responsibility                                          |
| ----------------- | ------------------------------------------------------- |
| React Frontend    | User interface, navigation, forms, and API interactions |
| API Client        | HTTP communication and response handling                |
| Spring Security   | Authentication and request-level security               |
| REST Controllers  | HTTP request and response handling                      |
| Business Services | Authorization, validation, and business workflows       |
| Workflow Services | Cross-module transactional operations                   |
| Repositories      | Persistent data retrieval and storage                   |
| JPA / Hibernate   | Object-relational persistence                           |
| PostgreSQL        | Data storage and relational integrity                   |
| Flyway            | Version-controlled database schema migrations           |

## 5. Backend Architecture

### 5.1. Layered Architecture

Each business module shall use appropriate architectural
layers according to its responsibilities.

```mermaid
flowchart TD
    A["REST Controller"] --> B["Application Service"]
    B --> C["Business Rules and Policies"]
    B --> D["Repository"]
    D --> E["JPA / Hibernate"]
    E --> F[("PostgreSQL")]
```

### 5.2. Controller Layer

Controllers shall:

- Expose RESTful HTTP endpoints.
- Receive and validate request DTOs.
- Obtain the authenticated user context.
- Delegate business operations to application services.
- Return appropriate response DTOs and HTTP status codes.

Controllers shall avoid direct database operations and
complex business logic.

### 5.3. Service Layer

Services shall:

- Execute business use cases.
- Enforce business rules.
- Validate resource-level authorization.
- Coordinate persistence operations.
- Establish transaction boundaries where required.
- Return application results.

Business workflows affecting multiple modules shall be
coordinated through dedicated workflow services.

### 5.4. Repository Layer

Repositories shall:

- Retrieve persistent entities.
- Persist entity changes.
- Execute scoped queries.
- Support filtering and pagination.
- Provide data access abstractions.

Repository queries shall respect the resource boundaries
established by the corresponding authorized operation.

### 5.5. Entity and DTO Model

| Component    | Purpose                                             |
| ------------ | --------------------------------------------------- |
| Entity       | Persistent domain representation                    |
| Request DTO  | API input contract                                  |
| Response DTO | API output contract                                 |
| Mapper       | Conversion between application data representations |
| Enum         | Supported domain states and values                  |
| Exception    | Application failure representation                  |

Entities shall not be exposed directly as public
API response contracts.

Sensitive authentication fields shall be excluded from
normal response DTOs.

### 5.6. Dependency Injection

Spring shall manage application components and dependencies.

Constructor injection shall be preferred for required
service dependencies.

Business services shall depend on explicitly defined
collaborators to support maintainability and testing.

### 5.7. Backend Package Organization

```text
backend/
├── src/
│   ├── main/
│   │   ├── java/com/taskflow/
│   │   │   ├── TaskFlowApplication.java
│   │   │   ├── auth/
│   │   │   ├── user/
│   │   │   ├── workspace/
│   │   │   │   ├── membership/
│   │   │   │   └── invitation/
│   │   │   ├── project/
│   │   │   ├── task/
│   │   │   │   └── kanban/
│   │   │   ├── collaboration/
│   │   │   ├── workflow/
│   │   │   ├── common/
│   │   │   └── config/
│   │   └── resources/
│   │       ├── application.yml
│   │       └── db/migration/
│   └── test/
├── .mvn/
├── mvnw
├── mvnw.cmd
├── pom.xml
└── Dockerfile
```

The package structure represents the planned application
organization and may be refined during implementation.

## 6. Business Module Architecture

### 6.1. Module Responsibilities

| Module        | Responsibilities                                                                |
| ------------- | ------------------------------------------------------------------------------- |
| auth          | Registration, login, token management, session management, password changes     |
| user          | User profile and account information                                            |
| workspace     | Workspace lifecycle, ownership, membership roles, and invitations               |
| project       | Project lifecycle, project membership, and basic progress calculations          |
| task          | Task management, assignment, validation, search, filtering, and Kanban ordering |
| collaboration | Task comments and discussion management                                         |
| workflow      | Coordination of operations spanning multiple business modules                   |
| common        | Shared technical utilities, error contracts, and general abstractions           |
| config        | Spring application configuration and infrastructure integration                 |

### 6.2. Requirements-to-Module Mapping

| Requirements              | Responsible Module                |
| ------------------------- | --------------------------------- |
| FR-AUTH                   | auth                              |
| FR-USER-01 and FR-USER-02 | user                              |
| FR-USER-03                | auth with user account operations |
| FR-WS                     | workspace                         |
| FR-MEM                    | workspace and workflow            |
| FR-PRJ                    | project and workflow              |
| FR-TASK                   | task                              |
| FR-KAN                    | task.kanban                       |
| FR-COL                    | collaboration                     |

### 6.3. Module Dependencies

```mermaid
flowchart TD
    A["auth"] --> U["user"]
    W["workspace"] --> U
    P["project"] --> W
    T["task"] --> P
    C["collaboration"] --> T
```

The workflow module may coordinate public operations
provided by the business modules.

Business modules shall not depend on the workflow module.

General technical components in the common package shall
avoid dependencies on business-specific modules.

Cross-module operations shall use defined application
interfaces wherever practical.

Circular dependencies shall be avoided.

### 6.4. Cross-Module Workflows

The following operations require coordinated workflows.

| Workflow                     | Participating Modules             |
| ---------------------------- | --------------------------------- |
| Create workspace             | workspace, membership             |
| Transfer workspace ownership | workspace, membership             |
| Accept invitation            | workspace, invitation, membership |
| Remove workspace member      | workspace, project, task          |
| Remove project member        | project, task                     |
| Change password              | user, auth                        |

Cross-module workflow services shall own the transaction
boundary when an operation requires multiple modules
to modify persistent data.

## 7. Frontend Architecture

### 7.1. Architecture Overview

The frontend shall use React and TypeScript.

The application shall be organized around features,
reusable components, page layouts, and application routes.

```mermaid
flowchart TD
    A["Application Routes"] --> B["Pages and Layouts"]
    B --> C["Feature Components"]
    C --> D["Hooks and Query State"]
    D --> E["API Client"]
    E --> F["Spring Boot REST API"]
```

### 7.2. Frontend Responsibilities

| Component  | Responsibility                             |
| ---------- | ------------------------------------------ |
| Pages      | Screen-level composition                   |
| Layouts    | Shared application structure               |
| Components | Reusable interface elements                |
| Features   | Business-specific frontend functionality   |
| Hooks      | Reusable interaction and data-access logic |
| API Client | HTTP communication                         |
| Schemas    | Client-side input validation               |
| Types      | TypeScript data contracts                  |

### 7.3. State Management

The frontend shall distinguish between:

- Local component state.
- Application-wide UI state.
- Server-managed application data.
- Authentication state.

React component state shall manage local interactions.

TanStack Query shall manage server data retrieval,
caching, synchronization, and invalidation.

Authentication state shall be managed through a dedicated
application authentication mechanism.

Additional global state libraries shall be introduced only
when justified by application requirements.

### 7.4. Frontend Package Organization

```text
frontend/
├── public/
├── src/
│   ├── app/
│   ├── assets/
│   ├── components/
│   │   └── ui/
│   ├── features/
│   │   ├── auth/
│   │   ├── user/
│   │   ├── workspace/
│   │   ├── project/
│   │   ├── task/
│   │   ├── kanban/
│   │   └── collaboration/
│   ├── layouts/
│   ├── lib/
│   ├── pages/
│   ├── hooks/
│   ├── routes/
│   ├── types/
│   └── utils/
├── package.json
├── tsconfig.json
├── vite.config.ts
└── Dockerfile
```

### 7.5. Feature-Based Organization

Each feature may contain:

```text
features/task/
├── api/
├── components/
├── hooks/
├── schemas/
└── types/
```

Shared components shall remain independent of
feature-specific business logic where practical.

### 7.6. Kanban State Management

The Kanban board shall display authoritative server data.

Drag-and-drop operations may use optimistic interface
updates to provide immediate feedback.

If a server-side operation fails or reports a concurrent
conflict, the frontend shall restore the previous valid
state or reload the current server data.

Successful operations shall synchronize affected task
and project progress queries.

## 8. REST API Architecture

### 8.1. API Communication

The frontend and backend shall exchange data using
HTTP and JSON.

The initial API version shall use the following base path:

```text
/api/v1
```

### 8.2. Proposed API Resource Groups

| Resource              | Proposed Base Path                           |
| --------------------- | -------------------------------------------- |
| Authentication        | /api/v1/auth                                 |
| Current User          | /api/v1/users/me                             |
| Workspaces            | /api/v1/workspaces                           |
| Workspace Members     | /api/v1/workspaces/{workspaceId}/members     |
| Workspace Invitations | /api/v1/workspaces/{workspaceId}/invitations |
| User Invitations      | /api/v1/invitations                          |
| Projects              | /api/v1/workspaces/{workspaceId}/projects    |
| Project Members       | /api/v1/projects/{projectId}/members         |
| Tasks                 | /api/v1/projects/{projectId}/tasks           |
| Task Details          | /api/v1/tasks/{taskId}                       |
| Kanban Board          | /api/v1/projects/{projectId}/board           |
| Task Comments         | /api/v1/tasks/{taskId}/comments              |

These paths represent the proposed API organization.

Detailed request schemas, response schemas, endpoint
permissions, and operation-specific status codes shall
be defined during API design and implementation.

### 8.3. HTTP Methods

| Method | Intended Usage                                         |
| ------ | ------------------------------------------------------ |
| GET    | Retrieve resources                                     |
| POST   | Create resources or execute defined commands           |
| PUT    | Replace a supported resource representation            |
| PATCH  | Partially update resources                             |
| DELETE | Delete or remove resources according to business rules |

### 8.4. Response Status Codes

| Status | Meaning                                           |
| ------ | ------------------------------------------------- |
| 200    | Successful retrieval or update                    |
| 201    | Resource created                                  |
| 204    | Successful operation without a response body      |
| 400    | Invalid request data                              |
| 401    | Missing or invalid authentication                 |
| 403    | Insufficient operation permission                 |
| 404    | Resource unavailable or not disclosable           |
| 409    | Business constraint or concurrent update conflict |
| 429    | Request rate limit exceeded                       |
| 500    | Unexpected internal server error                  |

### 8.5. Error Handling

Application errors shall be handled centrally.

Domain and validation errors shall map to appropriate
HTTP status codes and consistent error responses.

Security filter failures shall be handled through
appropriate Spring Security response handlers.

An illustrative error response is shown below.

```json
{
  "status": 409,
  "code": "TASK_VERSION_CONFLICT",
  "message": "The task has been modified by another user.",
  "path": "/api/v1/tasks/101"
}
```

Error responses shall not include passwords, access tokens,
database credentials, internal stack traces, or other
sensitive implementation details.

## 9. Authentication and Authorization Architecture

### 9.1. Authentication Design

TaskFlow shall use signed JWT access tokens and
server-managed refresh sessions.

A session identifier shall associate each access token
with its server-side authentication session.

Access token validation shall verify:

- Token signature.
- Token expiration.
- Expected issuer and audience.
- Associated user identity.
- Active session status.

The server shall reject authenticated requests associated
with expired or revoked sessions.

### 9.2. Token Management

The initial proposed token lifetime settings are:

| Token           | Proposed Validity |
| --------------- | ----------------- |
| Access Token    | 15 minutes        |
| Refresh Session | Maximum 7 days    |

Refresh tokens shall use secure random values.

A protected representation of the refresh token shall
be stored by the backend.

Refresh token rotation shall be considered during
authentication implementation.

The browser shall retain access tokens in application memory.

Refresh tokens shall be protected using HttpOnly cookies
with appropriate Secure and SameSite attributes.

Cookie-based operations shall have suitable CSRF protection.

Public deployment shall use HTTPS.

### 9.3. Authentication Sequence

```mermaid
sequenceDiagram
    participant F as React Client
    participant S as Spring Boot
    participant D as PostgreSQL

    F->>S: Submit login credentials
    S->>D: Retrieve account
    D-->>S: Account information
    S->>S: Verify credentials
    S->>D: Create authentication session
    D-->>S: Session saved
    S-->>F: Access token and protected refresh cookie
    F->>S: Request protected resource
    S->>D: Verify active session
    D-->>S: Session status
    S-->>F: Authorized response
```

### 9.4. Session Revocation

Logout shall revoke the corresponding authentication session.

Changing the account password shall revoke all existing
sessions for that account.

Previously issued access tokens associated with revoked
sessions shall no longer authorize protected requests.

The MVP shall use server-side session validation to
enforce this requirement.

Redis is not required for the initial implementation.

### 9.5. Authorization Model

TaskFlow shall implement workspace-scoped role-based
access control combined with resource-level authorization.

The supported workspace roles are:

- OWNER
- ADMIN
- MEMBER

Workspace roles shall be evaluated from current trusted
server-side membership information.

A role granted in one workspace shall not grant access
to another workspace.

### 9.6. Authorization Decision Flow

```mermaid
flowchart TD
    A["Protected request"] --> B{"Valid session?"}
    B -->|No| C["401 Unauthorized"]
    B -->|Yes| D{"Resource accessible?"}
    D -->|No| E["403 or 404"]
    D -->|Yes| F{"Operation permitted?"}
    F -->|No| G["403 Forbidden"]
    F -->|Yes| H{"Business constraints satisfied?"}
    H -->|No| I["Validation or conflict response"]
    H -->|Yes| J["Execute operation"]
```

Authorization shall evaluate workspace membership,
project access, workspace role, task assignment,
comment authorship, and resource lifecycle state
where applicable.

Account-level operations shall use the corresponding
account authorization rules.

The permission matrix defines the authoritative
business authorization policies.

## 10. Persistence Architecture

### 10.1. Relational Database

PostgreSQL shall serve as the primary persistent
data store for the MVP.

Database entities, relationships, constraints, and indexes
shall be defined in the subsequent database design.

### 10.2. Persistence Technologies

| Technology      | Purpose                                                 |
| --------------- | ------------------------------------------------------- |
| Spring Data JPA | Repository abstraction                                  |
| JPA             | Persistence and object-relational mapping specification |
| Hibernate       | JPA implementation and persistence management           |
| JDBC Driver     | Database communication                                  |
| PostgreSQL      | Relational data storage                                 |
| Flyway          | Versioned schema migrations                             |

### 10.3. Database Schema Management

Database schema changes shall be maintained through
version-controlled Flyway migration scripts.

Example migration organization:

```text
src/main/resources/db/migration/
├── V1__initial_schema.sql
├── V2__authentication_sessions.sql
└── V3__additional_indexes.sql
```

The actual migration files and numbering shall be
determined during database design and implementation.

Hibernate shall validate the managed schema rather than
automatically applying uncontrolled production schema changes.

### 10.4. Data Integrity

The persistence architecture shall support:

- Primary key uniqueness.
- Foreign key integrity.
- Membership uniqueness.
- Valid status and priority values.
- Valid parent-child relationships.
- Logical resource deletion where required.
- Suitable query indexes.

Business rules that require authorization or coordinated
changes shall be enforced by application services and
appropriate transactional database operations.

## 11. Transaction and Concurrency Architecture

### 11.1. Transaction Boundaries

Transactions shall be defined at the application service
or workflow service level.

Multi-record operations shall commit only after all
required business changes succeed.

Exceptions and rollback configuration shall preserve
transactional consistency.

### 11.2. Critical Transaction Operations

| Operation               | Required Atomic Changes                               |
| ----------------------- | ----------------------------------------------------- |
| Create Workspace        | Create workspace and owner membership                 |
| Transfer Ownership      | Promote new owner and demote previous owner           |
| Accept Invitation       | Create or reactivate membership and accept invitation |
| Archive Workspace       | Change workspace state and cancel pending invitations |
| Remove Workspace Member | Invalidate memberships and clear task assignments     |
| Remove Project Member   | Invalidate project membership and clear assignments   |
| Change Password         | Update password hash and revoke existing sessions     |
| Move Kanban Task        | Update status and affected ordering positions         |

### 11.3. Concurrent Task Updates

Task modifications shall support optimistic concurrency
control where appropriate.

An entity version field may be used to detect stale
updates.

The server shall validate the version expected by
the modifying client.

Conflicting stale updates shall result in explicit
conflict handling rather than silent data loss.

### 11.4. Concurrent Multi-Record Operations

Operations affecting workspace ownership, invitation
acceptance, membership removal, or Kanban ordering
shall use appropriate database constraints and
transactional concurrency controls.

Optimistic locking alone may be insufficient for
operations involving multiple related records.

The implementation shall evaluate appropriate
database locking and consistent lock acquisition order.

Detailed concurrency strategies shall be established
during database and backend design.

### 11.5. Membership Removal Workflow

```mermaid
sequenceDiagram
    participant A as Administrator
    participant C as Controller
    participant W as Workflow Service
    participant D as PostgreSQL

    A->>C: Remove workspace member
    C->>W: Execute removal
    W->>D: Validate membership and permission
    W->>D: Deactivate workspace membership
    W->>D: Remove project memberships
    W->>D: Clear task assignments
    alt All operations succeed
        W->>D: Commit transaction
        W-->>C: Success
        C-->>A: Successful response
    else Operation fails
        W->>D: Roll back transaction
        W-->>C: Application error
        C-->>A: Error response
    end
```

## 12. Configuration Architecture

### 12.1. Environment Configuration

The application shall separate environment-dependent
configuration from its source code.

Proposed environments include:

- Local development.
- Automated testing.
- Production deployment.

Spring application profiles and environment variables
shall support environment-specific configuration.

### 12.2. Secret Management

Sensitive configuration shall not be committed to Git.

Examples include:

- Database passwords.
- JWT signing keys.
- Refresh token secrets.
- External service credentials.

Example configuration files may document required
environment variables using placeholder values.

Local environment files shall be excluded from version
control where appropriate.

## 13. Testing Architecture

TaskFlow shall use multiple levels of software testing.

| Test Level                   | Purpose                                             |
| ---------------------------- | --------------------------------------------------- |
| Unit Tests                   | Verify isolated business logic                      |
| Repository Integration Tests | Verify persistence queries and database constraints |
| Service Integration Tests    | Verify transactional workflows                      |
| API Tests                    | Verify request validation and response behavior     |
| Authorization Tests          | Verify resource-level access restrictions           |
| Frontend Tests               | Verify key components and interactions              |
| End-to-End Tests             | Verify complete user workflows                      |

JUnit and Mockito shall support backend testing.

Integration tests should use a PostgreSQL-compatible
test environment to verify database-specific behavior.

Testcontainers may be introduced during implementation.

Critical test scenarios shall reference the SRS,
business rules, user stories, and permission matrix.

## 14. Deployment Architecture

### 14.1. Local Development

The proposed development environment consists of:

| Application              | Address        |
| ------------------------ | -------------- |
| React Development Server | localhost:5173 |
| Spring Boot Backend      | localhost:8080 |
| PostgreSQL               | localhost:5432 |

During development, the frontend may use a Vite proxy
for backend API communication.

The development configuration shall avoid unnecessary
cross-origin access and support secure local authentication
testing.

### 14.2. Production Deployment

```mermaid
flowchart TD
    U["Web Browser"] -->|"HTTPS"| N["Nginx Reverse Proxy"]
    N -->|"Static resources"| F["React Production Build"]
    N -->|"/api/v1"| S["Spring Boot Container"]
    S --> D[("PostgreSQL")]
```

The initial production deployment shall use a modular
monolithic backend with a separately built React frontend.

The frontend and API should be exposed through the same
public origin where practical.

PostgreSQL shall remain accessible only through
appropriate backend and infrastructure access controls.

Docker shall support reproducible application packaging.

Docker Compose may be used for local or single-server
multi-container deployment.

The final hosting provider and infrastructure configuration
shall be selected during the deployment milestone.

### 14.3. CI/CD

The proposed continuous integration workflow shall:

1. Retrieve repository source code.
2. Install required dependencies.
3. Build the frontend.
4. Build the backend.
5. Execute automated tests.
6. Report build and test results.

Successful integration checks shall be established
before the portfolio release.

Deployment automation shall be introduced after the
application has a stable build and a suitable hosting
environment.

## 15. Observability and Error Management

The application should provide sufficient operational
information for troubleshooting.

The backend shall support:

- Structured application logging where practical.
- Consistent error handling.
- Health checks.
- Meaningful development diagnostics.

Sensitive information shall be excluded from logs.

Health checks shall avoid exposing private configuration
or business information to unauthorized clients.

Advanced monitoring and distributed tracing are optional
future enhancements.

## 16. Architecture Traceability

| SRS Requirement    | Architectural Response                                     |
| ------------------ | ---------------------------------------------------------- |
| FR-AUTH            | Authentication module and security filters                 |
| FR-WS and FR-MEM   | Workspace module and transactional workflows               |
| FR-PRJ             | Project module and project membership policies             |
| FR-TASK and FR-KAN | Task module and concurrency-aware operations               |
| FR-COL             | Collaboration module                                       |
| NFR-SEC            | Session validation and resource authorization              |
| NFR-PERF           | Bounded queries, suitable indexes, and performance testing |
| NFR-REL            | Database constraints and transaction management            |
| NFR-USA            | Feature-based responsive frontend                          |
| NFR-MAIN           | Modular structure, testing, and API documentation          |
| NFR-DEP            | Environment configuration and reproducible deployment      |

## 17. Architecture Decisions

| ID      | Decision                               | Rationale                                                          |
| ------- | -------------------------------------- | ------------------------------------------------------------------ |
| ADR-001 | Modular Monolith                       | Maintain modularity while simplifying deployment and transactions. |
| ADR-002 | React and REST API                     | Separate presentation concerns from backend business processing.   |
| ADR-003 | PostgreSQL                             | Provide relational storage and transactional consistency.          |
| ADR-004 | Feature-Based Modules                  | Organize code according to business responsibilities.              |
| ADR-005 | DTO-Based API Contracts                | Control external application data representations.                 |
| ADR-006 | Workspace-Scoped Authorization         | Protect data across independent workspace boundaries.              |
| ADR-007 | Server-Managed Authentication Sessions | Support refresh management and immediate session revocation.       |
| ADR-008 | Transactional Workflow Services        | Preserve consistency across multi-module operations.               |
| ADR-009 | Flyway Migrations                      | Maintain reproducible database schema changes.                     |
| ADR-010 | Explicit Concurrency Control           | Detect conflicting updates and maintain data integrity.            |

These decisions establish the proposed MVP architecture
and shall be reviewed when implementation requirements
introduce new technical constraints.

## 18. Future Architecture Extensions

Potential future architectural enhancements include:

- Redis-based caching.
- WebSocket notifications.
- Object storage for attachments.
- External email integration.
- Background job processing.
- Advanced analytics.
- Horizontal application scaling.
- Additional monitoring and observability.

These features shall be introduced only when justified
by functional requirements and operational needs.

## 19. Technical References

- [Spring Security Architecture](https://docs.spring.io/spring-security/reference/servlet/architecture.html)
- [Spring Data Repository Core Concepts](https://docs.spring.io/spring-data/jpa/reference/repositories/core-concepts.html)
- [Spring Declarative Transaction Management](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html)
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

---

**Author:** Nguyen The Tu

**Project:** TaskFlow
