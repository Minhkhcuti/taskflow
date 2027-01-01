package com.taskflow.task.service;

import com.taskflow.project.repository.ProjectMemberRepository;
import com.taskflow.project.service.ProjectAccess;
import com.taskflow.task.dto.*;
import com.taskflow.task.entity.*;
import com.taskflow.task.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDate;
import java.util.Objects;
import com.taskflow.notification.NotificationService;
import com.taskflow.planning.PlanningService;

@Service
public class TaskService {
    private final TaskRepository tasks;
    private final TaskSearchRepository search;
    private final ProjectAccess projects;
    private final ProjectMemberRepository members;
    private final TaskAccess access;
    private final TaskOrdering ordering;
    private final NotificationService notifications;
    private final PlanningService planning;

    public TaskService(TaskRepository tasks, TaskSearchRepository search, ProjectAccess projects,
                       ProjectMemberRepository members, TaskAccess access, TaskOrdering ordering, NotificationService notifications, PlanningService planning) {
        this.tasks = tasks;
        this.search = search;
        this.projects = projects;
        this.members = members;
        this.access = access;
        this.ordering = ordering;
        this.notifications = notifications;
        this.planning = planning;
    }

    @Transactional
    public TaskResponse create(Long projectId, Long actorId, CreateTaskRequest request) {
        var ctx = projects.forWrite(projectId, actorId);
        projects.requireWritable(ctx);
        if (request.assigneeId() != null) {
            projects.requireAdministrator(ctx);
            validateAssignee(projectId, request.assigneeId());
        }
        validateDates(request.startDate(), request.dueDate());
        TaskStatus status = request.status() == null ? TaskStatus.BACKLOG : TaskStatus.valueOf(request.status());
        TaskPriority priority = request.priority() == null ? TaskPriority.MEDIUM : TaskPriority.valueOf(request.priority());
        long position = ordering.appendPosition(projectId, status);
        var task = tasks.saveAndFlush(new Task(projectId, actorId, request.assigneeId(), request.title().strip(),
                description(request.description()), status, priority, request.startDate(), request.dueDate(), position));
        notifications.assignment(task, ctx.project().getWorkspaceId(), null, actorId);
        return response(task, ctx);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public TaskPageResponse list(Long projectId, Long actorId, TaskFilter filter) {
        var ctx = projects.forRead(projectId, actorId);
        var page = search.search(projectId, filter);
        long pages = page.total() / filter.size() + (page.total() % filter.size() == 0 ? 0 : 1);
        return new TaskPageResponse(page.items().stream().map(t -> response(t, ctx)).toList(),
                filter.page(), filter.size(), page.total(), pages);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public TaskResponse get(Long taskId, Long actorId) {
        var ctx = access.forRead(taskId, actorId);
        return response(ctx.task(), ctx.project());
    }

    @Transactional
    public TaskResponse update(Long taskId, Long actorId, UpdateTaskRequest request) {
        var ctx = access.forWrite(taskId, actorId);
        access.requireEditor(ctx);
        access.requireVersion(ctx.task(), request.version());
        validateDates(request.startDate(), request.dueDate());
        // Fetch ordering rows before editing the managed task (avoid premature auto-flush).
        var previousStatus = ctx.task().getStatus();
        planning.checkTransition(taskId, previousStatus, TaskStatus.valueOf(request.status()));
        ordering.changeStatus(ctx.task(), TaskStatus.valueOf(request.status()));
        ctx.task().edit(request.title().strip(), description(request.description()),
                TaskPriority.valueOf(request.priority()), request.startDate(), request.dueDate());
        tasks.flush();
        if (!Objects.equals(previousStatus, ctx.task().getStatus()))
            notifications.taskActivity(ctx.task(), ctx.project().project().getWorkspaceId(), actorId,
                "TASK_STATUS_CHANGED", ctx.task().getStatus().name());
        return response(ctx.task(), ctx.project());
    }

    @Transactional
    public TaskResponse changeStatus(Long taskId, Long actorId, TaskStatusRequest request) {
        var ctx = access.forWrite(taskId, actorId);
        access.requireEditor(ctx);
        access.requireVersion(ctx.task(), request.version());
        var previousStatus = ctx.task().getStatus();
        planning.checkTransition(taskId, previousStatus, TaskStatus.valueOf(request.status()));
        ordering.changeStatus(ctx.task(), TaskStatus.valueOf(request.status()));
        tasks.flush();
        if (!Objects.equals(previousStatus, ctx.task().getStatus()))
            notifications.taskActivity(ctx.task(), ctx.project().project().getWorkspaceId(), actorId,
                "TASK_STATUS_CHANGED", ctx.task().getStatus().name());
        return response(ctx.task(), ctx.project());
    }

    @Transactional
    public TaskResponse assign(Long taskId, Long actorId, AssignTaskRequest request) {
        var ctx = access.forWrite(taskId, actorId);
        access.requireAdministrator(ctx);
        access.requireVersion(ctx.task(), request.version());
        if (request.assigneeId() != null) validateAssignee(ctx.task().getProjectId(), request.assigneeId());
        var previous = ctx.task().getAssigneeId();
        ctx.task().assign(request.assigneeId());
        tasks.flush();
        notifications.assignment(ctx.task(), ctx.project().project().getWorkspaceId(), previous, actorId);
        return response(ctx.task(), ctx.project());
    }

    @Transactional
    public void delete(Long taskId, Long actorId, Long version) {
        var ctx = access.forWrite(taskId, actorId);
        access.requireAdministrator(ctx);
        access.requireVersion(ctx.task(), version);
        if (tasks.hasRunningTimer(taskId))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Stop active timers before deleting task");
        ordering.compactAfterRemoval(ctx.task());
        ctx.task().softDelete();
        tasks.flush();
    }

    private void validateAssignee(Long projectId, Long assignee) {
        // V1 composite FK also guarantees parent workspace membership.
        if (!members.existsInProject(projectId, assignee)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Eligible project member not found");
        }
    }

    private static String description(String text) {
        return text == null || text.isBlank() ? null : text.strip();
    }

    private static void validateDates(LocalDate start, LocalDate due) {
        if ((start != null && (start.getYear() < 1 || start.getYear() > 9999))
                || (due != null && (due.getYear() < 1 || due.getYear() > 9999))
                || (start != null && due != null && due.isBefore(start))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid task schedule");
        }
    }

    private TaskResponse response(Task t, ProjectAccess.Context ctx) {
        return TaskResponse.from(t, access.writable(ctx) && access.mayEdit(t, ctx),
                access.writable(ctx) && access.isAdministrator(ctx));
    }
}
