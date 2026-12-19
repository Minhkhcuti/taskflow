# TaskFlow - Role and Permission Matrix

| Document Information | Details                    |
| -------------------- | -------------------------- |
| Project Name         | TaskFlow                   |
| Document             | Role and Permission Matrix |
| Author               | Nguyen The Tu              |
| Version              | 1.0                        |
| Target Release       | MVP v0.1.0                 |

## 1. Introduction

### 1.1. Purpose

This document defines the authentication states, workspace
roles, access permissions, and authorization constraints
of the TaskFlow platform.

The authorization model shall protect workspace, project,
task, invitation, and collaboration resources against
unauthorized access and modification.

### 1.2. References

- [Project Overview](./project-overview.md)
- [Software Requirements Specification](./srs.md)
- [Business Rules](./business-rules.md)
- [User Stories](./user-stories.md)

### 1.3. Authorization Model

TaskFlow uses workspace-scoped Role-Based Access Control
combined with resource-level authorization.

Access decisions shall consider:

- Authentication status.
- Active workspace membership.
- Workspace role.
- Project membership where required.
- Resource ownership or authorship.
- Task assignment.
- Workspace and project lifecycle status.
- Resource deletion status.

A user's permissions in one workspace shall not grant
permissions in another workspace.

## 2. Actors and Workspace Roles

### 2.1. System Actors

| Actor           | Description                                             |
| --------------- | ------------------------------------------------------- |
| Guest           | A visitor who has not authenticated                     |
| Registered User | An authenticated user who may create or join workspaces |

Guest and Registered User describe authentication states.

They are not workspace membership roles.

### 2.2. Workspace Roles

| Role   | Responsibilities                                                                              |
| ------ | --------------------------------------------------------------------------------------------- |
| OWNER  | Workspace ownership, lifecycle management, role management, and administrative operations     |
| ADMIN  | Project management, regular member management, invitation management, and task administration |
| MEMBER | Participation in assigned projects and permitted task collaboration                           |

### 2.3. Role Scope Example

| User   | Workspace A | Workspace B | Workspace C   |
| ------ | ----------- | ----------- | ------------- |
| User 1 | OWNER       | MEMBER      | ADMIN         |
| User 2 | ADMIN       | OWNER       | No Membership |
| User 3 | MEMBER      | ADMIN       | OWNER         |

An authenticated account may have different roles
in different workspaces.

## 3. Permission Legend

| Symbol      | Meaning                                                           |
| ----------- | ----------------------------------------------------------------- |
| Yes         | Operation is permitted subject to applicable business constraints |
| No          | Operation is prohibited                                           |
| Conditional | Operation requires additional resource-specific validation        |

A Yes permission does not bypass input validation,
membership constraints, archived resource restrictions,
or transaction requirements.

## 4. Authentication and Account Permissions

These permissions apply independently of workspace roles.

| Operation                     | Guest | Authenticated User |
| ----------------------------- | ----- | ------------------ |
| Register account              | Yes   | No                 |
| Log in                        | Yes   | No                 |
| Refresh token                 | No    | Conditional        |
| Log out                       | No    | Yes                |
| View own profile              | No    | Yes                |
| Update own profile            | No    | Yes                |
| Change own password           | No    | Conditional        |
| Modify another user's profile | No    | No                 |
| Create workspace              | No    | Yes                |
| View own invitations          | No    | Yes                |
| Accept own valid invitation   | No    | Yes                |
| Decline own valid invitation  | No    | Yes                |

### Conditions

- Token refresh requires a valid refresh session.
- A password change requires verification of the current password.
- Invitation operations require the intended recipient account.
- Workspace roles do not grant access to another user's
  private account information.

## 5. Workspace Permission Matrix

