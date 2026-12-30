package com.taskflow.task.service;

import com.taskflow.project.entity.ProjectStatus;
import com.taskflow.project.service.ProjectAccess;
import com.taskflow.task.entity.Task;
import com.taskflow.task.repository.TaskRepository;
import com.taskflow.workspace.entity.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import java.util.Objects;

@Component
public class TaskAccess {
    private final TaskRepository tasks;
    private final ProjectAccess projects;

    public TaskAccess(TaskRepository tasks, ProjectAccess projects) {
        this.tasks = tasks;
        this.projects = projects;
    }

    public record Context(Task task, ProjectAccess.Context project) {}

    public Context forRead(Long taskId, Long actorId) { return load(taskId, actorId, false); }
    public Context forWrite(Long taskId, Long actorId) { return load(taskId, actorId, true); }

    private Context load(Long taskId, Long actorId, boolean write) {
        Long projectId = tasks.findVisibleProjectId(taskId).orElseThrow(TaskAccess::notFound);
        ProjectAccess.Context ctx;
        try {
            ctx = write ? projects.forWrite(projectId, actorId) : projects.forRead(projectId, actorId);
        } catch (ResponseStatusException e) {
            if (e.getStatusCode().value() == 404) throw notFound();
            throw e;
        }
        // Load fresh after locking ancestors; soft delete could have happened while waiting.
        Task task = tasks.findByIdAndDeletedAtIsNull(taskId).orElseThrow(TaskAccess::notFound);
        return new Context(task, ctx);
    }

    public boolean isAdministrator(ProjectAccess.Context ctx) {
        return ctx.membership().getRole() != WorkspaceRole.MEMBER;
    }

    public boolean writable(ProjectAccess.Context ctx) {
        return ctx.project().getStatus() == ProjectStatus.ACTIVE
                && ctx.membership().getWorkspace().getStatus() == WorkspaceStatus.ACTIVE;
    }

    public boolean mayEdit(Task task, ProjectAccess.Context ctx) {
        Long actor = ctx.membership().getUserId();
        return isAdministrator(ctx) || Objects.equals(task.getAssigneeId(), actor)
                || (task.getAssigneeId() == null && Objects.equals(task.getCreatorId(), actor));
    }

    public void requireEditor(Context ctx) {
        if (!mayEdit(ctx.task(), ctx.project())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You cannot edit this task");
        }
        projects.requireWritable(ctx.project());
    }

    public void requireAdministrator(Context ctx) {
        projects.requireAdministrator(ctx.project());
        projects.requireWritable(ctx.project());
    }

    public void requireVersion(Task task, Long expected) {
        if (expected == null || expected < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A non-negative version is required");
        }
        if (!Objects.equals(expected, task.getVersion())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Task version changed; reload and retry");
        }
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Task not found");
    }
}
