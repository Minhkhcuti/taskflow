# TaskFlow - Project Overview

| Project Information | Details                                   |
| ------------------- | ----------------------------------------- |
| Project Name        | TaskFlow                                  |
| Project Type        | Full-stack Web Application                |
| Domain              | Project Management and Team Collaboration |
| Architecture        | Modular Monolith                          |
| Author              | Nguyen The Tu                             |
| Document Version    | 1.0                                       |
| Project Status      | Under Development                         |

## 1. Project Introduction

TaskFlow is a full-stack project management and team collaboration
platform designed for students, small teams, and software development
groups.

The platform provides a centralized workspace where users can organize
projects, assign tasks, manage deadlines, exchange information, and track
project progress through interactive Kanban boards.

TaskFlow aims to improve team productivity, accountability, and
communication by providing an integrated environment for managing
the entire project workflow.

The application will be developed using React and TypeScript for
the frontend, Java Spring Boot for the backend, and PostgreSQL
for relational data storage.

## 2. Problem Statement

During collaborative projects, team members frequently use multiple
independent tools to communicate, share documents, assign tasks, and
monitor progress.

This fragmented approach can introduce several challenges:

- Difficulty in tracking individual responsibilities.
- Lack of visibility into overall project progress.
- Missed deadlines and delayed task completion.
- Scattered project information and communication.
- Limited access control within collaborative environments.
- Difficulty in tracking task updates and activity history.
- Inefficient coordination between team members.

TaskFlow addresses these challenges by providing a centralized
platform that integrates project management, task tracking,
team collaboration, and progress visualization.

## 3. Project Objectives

The primary objective of TaskFlow is to provide a practical,
secure, and maintainable project management platform that
supports effective team collaboration.

The specific objectives are:

| ID     | Objective              | Description                                                                         |
| ------ | ---------------------- | ----------------------------------------------------------------------------------- |
| OBJ-01 | Centralized Management | Manage workspaces, projects, and tasks within a unified platform.                   |
| OBJ-02 | Team Collaboration     | Enable team members to communicate and coordinate their work.                       |
| OBJ-03 | Task Management        | Support task creation, assignment, prioritization, and deadline tracking.           |
| OBJ-04 | Progress Visualization | Provide interactive Kanban boards for monitoring task progress.                     |
| OBJ-05 | Access Control         | Protect workspace resources through authentication and role-based authorization.    |
| OBJ-06 | Project Analytics      | Provide meaningful statistics and insights into project progress.                   |
| OBJ-07 | Maintainability        | Establish a modular architecture with clear responsibilities and automated testing. |
| OBJ-08 | Deployment             | Deliver an application that can be deployed and demonstrated online.                |

## 4. Target Users

### 4.1. Target Audience

TaskFlow is primarily designed for:

- University students working on group assignments and projects.
- Small software development teams.
- Freelancers collaborating with other professionals.
- Small organizations requiring lightweight project management tools.

### 4.2. System Actors

| Actor            | Description                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| Guest            | An unauthenticated visitor who can register or log in.                                               |
| Registered User  | An authenticated user who can manage a personal profile, create workspaces, and accept invitations.  |
| Workspace Owner  | The primary owner responsible for managing workspace settings, members, permissions, and ownership.  |
| Workspace Admin  | A member authorized to manage workspace members, projects, and tasks within assigned permissions.    |
| Workspace Member | A member who participates in projects, manages permitted tasks, and collaborates with other members. |

Workspace roles are assigned independently within each workspace.
A user may hold different roles across multiple workspaces.

## 5. Project Scope

### 5.1. Minimum Viable Product (MVP)

The MVP will focus on the essential functionality required to
support a complete project management workflow.

#### M01 - Authentication and Authorization

- User registration and login.
- Secure password hashing.
- Token-based authentication.
- Session management and logout.
- Role-based access control.
- Workspace-level resource authorization.

#### M02 - User Management

- View and update personal profile.
- Change account password.
- Manage basic account information.

#### M03 - Workspace Management

- Create and update workspaces.
- View accessible workspaces.
- Archive workspaces.
- Manage workspace ownership.

