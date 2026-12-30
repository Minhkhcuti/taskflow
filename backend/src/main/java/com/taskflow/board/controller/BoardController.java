package com.taskflow.board.controller;

import com.taskflow.board.dto.*;
import com.taskflow.board.service.BoardService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/board")
public class BoardController {
    private final BoardService service;

    public BoardController(BoardService service) { this.service = service; }

    @GetMapping
    public BoardResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId) {
        return service.get(projectId, Long.valueOf(jwt.getSubject()));
    }

    @PostMapping("/move")
    public BoardResponse move(@AuthenticationPrincipal Jwt jwt, @PathVariable Long projectId,
                              @Valid @RequestBody MoveTaskRequest request) {
        return service.move(projectId, Long.valueOf(jwt.getSubject()), request);
    }
}
