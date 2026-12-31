package com.taskflow.workspace.service;

import com.taskflow.user.entity.User;
import com.taskflow.user.repository.UserRepository;
import com.taskflow.workspace.dto.*;
import com.taskflow.workspace.entity.*;
import com.taskflow.workspace.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class WorkspaceService {
    private final WorkspaceRepository workspaces;
    private final WorkspaceMemberRepository members;
    private final WorkspaceAccess access;
    private final UserRepository users;

    public WorkspaceService(WorkspaceRepository workspaces, WorkspaceMemberRepository members,
                            WorkspaceAccess access, UserRepository users) {
        this.workspaces = workspaces;
        this.members = members;
        this.access = access;
        this.users = users;
    }

    @Transactional
    public WorkspaceResponse create(Long userId, WorkspaceRequest request) {
        access.auditActor(userId);
        Workspace workspace = workspaces.save(new Workspace(
                name(request), description(request), userId));
        members.saveAndFlush(new WorkspaceMember(workspace, userId, WorkspaceRole.OWNER));
        return WorkspaceResponse.from(workspace, WorkspaceRole.OWNER);
    }

    @Transactional(readOnly = true)
    public List<WorkspaceResponse> list(Long userId) {
        return members.findMine(userId).stream()
                .map(m -> WorkspaceResponse.from(m.getWorkspace(), m.getRole())).toList();
    }

    @Transactional(readOnly = true)
    public WorkspaceResponse get(Long workspaceId, Long userId) {
        WorkspaceMember member = access.forRead(workspaceId, userId);
        return WorkspaceResponse.from(member.getWorkspace(), member.getRole());
    }

    @Transactional
    public WorkspaceResponse update(Long workspaceId, Long userId, WorkspaceRequest request) {
        WorkspaceMember member = access.forWrite(workspaceId, userId);
        access.requireAdministrator(member);
        Workspace w = member.getWorkspace();
        access.requireActive(w);
        w.update(name(request), description(request));
        workspaces.flush();
        return WorkspaceResponse.from(w, member.getRole());
    }

    @Transactional
    public WorkspaceResponse archive(Long workspaceId, Long userId) {
        WorkspaceMember member = access.forWrite(workspaceId, userId);
        access.requireOwner(member);
        Workspace w = member.getWorkspace();
        access.requireActive(w);
        w.changeStatus(WorkspaceStatus.ARCHIVED);
        workspaces.cancelPendingInvitations(workspaceId);
        workspaces.flush();
        return WorkspaceResponse.from(w, member.getRole());
    }

    @Transactional
    public WorkspaceResponse restore(Long workspaceId, Long userId) {
        WorkspaceMember member = access.forWrite(workspaceId, userId);
        access.requireOwner(member);
        Workspace w = member.getWorkspace();
        if (w.getStatus() != WorkspaceStatus.ARCHIVED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Workspace is already active");
        }
        w.changeStatus(WorkspaceStatus.ACTIVE);
        workspaces.flush();
        return WorkspaceResponse.from(w, member.getRole());
    }

    @Transactional
    public WorkspaceResponse transfer(Long workspaceId, Long userId, Long targetUserId) {
        WorkspaceMember owner = access.forWrite(workspaceId, userId);
        access.requireOwner(owner);
        Workspace w = owner.getWorkspace();
        access.requireActive(w);
        if (userId.equals(targetUserId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose another workspace member");
        }
        WorkspaceMember target = members.findById(new WorkspaceMemberId(workspaceId, targetUserId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Target member not found"));

        // The partial unique index forbids two OWNER rows. Flush demotion first.
        // Both steps share one transaction, so failure restores the original owner.
        owner.changeRole(WorkspaceRole.ADMIN);
        members.flush();
        target.changeRole(WorkspaceRole.OWNER);
        w.touch();
        members.flush();
        return WorkspaceResponse.from(w, WorkspaceRole.ADMIN);
    }

    @Transactional(readOnly = true)
    public List<WorkspaceMemberResponse> listMembers(Long workspaceId, Long userId) {
        access.forRead(workspaceId, userId);
        var rows = members.findAllByIdWorkspaceIdOrderByIdUserIdAsc(workspaceId);
        var names = users.findAllById(rows.stream().map(WorkspaceMember::getUserId).toList())
                .stream().collect(Collectors.toMap(User::getId, u -> u));
        return rows.stream().map(m -> new WorkspaceMemberResponse(
                m.getUserId(), names.get(m.getUserId()).getFullName(), m.getRole(), m.getJoinedAt(), names.get(m.getUserId()).getAvatarRevision())).toList();
    }

    private static String name(WorkspaceRequest request) {
        String result = request.name().strip();
        if (result.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Workspace name must not be blank");
        }
        return result;
    }

    private static String description(WorkspaceRequest request) {
        if (request.description() == null || request.description().isBlank()) return null;
        return request.description().strip();
    }
}
