package com.taskflow.project.service;

import com.taskflow.project.dto.*;
import com.taskflow.project.entity.*;
import com.taskflow.project.repository.*;
import com.taskflow.workspace.entity.*;
import com.taskflow.workspace.service.WorkspaceAccess;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

@Service
public class ProjectService {
    private final ProjectRepository projects;
    private final ProjectMemberRepository members;
    private final WorkspaceAccess workspaceAccess;
    private final ProjectAccess access;
    private final ProjectTaskQueries taskQueries;

    public ProjectService(ProjectRepository projects, ProjectMemberRepository members,
                          WorkspaceAccess workspaceAccess, ProjectAccess access, ProjectTaskQueries taskQueries) {
        this.projects = projects;
        this.members = members;
        this.workspaceAccess = workspaceAccess;
        this.access = access;
        this.taskQueries = taskQueries;
    }

    @Transactional
    public ProjectResponse create(Long workspaceId, Long userId, ProjectRequest request) {
        WorkspaceMember actor = workspaceAccess.forWrite(workspaceId, userId);
        workspaceAccess.requireAdministrator(actor);
        workspaceAccess.requireActive(actor.getWorkspace());
        Project project = projects.saveAndFlush(new Project(workspaceId, request.name(), request.description(), userId));
        members.saveAndFlush(new ProjectMember(project, userId));
        return ProjectResponse.from(project, actor, true);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<ProjectResponse> list(Long workspaceId, Long userId) {
        WorkspaceMember actor = workspaceAccess.forRead(workspaceId, userId);
        if (actor.getRole() == WorkspaceRole.MEMBER) {
            return projects.findAccessible(workspaceId, userId).stream()
                    .map(p -> ProjectResponse.from(p, actor, true)).toList();
        }
        Set<Long> mine = new HashSet<>(members.findMine(workspaceId, userId));
        return projects.findAllByWorkspaceIdOrderByUpdatedAtDescIdDesc(workspaceId).stream()
                .map(p -> ProjectResponse.from(p, actor, mine.contains(p.getId()))).toList();
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ProjectResponse get(Long projectId, Long userId) {
        return response(access.forRead(projectId, userId));
    }

    @Transactional
    public ProjectResponse update(Long projectId, Long userId, ProjectRequest request) {
        var ctx = access.forWrite(projectId, userId);
        access.requireAdministrator(ctx);
        access.requireWritable(ctx);
        ctx.project().update(request.name(), request.description());
        projects.flush();
        return response(ctx);
    }

    @Transactional
    public ProjectResponse archive(Long projectId, Long userId) {
        var ctx = access.forWrite(projectId, userId);
        access.requireAdministrator(ctx);
        access.requireWritable(ctx);
        ctx.project().changeStatus(ProjectStatus.ARCHIVED);
        projects.flush();
        return response(ctx);
    }

    @Transactional
    public ProjectResponse restore(Long projectId, Long userId) {
        var ctx = access.forWrite(projectId, userId);
        access.requireAdministrator(ctx);
        access.requireWorkspaceActive(ctx);
        if (ctx.project().getStatus() != ProjectStatus.ARCHIVED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Project is already active");
        }
        ctx.project().changeStatus(ProjectStatus.ACTIVE);
        projects.flush();
        return response(ctx);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ProjectProgressResponse progress(Long projectId, Long userId) {
        access.forRead(projectId, userId);
        return taskQueries.progress(projectId);
    }

    private ProjectResponse response(ProjectAccess.Context ctx) {
        return ProjectResponse.from(ctx.project(), ctx.membership(), ctx.projectMember());
    }
}