| ID         | Operation                    | OWNER       | ADMIN | MEMBER |
| ---------- | ---------------------------- | ----------- | ----- | ------ |
| PERM-WS-01 | View workspace details       | Yes         | Yes   | Yes    |
| PERM-WS-02 | Update workspace information | Yes         | Yes   | No     |
| PERM-WS-03 | Archive workspace            | Yes         | No    | No     |
| PERM-WS-04 | Restore workspace            | Yes         | No    | No     |
| PERM-WS-05 | Transfer ownership           | Conditional | No    | No     |
| PERM-WS-06 | Leave workspace              | No          | Yes   | Yes    |
| PERM-WS-07 | Permanently delete workspace | No          | No    | No     |

### Conditions

- Ownership transfer requires another active workspace member.
- The current owner must transfer ownership before leaving.
- Workspace lifecycle restrictions apply to all write operations.
- An owner may restore an archived workspace as a permitted
  lifecycle exception.

## 6. Member and Invitation Permission Matrix

| ID          | Operation                        | OWNER | ADMIN | MEMBER |
| ----------- | -------------------------------- | ----- | ----- | ------ |
| PERM-MEM-01 | View member list                 | Yes   | Yes   | Yes    |
| PERM-MEM-02 | Invite registered user           | Yes   | Yes   | No     |
| PERM-MEM-03 | View workspace invitations       | Yes   | Yes   | No     |
| PERM-MEM-04 | Cancel pending invitation        | Yes   | Yes   | No     |
| PERM-MEM-05 | Promote MEMBER to ADMIN          | Yes   | No    | No     |
| PERM-MEM-06 | Demote ADMIN to MEMBER           | Yes   | No    | No     |
| PERM-MEM-07 | Remove regular member            | Yes   | Yes   | No     |
| PERM-MEM-08 | Remove administrator             | Yes   | No    | No     |
| PERM-MEM-09 | Remove owner                     | No    | No    | No     |
| PERM-MEM-10 | Assign OWNER through role update | No    | No    | No     |

### 6.1. Role Management Constraints

An administrator cannot:

- Promote themselves to OWNER.
- Promote a regular member to ADMIN.
- Demote an administrator.
- Remove another administrator.
- Remove or modify the current owner.

Only the current owner may change administrative privileges.

Ownership changes must use the dedicated ownership
transfer operation.

### 6.2. Invitation Constraints

Invitations shall grant the MEMBER role by default.

Administrative privileges may be granted later by
the workspace owner.

Only the intended recipient may accept or decline an invitation,
regardless of whether that recipient currently belongs to
other workspaces.

Workspace administrators cannot accept invitations on behalf
of invited accounts.

## 7. Project Permission Matrix

| ID          | Operation                             | OWNER       | ADMIN       | MEMBER      |
| ----------- | ------------------------------------- | ----------- | ----------- | ----------- |
| PERM-PRJ-01 | Create project                        | Yes         | Yes         | No          |
| PERM-PRJ-02 | List accessible projects              | Yes         | Yes         | Conditional |
| PERM-PRJ-03 | View project details                  | Yes         | Yes         | Conditional |
| PERM-PRJ-04 | Update project information            | Yes         | Yes         | No          |
| PERM-PRJ-05 | View project members                  | Yes         | Yes         | Conditional |
| PERM-PRJ-06 | Add project member                    | Yes         | Yes         | No          |
| PERM-PRJ-07 | Remove project member                 | Yes         | Yes         | No          |
| PERM-PRJ-08 | Archive project                       | Yes         | Yes         | No          |
| PERM-PRJ-09 | Restore project                       | Conditional | Conditional | No          |
| PERM-PRJ-10 | View project progress                 | Yes         | Yes         | Conditional |
| PERM-PRJ-11 | Transfer project to another workspace | No          | No          | No          |
| PERM-PRJ-12 | Permanently delete project            | No          | No          | No          |

### 7.1. Project Access Conditions

Workspace owners and administrators may access all projects
within their workspace.

Regular workspace members must have active project membership
to view project resources.

All new project memberships require an active parent
workspace membership.

Restoration requires the parent workspace to be active.

### 7.2. Project Membership and Assignment

