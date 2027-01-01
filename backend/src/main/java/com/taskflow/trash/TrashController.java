package com.taskflow.trash;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/projects/{pid}/trash")
public class TrashController {
    private final TrashService service;
    public TrashController(TrashService service){this.service=service;}
    private long actor(Jwt jwt){return Long.parseLong(jwt.getSubject());}
    @GetMapping
    public ResponseEntity<TrashService.Page> list(@PathVariable long pid,@AuthenticationPrincipal Jwt jwt,
        @RequestParam(defaultValue="") String q,@RequestParam(defaultValue="false") boolean expiredOnly,
        @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.list(pid,actor(jwt),q,expiredOnly,page,size));
    }
    @PostMapping("/{tid}/restore") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void restore(@PathVariable long pid,@PathVariable long tid,@AuthenticationPrincipal Jwt jwt,@RequestParam long version){
        service.restore(pid,tid,actor(jwt),version);
    }
    @DeleteMapping("/{tid}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void purge(@PathVariable long pid,@PathVariable long tid,@AuthenticationPrincipal Jwt jwt,
        @RequestParam long version,@RequestParam(defaultValue="false") boolean confirm){
        if(!confirm)throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST,"Permanent deletion requires confirmation");
        service.purge(pid,tid,actor(jwt),version);
    }
}
