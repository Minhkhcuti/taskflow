package com.taskflow.time;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.time.*;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class TimeController {
    private final TimeService service;
    public TimeController(TimeService service){this.service=service;}
    public record EstimateInput(Integer minutes,Long version){}
    public record EntryInput(Instant startedAt,Instant endedAt,String note,Long version){}
    private long actor(Jwt jwt){return Long.parseLong(jwt.getSubject());}
    private <T> ResponseEntity<T> response(T data){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(data);}
    @GetMapping("/time/active")
    public ResponseEntity<TimeService.ActiveState> active(@AuthenticationPrincipal Jwt jwt){return response(service.active(actor(jwt)));}
    @PostMapping("/tasks/{id}/timer/start") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void start(@PathVariable long id,@AuthenticationPrincipal Jwt jwt){service.start(id,actor(jwt));}
    @PostMapping("/time/stop/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void stop(@PathVariable long id,@AuthenticationPrincipal Jwt jwt){service.stop(id,actor(jwt));}
    @GetMapping("/tasks/{id}/time")
    public ResponseEntity<TimeService.TaskTime> task(@PathVariable long id,@AuthenticationPrincipal Jwt jwt){return response(service.task(id,actor(jwt)));}
    @PutMapping("/tasks/{id}/time-estimate")
    public TimeService.Estimate estimate(@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@RequestBody EstimateInput b){return service.estimate(id,actor(jwt),b.minutes(),b.version());}
    @PostMapping("/tasks/{task}/time-entries") @ResponseStatus(HttpStatus.CREATED)
    public TimeService.Entry create(@PathVariable long task,@AuthenticationPrincipal Jwt jwt,@RequestBody EntryInput b){return service.create(task,actor(jwt),b.startedAt(),b.endedAt(),b.note());}
    @PutMapping("/tasks/{task}/time-entries/{id}")
    public TimeService.Entry update(@PathVariable long task,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@RequestBody EntryInput b){return service.update(task,id,actor(jwt),b.startedAt(),b.endedAt(),b.note(),b.version());}
    @DeleteMapping("/tasks/{task}/time-entries/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long task,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@RequestParam long version){service.delete(task,id,actor(jwt),version);}
    @GetMapping("/workspaces/{id}/time-summary")
    public ResponseEntity<TimeService.Summary> summary(@PathVariable long id,@AuthenticationPrincipal Jwt jwt,
        @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate to){return response(service.summary(id,actor(jwt),from,to));}
    @GetMapping("/workspaces/{id}/timesheet")
    public ResponseEntity<TimeService.Sheet> sheet(@PathVariable long id,@AuthenticationPrincipal Jwt jwt,
        @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(required=false) Long projectId,@RequestParam(required=false) List<Long> memberIds,
        @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="30") int size){
        return response(service.sheet(id,actor(jwt),from,to,projectId,memberIds,page,size));
    }
}