Administrative project access is independent of explicit
project membership.

For example, an administrator may access and manage a project
without being included in its ordinary project member list.

However, a user must be an active project member to become
a task assignee.

This rule applies to owners, administrators, and regular members.

## 8. Task Permission Matrix

| ID           | Operation                        | OWNER | ADMIN | MEMBER      |
| ------------ | -------------------------------- | ----- | ----- | ----------- |
| PERM-TASK-01 | Create task                      | Yes   | Yes   | Conditional |
| PERM-TASK-02 | View task details                | Yes   | Yes   | Conditional |
| PERM-TASK-03 | Update task title                | Yes   | Yes   | Conditional |
| PERM-TASK-04 | Update task description          | Yes   | Yes   | Conditional |
| PERM-TASK-05 | Update task priority             | Yes   | Yes   | Conditional |
| PERM-TASK-06 | Update task schedule             | Yes   | Yes   | Conditional |
| PERM-TASK-07 | Update task status               | Yes   | Yes   | Conditional |
| PERM-TASK-08 | Assign task                      | Yes   | Yes   | No          |
| PERM-TASK-09 | Reassign task                    | Yes   | Yes   | No          |
| PERM-TASK-10 | Unassign task                    | Yes   | Yes   | No          |
| PERM-TASK-11 | Delete task                      | Yes   | Yes   | No          |
| PERM-TASK-12 | Search accessible tasks          | Yes   | Yes   | Conditional |
| PERM-TASK-13 | Filter, sort, and paginate tasks | Yes   | Yes   | Conditional |
| PERM-TASK-14 | Change task creator              | No    | No    | No          |
| PERM-TASK-15 | Transfer task to another project | No    | No    | No          |

### 8.1. Regular Member Task Access

A regular workspace member may view tasks only when:

1. The user has active workspace membership.
2. The user has active membership in the task's project.
3. The task is not deleted.

A regular member may update an accessible task when either:

- The task is assigned to that member.
- The task is unassigned and was created by that member.

Regular members cannot modify task assignment.

Tasks created by regular members shall initially be unassigned.

### 8.2. Regular Member Task Update Examples

Assume the authenticated user is User A.

| Task Creator | Assignee   | Can View | Can Update |
| ------------ | ---------- | -------- | ---------- |
| User A       | User A     | Yes      | Yes        |
| User A       | Unassigned | Yes      | Yes        |
| User A       | User B     | Yes      | No         |
| User B       | User A     | Yes      | Yes        |
| User B       | Unassigned | Yes      | No         |
| User B       | User B     | Yes      | No         |

These examples assume User A has active membership in
the project's workspace and the project itself.

All write operations also require an active workspace
and active project.

### 8.3. Protected Task Fields

The following fields cannot be modified through ordinary
task update operations.

| Field       | Reason                                                  |
| ----------- | ------------------------------------------------------- |
| Task ID     | Persistent resource identity                            |
| Creator ID  | Historical creator attribution                          |
| Project ID  | Parent project association                              |
| Created At  | Original creation timestamp                             |
| Assignee ID | Requires dedicated administrative assignment permission |

The backend shall validate protected fields independently
of any frontend restrictions.

## 9. Kanban Permission Matrix

| ID          | Operation                           | OWNER | ADMIN | MEMBER      |
| ----------- | ----------------------------------- | ----- | ----- | ----------- |
| PERM-KAN-01 | View Kanban board                   | Yes   | Yes   | Conditional |
| PERM-KAN-02 | Move task between columns           | Yes   | Yes   | Conditional |
| PERM-KAN-03 | Reorder task within column          | Yes   | Yes   | Conditional |
| PERM-KAN-04 | Open task details                   | Yes   | Yes   | Conditional |
| PERM-KAN-05 | Update status without drag-and-drop | Yes   | Yes   | Conditional |
| PERM-KAN-06 | Create custom status columns        | No    | No    | No          |
| PERM-KAN-07 | Delete predefined status columns    | No    | No    | No          |

