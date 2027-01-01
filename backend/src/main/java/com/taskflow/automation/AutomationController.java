package com.taskflow.automation;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/projects/{pid}/automation")
public class AutomationController {
    private final AutomationService service;
    public AutomationController(AutomationService service){this.service=service;}
    public record Input(@NotBlank @Size(max=100) String name,@NotNull AutomationService.Trigger trigger,
        AutomationService.Status conditionStatus,AutomationService.Priority conditionPriority,
        @NotNull AutomationService.Action action,@Positive Long targetUserId,AutomationService.Priority targetPriority,
        @NotNull Boolean enabled,@PositiveOrZero Long version){}
    private long actor(Jwt jwt){return Long.parseLong(jwt.getSubject());}
    @GetMapping
    public ResponseEntity<AutomationService.Page> list(@PathVariable long pid,@AuthenticationPrincipal Jwt jwt,@RequestParam(required=false) @Positive Long before){
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.list(pid,actor(jwt),before));
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public AutomationService.Rule create(@PathVariable long pid,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Input input){return service.save(pid,null,actor(jwt),input);}
    @PutMapping("/{id}")
    public AutomationService.Rule update(@PathVariable long pid,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Input input){return service.save(pid,id,actor(jwt),input);}
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long pid,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@RequestParam long version){service.delete(pid,id,actor(jwt),version);}
}
