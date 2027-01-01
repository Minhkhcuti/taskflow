package com.taskflow.organization;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class OrganizationController {
    private final OrganizationService service;
    public OrganizationController(OrganizationService service) { this.service = service; }

    public record LabelInput(@NotBlank @Size(max=40) String name, @NotBlank String color, @PositiveOrZero Long version) {}
    public record SubtaskInput(@NotBlank @Size(max=200) String title, Boolean done, @PositiveOrZero Long version) {}
    private static long actor(Jwt jwt) { return Long.parseLong(jwt.getSubject()); }

    @GetMapping("/projects/{projectId}/organization")
    public OrganizationService.ProjectSummary project(@PathVariable long projectId, @AuthenticationPrincipal Jwt jwt) {
        return service.project(projectId, actor(jwt));
    }
    @PostMapping("/projects/{projectId}/labels")
    @ResponseStatus(HttpStatus.CREATED)
    public OrganizationService.Label createLabel(@PathVariable long projectId, @AuthenticationPrincipal Jwt jwt,
                                                  @Valid @RequestBody LabelInput body) {
        return service.createLabel(projectId, actor(jwt), body.name(), body.color());
    }
    @PutMapping("/projects/{projectId}/labels/{id}")
    public OrganizationService.Label editLabel(@PathVariable long projectId, @PathVariable long id,
                                                @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody LabelInput body) {
        return service.editLabel(projectId, id, actor(jwt), body.name(), body.color(), body.version());
    }
    @DeleteMapping("/projects/{projectId}/labels/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteLabel(@PathVariable long projectId, @PathVariable long id,
                            @AuthenticationPrincipal Jwt jwt, @RequestParam long version) {
        service.deleteLabel(projectId, id, actor(jwt), version);
    }
    @GetMapping("/tasks/{taskId}/organization")
    public OrganizationService.TaskOrganization task(@PathVariable long taskId, @AuthenticationPrincipal Jwt jwt) {
        return service.task(taskId, actor(jwt));
    }
    @PutMapping("/tasks/{taskId}/labels/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void addLabel(@PathVariable long taskId, @PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        service.link(taskId, id, actor(jwt), true);
    }
    @DeleteMapping("/tasks/{taskId}/labels/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeLabel(@PathVariable long taskId, @PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        service.link(taskId, id, actor(jwt), false);
    }
    @PostMapping("/tasks/{taskId}/subtasks")
    @ResponseStatus(HttpStatus.CREATED)
    public OrganizationService.Subtask createSubtask(@PathVariable long taskId, @AuthenticationPrincipal Jwt jwt,
                                                      @Valid @RequestBody SubtaskInput body) {
        return service.createSubtask(taskId, actor(jwt), body.title());
    }
    @PutMapping("/tasks/{taskId}/subtasks/{id}")
    public OrganizationService.Subtask updateSubtask(@PathVariable long taskId, @PathVariable long id,
                                                      @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody SubtaskInput body) {
        return service.editSubtask(taskId, id, actor(jwt), body.title(), body.done(), body.version());
    }
    @DeleteMapping("/tasks/{taskId}/subtasks/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteSubtask(@PathVariable long taskId, @PathVariable long id,
                              @AuthenticationPrincipal Jwt jwt, @RequestParam long version) {
        service.deleteSubtask(taskId, id, actor(jwt), version);
    }
}