### Conditions

- Regular members must have active project membership.
- Moving or reordering a task requires permission to update
  that specific task.
- Users cannot bypass task permissions through Kanban operations.
- Archived boards are read-only.
- Deleted tasks cannot be moved or reordered.

Server-managed ordering adjustments may affect other tasks
as part of an authorized transactional board operation.

## 10. Collaboration Permission Matrix

| ID          | Operation                     | OWNER | ADMIN | MEMBER      |
| ----------- | ----------------------------- | ----- | ----- | ----------- |
| PERM-COL-01 | View task comments            | Yes   | Yes   | Conditional |
| PERM-COL-02 | Add comment                   | Yes   | Yes   | Conditional |
| PERM-COL-03 | Edit own comment              | Yes   | Yes   | Conditional |
| PERM-COL-04 | Edit another user's comment   | No    | No    | No          |
| PERM-COL-05 | Delete own comment            | Yes   | Yes   | Conditional |
| PERM-COL-06 | Delete another user's comment | Yes   | Yes   | No          |

### Conditions

Users must have authorized access to the parent task.

Comment authors may edit or delete their own comments
while they retain access to that task.

Owners and administrators may delete another user's comment
for moderation purposes.

No role may edit another user's comment.

Archived workspaces and projects prohibit comment write operations.

## 11. Resource Lifecycle Restrictions

### 11.1. Workspace State

| Operation Category             | ACTIVE | ARCHIVED    |
| ------------------------------ | ------ | ----------- |
| View authorized workspace data | Yes    | Yes         |
| Update workspace information   | Yes    | No          |
| Manage memberships             | Yes    | No          |
| Transfer ownership             | Yes    | No          |
| Create or accept invitations   | Yes    | No          |
| Manage projects                | Yes    | No          |
| Modify tasks                   | Yes    | No          |
| Modify comments                | Yes    | No          |
| Restore workspace              | No     | Conditional |

### 11.2. Project State

| Operation Category           | ACTIVE | ARCHIVED    |
| ---------------------------- | ------ | ----------- |
| View authorized project data | Yes    | Yes         |
| Update project information   | Yes    | No          |
| Manage project membership    | Yes    | No          |
| Create or update tasks       | Yes    | No          |
| Move or reorder tasks        | Yes    | No          |
| Modify comments              | Yes    | No          |
| Restore project              | No     | Conditional |

The parent workspace must be active before any project
write operation can be performed.

System-level integrity cleanup, such as invalidating project
membership and clearing invalid task assignments during workspace
member removal, remains permitted when required by business rules.

### 11.3. Deleted Resources

Deleted tasks and comments shall be excluded from normal
application access.

A valid resource identifier alone shall not grant access
to deleted data.

## 12. Authorization Decision Process

Every protected resource operation shall apply an
authorization decision process.

1. Validate the authentication session.
2. Resolve the requested resource.
3. Identify its parent workspace.
4. Verify active workspace membership.
5. Determine the user's workspace role.
6. Verify project membership when required.
7. Validate workspace and project lifecycle restrictions.
8. Validate action-specific permissions.
9. Validate resource ownership, authorship, or assignment
   when applicable.
10. Allow or reject the operation.

Account-level operations and invitation recipient operations
shall use their applicable account authorization rules.

The absence of a specific permission shall result in denial.

## 13. API Authorization Responses

| HTTP Status      | Application Usage                                                                  |
| ---------------- | ---------------------------------------------------------------------------------- |
| 401 Unauthorized | Authentication is missing, invalid, expired, or revoked                            |
| 403 Forbidden    | The authenticated user lacks the required action permission                        |
| 404 Not Found    | The requested resource does not exist or cannot be disclosed to the requester      |
| 409 Conflict     | The operation conflicts with a valid business constraint or current resource state |

For inaccessible resources across workspace or project
boundaries, the system should avoid exposing whether
the requested resource exists.

The exact response policy shall be applied consistently
during REST API design.

