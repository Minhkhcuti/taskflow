package com.taskflow.planning;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class PlanningController {
    private final PlanningService service;
    public PlanningController(PlanningService service){this.service=service;}
    public record MilestoneInput(@NotBlank @Size(max=120) String title,@Size(max=500) String description,@NotNull LocalDate dueDate,@PositiveOrZero Long version){}
    public record Assignment(@Positive Long expectedId,@Positive Long milestoneId){}
    private long actor(Jwt jwt){return Long.parseLong(jwt.getSubject());}
    @GetMapping("/projects/{id}/planning")
    public ResponseEntity<PlanningService.Plan> plan(@PathVariable long id,@AuthenticationPrincipal Jwt jwt){
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.plan(id,actor(jwt)));
    }
    @PutMapping("/tasks/{id}/dependencies/{predecessor}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void add(@PathVariable long id,@PathVariable long predecessor,@AuthenticationPrincipal Jwt jwt){service.link(id,predecessor,actor(jwt),true);}
    @DeleteMapping("/tasks/{id}/dependencies/{predecessor}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@PathVariable long id,@PathVariable long predecessor,@AuthenticationPrincipal Jwt jwt){service.link(id,predecessor,actor(jwt),false);}
    @PostMapping("/projects/{id}/milestones") @ResponseStatus(HttpStatus.CREATED)
    public PlanningService.Milestone create(@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody MilestoneInput b){return service.create(id,actor(jwt),b.title(),b.description(),b.dueDate());}
    @PutMapping("/projects/{id}/milestones/{mid}")
    public PlanningService.Milestone update(@PathVariable long id,@PathVariable long mid,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody MilestoneInput b){return service.update(id,mid,actor(jwt),b.title(),b.description(),b.dueDate(),b.version());}
    @DeleteMapping("/projects/{id}/milestones/{mid}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long id,@PathVariable long mid,@AuthenticationPrincipal Jwt jwt,@RequestParam long version){service.delete(id,mid,actor(jwt),version);}
    @PutMapping("/tasks/{id}/milestone") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void assign(@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Assignment b){service.assign(id,actor(jwt),b.expectedId(),b.milestoneId());}
}
