package com.taskflow.board.service;

import com.taskflow.board.dto.*;
import com.taskflow.activity.ActivityActor;
import com.taskflow.project.service.ProjectAccess;
import com.taskflow.task.dto.TaskResponse;
import com.taskflow.task.entity.*;
import com.taskflow.task.repository.TaskRepository;
import com.taskflow.task.service.TaskAccess;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;
import com.taskflow.notification.NotificationService;
import com.taskflow.planning.PlanningService;

@Service
public class BoardService {
    private final ProjectAccess projects;
    private final TaskAccess access;
    private final TaskRepository tasks;
    private final NotificationService notifications;
    private final ActivityActor activity;
    private final PlanningService planning;

    public BoardService(ProjectAccess projects, TaskAccess access, TaskRepository tasks, NotificationService notifications, ActivityActor activity, PlanningService planning) {
        this.projects = projects;
        this.access = access;
        this.tasks = tasks;
        this.notifications = notifications;
        this.activity = activity;
        this.planning = planning;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public BoardResponse get(Long projectId, Long actorId) {
        var ctx = projects.forRead(projectId, actorId);
        return response(ctx, columns(projectId));
    }

    @Transactional
    public BoardResponse move(Long projectId, Long actorId, MoveTaskRequest request) {
        var ctx = projects.forWrite(projectId, actorId);
        projects.requireWritable(ctx);
        var columns = columns(projectId);
        Task task = columns.values().stream().flatMap(List::stream)
                .filter(t -> t.getId().equals(request.taskId())).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Task not found"));
        access.requireEditor(new TaskAccess.Context(task, ctx));
        access.requireVersion(task, request.version());
        if (!revision(projectId, columns).equals(request.boardRevision())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Board changed; reload and retry");
        }

        TaskStatus target = TaskStatus.valueOf(request.targetStatus());
        TaskStatus source = task.getStatus();
        planning.checkTransition(task.getId(), source, target);
        List<Task> from = columns.get(source);
        List<Task> to = columns.get(target);
        int previousIndex = from.indexOf(task);
        from.remove(task);
        if (request.targetIndex() > to.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Target index is out of range");
        }
        to.add(request.targetIndex(), task);
        if (source != target) reindex(from, source);
        reindex(to, target);
        tasks.flush();

        if (source != target)
            notifications.taskActivity(task, ctx.project().getWorkspaceId(), actorId, "TASK_STATUS_CHANGED", target.name());
        else activity.reorder(ctx.project().getWorkspaceId(),projectId,task.getId(),previousIndex,request.targetIndex());
        // Return authoritative snapshot including versions of affected neighbors.
        return response(ctx, columns);
    }

    private void reindex(List<Task> rows, TaskStatus status) {
        for (int index = 0; index < rows.size(); index++) {
            rows.get(index).move(status, index);
        }
    }

    private EnumMap<TaskStatus, List<Task>> columns(Long projectId) {
        var result = new EnumMap<TaskStatus, List<Task>>(TaskStatus.class);
        for (TaskStatus status : TaskStatus.values()) result.put(status, new ArrayList<>());
        tasks.findAllByProjectIdAndDeletedAtIsNullOrderByPositionAscIdAsc(projectId)
                .forEach(t -> result.get(t.getStatus()).add(t));
        return result;
    }

    private BoardResponse response(ProjectAccess.Context ctx, EnumMap<TaskStatus, List<Task>> columns) {
        boolean writable = access.writable(ctx);
        boolean admin = writable && access.isAdministrator(ctx);
        var result = Arrays.stream(TaskStatus.values()).map(status -> new BoardResponse.Column(status,
                columns.get(status).stream().map(t -> TaskResponse.from(t,
                        writable && access.mayEdit(t, ctx), admin)).toList())).toList();
        return new BoardResponse(ctx.project().getId(), !writable, revision(ctx.project().getId(), columns), result);
    }

    // Whole-board revision detects stale target positions, even when moved task itself is unchanged.
    private String revision(Long projectId, EnumMap<TaskStatus, List<Task>> columns) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            digest.update((projectId + ";").getBytes(StandardCharsets.UTF_8));
            for (TaskStatus status : TaskStatus.values()) {
                digest.update((status.name() + ":").getBytes(StandardCharsets.UTF_8));
                for (Task task : columns.get(status)) {
                    digest.update((task.getId() + "/" + task.getPosition() + "/" + task.getVersion() + ";")
                            .getBytes(StandardCharsets.UTF_8));
                }
            }
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
