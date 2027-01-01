package com.taskflow.task.controller;

import com.taskflow.task.dto.*;
import com.taskflow.task.entity.*;
import com.taskflow.task.service.TaskService;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.net.URI;

@RestController
@RequestMapping("/api/v1")
public class TaskController {
    private final TaskService service;
    public TaskController(TaskService service) { this.service = service; }

    @PostMapping("/projects/{projectId}/tasks")
    public ResponseEntity<TaskResponse> create(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId,
                                                 @Valid @RequestBody CreateTaskRequest request) {
        var task = service.create(projectId, actor(jwt), request);
        return ResponseEntity.created(URI.create("/api/v1/tasks/" + task.id())).body(task);
    }

    @GetMapping("/projects/{projectId}/tasks")
    public TaskPageResponse list(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId,
            @RequestParam(required = false) String q, @RequestParam(required = false) TaskStatus status,
            @RequestParam(required = false) TaskPriority priority, @RequestParam(required = false) Long assigneeId,
            @RequestParam(defaultValue = "false") boolean unassigned, @RequestParam(required = false) Long labelId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {
        return service.list(projectId, actor(jwt), new TaskFilter(q, status, priority, assigneeId,
                unassigned, page, size, sortBy, direction, labelId));
    }

    @GetMapping("/tasks/{taskId}")
    public TaskResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable Long taskId) {
        return service.get(taskId, actor(jwt));
    }

    @PutMapping("/tasks/{taskId}")
    public TaskResponse update(@AuthenticationPrincipal Jwt jwt, @PathVariable Long taskId,
                               @Valid @RequestBody UpdateTaskRequest request) {
        return service.update(taskId, actor(jwt), request);
    }

    @PatchMapping("/tasks/{taskId}/status")
    public TaskResponse status(@AuthenticationPrincipal Jwt jwt, @PathVariable Long taskId,
                               @Valid @RequestBody TaskStatusRequest request) {
        return service.changeStatus(taskId, actor(jwt), request);
    }

    @PutMapping("/tasks/{taskId}/assignee")
    public TaskResponse assign(@AuthenticationPrincipal Jwt jwt, @PathVariable Long taskId,
                               @Valid @RequestBody AssignTaskRequest request) {
        return service.assign(taskId, actor(jwt), request);
    }

    @DeleteMapping("/tasks/{taskId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable Long taskId, @RequestParam Long version) {
        service.delete(taskId, actor(jwt), version);
    }

    private static Long actor(Jwt jwt) { return Long.valueOf(jwt.getSubject()); }
}
