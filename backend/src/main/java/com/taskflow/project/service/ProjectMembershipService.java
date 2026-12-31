package com.taskflow.project.service;

import com.taskflow.project.dto.ProjectMemberResponse;
import com.taskflow.project.entity.*;
import com.taskflow.project.repository.*;
import com.taskflow.user.entity.User;
import com.taskflow.user.repository.UserRepository;
import com.taskflow.workspace.entity.*;
import com.taskflow.workspace.repository.WorkspaceMemberRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import com.taskflow.notification.NotificationService;
import java.util.stream.Collectors;

@Service
public class ProjectMembershipService {
    private final ProjectAccess access;
    private final ProjectMemberRepository members;
    private final WorkspaceMemberRepository workspaceMembers;
    private final ProjectTaskQueries taskQueries;
    private final UserRepository users;
    private final NotificationService notifications;

    public ProjectMembershipService(ProjectAccess access, ProjectMemberRepository members,
                                     WorkspaceMemberRepository workspaceMembers, ProjectTaskQueries taskQueries,
                                     UserRepository users, NotificationService notifications) {
        this.access = access;
        this.members = members;
        this.workspaceMembers = workspaceMembers;
        this.taskQueries = taskQueries;
        this.users = users;
        this.notifications = notifications;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<ProjectMemberResponse> list(Long projectId, Long actorId) {
        var ctx = access.forRead(projectId, actorId);
        var rows = members.findAllByIdProjectIdOrderByIdUserIdAsc(projectId);
        if (rows.isEmpty()) return List.of();
        var names = users.findAllById(rows.stream().map(ProjectMember::getUserId).toList())
                .stream().collect(Collectors.toMap(User::getId, u -> u));
        var roles = workspaceMembers.findAllById(rows.stream()
                .map(m -> new WorkspaceMemberId(ctx.project().getWorkspaceId(), m.getUserId())).toList())
                .stream().collect(Collectors.toMap(WorkspaceMember::getUserId, WorkspaceMember::getRole));
        return rows.stream().map(m -> new ProjectMemberResponse(m.getUserId(),
                names.get(m.getUserId()).getFullName(), roles.get(m.getUserId()), m.getJoinedAt(), names.get(m.getUserId()).getAvatarRevision())).toList();
    }

    @Transactional
    public ProjectMemberResponse add(Long projectId, Long actorId, Long targetId) {
        var ctx = access.forWrite(projectId, actorId);
        access.requireAdministrator(ctx);
        access.requireWritable(ctx);
        WorkspaceMember target = workspaceMembers.findById(new WorkspaceMemberId(ctx.project().getWorkspaceId(), targetId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace member not found"));
        if (members.existsInProject(projectId, targetId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Account is already a project member");
        }
        var row = members.saveAndFlush(new ProjectMember(ctx.project(), targetId));
        notifications.send(targetId, actorId, ctx.project().getWorkspaceId(), projectId, null, "PROJECT_MEMBER_ADDED", null);
        var user = users.findById(targetId).orElseThrow();
        return new ProjectMemberResponse(targetId, user.getFullName(), target.getRole(), row.getJoinedAt(), user.getAvatarRevision());
    }

    @Transactional
    public void remove(Long projectId, Long actorId, Long targetId) {
        var ctx = access.forWrite(projectId, actorId);
        access.requireAdministrator(ctx);
        access.requireWritable(ctx);
        var row = members.findById(new ProjectMemberId(projectId, targetId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project member not found"));
        // Clear all current assignee FKs, including historical/deleted tasks, then delete membership.
        taskQueries.clearAssignments(projectId, targetId);
        members.delete(row);
        members.flush();
    }
}