#### M04 - Member Management

- Invite users to join a workspace.
- Accept or decline invitations.
- View workspace members.
- Assign and update member roles.
- Remove workspace members.
- Leave a workspace according to ownership rules.

#### M05 - Project Management

- Create and update projects.
- View project details.
- Assign project members.
- Archive projects.
- View basic project progress.

#### M06 - Task Management

- Create, update, and delete permitted tasks.
- Assign tasks to eligible project members.
- Set task descriptions and priorities.
- Define start dates and deadlines.
- Update task status.
- Search, filter, and paginate tasks.

#### M07 - Kanban Board

- Display tasks grouped by status.
- Support drag-and-drop interactions.
- Update task status when moving cards between columns.
- Persist task positions within Kanban columns.

The initial task statuses are:

- Backlog
- Todo
- In Progress
- In Review
- Done

#### M08 - Collaboration

- Add comments to tasks.
- View task discussions.
- Edit or delete comments according to permissions.
- Display task participants and relevant information.

### 5.2. Future Features

#### Version 1.0.0 - Portfolio Release

Following the completion of the MVP, the following features
are planned:

- In-app notifications.
- File attachments.
- Task checklists and subtasks.
- Project analytics and dashboard.
- Activity history and audit logs.
- Automated unit and integration testing.
- Docker-based deployment.
- Continuous integration and deployment.
- Public demonstration environment.

Testing and security validation will also be performed throughout
the MVP development process.

#### Version 2.0.0 - Advanced Features

Potential advanced features include:

- Google OAuth 2.0 authentication.
- Real-time notifications and collaboration using WebSocket.
- Calendar view.
- Gantt chart visualization.
- Recurring tasks.
- Time tracking.
- GitHub repository integration.
- Advanced reporting and data export.
- AI-assisted task planning.

These features will be evaluated after the core application
has been successfully implemented and validated.

### 5.3. Out of Scope

The following functionality is excluded from the initial
development scope:

- Native Android and iOS applications.
- Subscription billing and payment processing.
- Enterprise single sign-on integration.
- Video conferencing and voice communication.
- Real-time collaborative document editing.
- Enterprise-level workflow automation.
- Distributed microservices architecture.
- External marketplace and plugin ecosystem.

These exclusions help maintain a manageable development scope
and ensure that core functionality receives sufficient attention.

## 6. Technology Stack

### 6.1. Frontend

| Technology      | Purpose                                       |
| --------------- | --------------------------------------------- |
| React           | Component-based user interface development    |
| TypeScript      | Static type checking and code maintainability |
| Vite            | Development server and frontend build tool    |
| Tailwind CSS    | Utility-based styling                         |
| shadcn/ui       | Reusable and accessible UI components         |
| React Router    | Client-side application navigation            |
| TanStack Query  | Server state management and API caching       |
| Axios           | HTTP communication with the backend           |
| React Hook Form | Form state management                         |
| Zod             | Client-side schema validation                 |
| dnd-kit         | Drag-and-drop Kanban interactions             |
| Recharts        | Data visualization and dashboard charts       |
| Lucide React    | Application icons                             |

### 6.2. Backend

| Technology        | Purpose                                         |
| ----------------- | ----------------------------------------------- |
| Java 21           | Backend programming language                    |
| Spring Boot       | Backend application framework                   |
| Spring Web        | RESTful API development                         |
| Spring Security   | Authentication and authorization                |
| Spring Data JPA   | Database persistence and repository abstraction |
| Hibernate         | Object-relational mapping                       |
| JWT               | Access token representation                     |
| Maven             | Dependency management and application build     |
| Flyway            | Database schema migration                       |
| MapStruct         | Entity and DTO mapping                          |
| OpenAPI / Swagger | API documentation                               |
| JUnit             | Automated testing                               |
| Mockito           | Dependency mocking for unit testing             |

### 6.3. Database and Storage

| Technology     | Purpose                                     |
| -------------- | ------------------------------------------- |
| PostgreSQL     | Primary relational database                 |
| Redis          | Optional caching and temporary data storage |
| Object Storage | File attachment storage in later releases   |