## 14. Authorization Test Scenarios

| Test ID    | Scenario                                                                           | Expected Result |
| ---------- | ---------------------------------------------------------------------------------- | --------------- |
| AUTH-TC-01 | Guest accesses a protected workspace endpoint                                      | Rejected        |
| AUTH-TC-02 | User accesses their own workspace                                                  | Allowed         |
| AUTH-TC-03 | User accesses a workspace without membership                                       | Rejected        |
| AUTH-TC-04 | Member attempts to update workspace settings                                       | Rejected        |
| AUTH-TC-05 | Owner transfers ownership to an active member                                      | Allowed         |
| AUTH-TC-06 | Admin attempts to transfer ownership                                               | Rejected        |
| AUTH-TC-07 | Admin attempts to remove the owner                                                 | Rejected        |
| AUTH-TC-08 | Admin attempts to remove another administrator                                     | Rejected        |
| AUTH-TC-09 | Admin removes a regular member                                                     | Allowed         |
| AUTH-TC-10 | Member accesses an unassigned project                                              | Rejected        |
| AUTH-TC-11 | Admin accesses a project without project membership                                | Allowed         |
| AUTH-TC-12 | Admin assigns a task to a non-project member                                       | Rejected        |
| AUTH-TC-13 | Member updates a task assigned to them                                             | Allowed         |
| AUTH-TC-14 | Member updates another member's assigned task                                      | Rejected        |
| AUTH-TC-15 | Member updates an unassigned task they created                                     | Allowed         |
| AUTH-TC-16 | Member attempts to change a task assignee                                          | Rejected        |
| AUTH-TC-17 | Member attempts to delete a task                                                   | Rejected        |
| AUTH-TC-18 | User edits their own accessible comment                                            | Allowed         |
| AUTH-TC-19 | Owner attempts to edit another user's comment                                      | Rejected        |
| AUTH-TC-20 | Admin deletes another user's accessible comment                                    | Allowed         |
| AUTH-TC-21 | User attempts to modify a task in an archived project                              | Rejected        |
| AUTH-TC-22 | Removed member attempts to reuse a previously issued token to access the workspace | Rejected        |
| AUTH-TC-23 | User attempts to accept another account's invitation                               | Rejected        |
| AUTH-TC-24 | Owner restores an archived workspace                                               | Allowed         |
| AUTH-TC-25 | Admin restores a project in an archived workspace                                  | Rejected        |
| AUTH-TC-26 | Regular member moves another member's assigned task on the Kanban board            | Rejected        |
| AUTH-TC-27 | User attempts to access a deleted task directly                                    | Rejected        |

Allowed test scenarios assume that all other required
business constraints and input validation rules are satisfied.

## 15. Implementation Guidelines

### 15.1. Backend

The backend shall:

- Authenticate protected requests.
- Resolve current workspace roles from trusted server-side data.
- Validate access to parent resources.
- Enforce permissions at the appropriate business operations.
- Reject unauthorized direct resource requests.
- Apply default-deny behavior when no permission is established.

### 15.2. Frontend

The frontend should:

- Display actions appropriate to the user's current permissions.
- Hide or disable unavailable controls.
- Handle unauthorized responses consistently.
- Refresh permission-dependent state when access changes.

Frontend permission checks provide usability support.

They shall never be treated as the authoritative
security boundary.

### 15.3. Database

The database shall enforce applicable data constraints,
including:

- Unique workspace memberships.
- Unique project memberships.
- Referential integrity.
- Supported role and status values.
- Valid relationships between dependent resources.

Resource-level authorization shall be coordinated through
the backend business logic.

## 16. Future Authorization Extensions

Potential future access-control enhancements include:

- Custom workspace roles.
- Project-level administrative roles.
- Fine-grained permission configuration.
- Guest project access.
- Read-only collaborator roles.
- Enterprise identity integration.

These extensions are excluded from the initial MVP.

---

**Author:** Nguyen The Tu

**Project:** TaskFlow
