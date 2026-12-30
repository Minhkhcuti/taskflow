package com.taskflow.project.service;

import com.taskflow.project.entity.*;
import com.taskflow.project.repository.*;
import com.taskflow.workspace.entity.*;
import com.taskflow.workspace.service.WorkspaceAccess;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class ProjectAccess {
    private final ProjectRepository projects;
    private final ProjectMemberRepository members;
    private final WorkspaceAccess workspaces;

    public ProjectAccess(ProjectRepository projects, ProjectMemberRepository members, WorkspaceAccess workspaces) {
        this.projects = projects;
        this.members = members;
        this.workspaces = workspaces;
    }

    public record Context(Project project, WorkspaceMember membership, boolean projectMember) {}

    // Call inside a transaction. No global ADMIN roles: permissions are workspace scoped.
    public Context forRead(Long projectId, Long userId) {
        Long workspaceId = projects.findWorkspaceId(projectId).orElseThrow(ProjectAccess::notFound);
        WorkspaceMember actor = workspaceMembership(workspaceId, userId, false);
        Project p = projects.findById(projectId).orElseThrow(ProjectAccess::notFound);
        return checkAccess(p, actor);
    }

    // Shared locking order with workspace membership removal and future task mutations.
    public Context forWrite(Long projectId, Long userId) {
        Long workspaceId = projects.findWorkspaceId(projectId).orElseThrow(ProjectAccess::notFound);
        WorkspaceMember actor = workspaceMembership(workspaceId, userId, true);
        Project p = projects.findForUpdate(projectId, workspaceId).orElseThrow(ProjectAccess::notFound);
        return checkAccess(p, actor);
    }

    private WorkspaceMember workspaceMembership(Long workspaceId, Long userId, boolean write) {
        try {
            return write ? workspaces.forWrite(workspaceId, userId) : workspaces.forRead(workspaceId, userId);
        } catch (ResponseStatusException e) {
            if (e.getStatusCode().value() == 404) throw notFound();
            throw e;
        }
    }

    private Context checkAccess(Project p, WorkspaceMember actor) {
        boolean projectMember = members.existsInProject(p.getId(), actor.getUserId());
        if (actor.getRole() == WorkspaceRole.MEMBER && !projectMember) throw notFound();
        return new Context(p, actor, projectMember);
    }

    public void requireAdministrator(Context context) {
        workspaces.requireAdministrator(context.membership());
    }

    public void requireWorkspaceActive(Context context) {
        workspaces.requireActive(context.membership().getWorkspace());
    }

    public void requireWritable(Context context) {
        requireWorkspaceActive(context);
        if (context.project().getStatus() != ProjectStatus.ACTIVE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Project is archived");
        }
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found");
    }
}