### 6.4. DevOps and Development Tools

| Technology         | Purpose                                   |
| ------------------ | ----------------------------------------- |
| Git                | Distributed version control               |
| GitHub             | Source code hosting and collaboration     |
| GitHub Projects    | Development planning and issue tracking   |
| GitHub Actions     | Automated build, testing, and deployment  |
| Docker             | Application containerization              |
| Docker Compose     | Multi-container environment management    |
| Nginx              | Reverse proxy and frontend hosting        |
| IntelliJ IDEA      | Backend development                       |
| Visual Studio Code | Frontend and documentation development    |
| DBeaver            | Database management                       |
| Postman            | API testing                               |
| Draw.io            | System and database diagrams              |
| Figma              | User interface and user experience design |

The technology stack represents the planned development direction.
Optional technologies will be introduced when justified by
functional or operational requirements.

## 7. Expected Deliverables

The TaskFlow project is expected to produce the following deliverables.

### 7.1. Requirements and Design Documentation

- Project Overview.
- Software Requirements Specification (SRS).
- Business Rules.
- User Stories.
- Role and Permission Matrix.
- Use Case Diagrams.
- Activity Diagrams.
- Sequence Diagrams.
- Entity Relationship Diagram (ERD).
- Database Data Dictionary.
- System Architecture Documentation.
- UI/UX Wireframes.

### 7.2. Software Deliverables

- React and TypeScript frontend application.
- Java Spring Boot backend application.
- PostgreSQL database schema.
- Database migration scripts.
- Demonstration and testing data.
- RESTful APIs.
- OpenAPI documentation.
- Postman API collection.

### 7.3. Testing and Quality Assurance

- Functional test cases.
- Unit tests for critical business logic.
- Integration tests for core API workflows.
- Authentication and authorization test cases.
- Data validation and error-handling tests.
- Application build and deployment verification.

### 7.4. Deployment Deliverables

- Docker configuration.
- Docker Compose configuration.
- GitHub Actions workflows.
- Environment configuration examples.
- Deployment and installation documentation.
- Public demonstration application.

### 7.5. Portfolio Deliverables

- Public GitHub repository.
- Professional README documentation.
- Application screenshots.
- Demonstration video.
- Live application URL.
- Project summary for CV and portfolio.

## 8. Project Success Criteria

The project will be considered successful when the following
criteria are satisfied.

| ID    | Category        | Success Criteria                                                                      |
| ----- | --------------- | ------------------------------------------------------------------------------------- |
| SC-01 | Functionality   | All core MVP features are implemented and pass their acceptance tests.                |
| SC-02 | Authentication  | Users can register, authenticate, and terminate their sessions correctly.             |
| SC-03 | Authorization   | Unauthorized users cannot access or modify protected workspace resources.             |
| SC-04 | Data Integrity  | Database constraints and business rules prevent invalid or inconsistent records.      |
| SC-05 | Task Management | Users can create, assign, update, and track tasks according to their permissions.     |
| SC-06 | Kanban Board    | Task status and position changes persist correctly after page refresh.                |
| SC-07 | Collaboration   | Authorized members can participate in task discussions.                               |
| SC-08 | User Experience | Core application workflows function on desktop and mobile screen sizes.               |
| SC-09 | Code Quality    | Frontend and backend builds succeed, with clear modular code organization.            |
| SC-10 | Testing         | Critical business workflows have passing automated tests.                             |
| SC-11 | Documentation   | Project setup, architecture, database, and REST APIs are sufficiently documented.     |
| SC-12 | Deployment      | The application can be deployed reproducibly using documented configuration.          |
| SC-13 | Version Control | Source code and development history are maintained through Git and GitHub.            |
| SC-14 | Portfolio       | A working demonstration and project documentation are available for technical review. |

Performance targets and additional measurable quality requirements
will be defined in the Software Requirements Specification and
validated through appropriate testing.

---

**Author:** Nguyen The Tu

**Project:** TaskFlow - Project Management and Team Collaboration Platform
