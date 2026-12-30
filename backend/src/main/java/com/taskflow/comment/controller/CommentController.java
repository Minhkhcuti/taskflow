package com.taskflow.comment.controller;

import com.taskflow.comment.dto.*;
import com.taskflow.comment.service.CommentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/v1/tasks/{taskId}/comments")
public class CommentController {
    private final CommentService service;

    public CommentController(CommentService service) { this.service = service; }

    @GetMapping
    public List<CommentResponse> list(@AuthenticationPrincipal Jwt jwt, @PathVariable Long taskId) {
        return service.list(taskId, Long.valueOf(jwt.getSubject()));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CommentResponse add(@AuthenticationPrincipal Jwt jwt, @PathVariable Long taskId,
                               @Valid @RequestBody CommentRequest request) {
        return service.add(taskId, Long.valueOf(jwt.getSubject()), request);
    }

    @PutMapping("/{commentId}")
    public CommentResponse edit(@AuthenticationPrincipal Jwt jwt, @PathVariable Long taskId,
                                @PathVariable Long commentId, @Valid @RequestBody CommentRequest request) {
        return service.edit(taskId, commentId, Long.valueOf(jwt.getSubject()), request);
    }

    @DeleteMapping("/{commentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable Long taskId, @PathVariable Long commentId) {
        service.delete(taskId, commentId, Long.valueOf(jwt.getSubject()));
    }
}
