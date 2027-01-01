package com.taskflow.recurring;

import com.taskflow.task.entity.TaskPriority;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.time.LocalTime;

@RestController
@RequestMapping("/api/v1/projects/{pid}/recurring")
public class RecurringController {
    private final RecurringService service;
    public RecurringController(RecurringService service){this.service=service;}
    public record Input(@NotBlank @Size(max=200) String title,@Size(max=10000) String description,
        @NotNull TaskPriority priority,@Positive Long assigneeId,@NotNull RecurringService.Cadence cadence,
        @NotNull @Min(1) @Max(30) Integer intervalCount,@NotNull LocalDate anchorDate,@NotNull LocalTime runTime,
        @Min(0) @Max(365) Integer dueAfterDays,@NotNull Boolean enabled,@PositiveOrZero Long version){}
    private long actor(Jwt jwt){return Long.parseLong(jwt.getSubject());}
    @GetMapping
    public ResponseEntity<RecurringService.Page> list(@PathVariable long pid,@AuthenticationPrincipal Jwt jwt,
        @RequestParam(required=false) @Positive Long before){
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.list(pid,actor(jwt),before));
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public RecurringService.Rule create(@PathVariable long pid,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Input in){
        return service.save(pid,null,actor(jwt),in);
    }
    @PutMapping("/{id}")
    public RecurringService.Rule update(@PathVariable long pid,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Input in){
        return service.save(pid,id,actor(jwt),in);
    }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long pid,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@RequestParam long version){
        service.delete(pid,id,actor(jwt),version);
    }
}
