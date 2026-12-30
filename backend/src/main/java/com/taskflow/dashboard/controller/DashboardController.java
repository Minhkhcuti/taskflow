package com.taskflow.dashboard.controller;

import com.taskflow.dashboard.dto.DashboardResponse;
import com.taskflow.dashboard.service.DashboardService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/dashboard")
public class DashboardController {
    private final DashboardService service;

    public DashboardController(DashboardService service) { this.service = service; }

    @GetMapping
    public DashboardResponse get(@AuthenticationPrincipal Jwt jwt, @RequestParam(required = false) Long workspaceId) {
        return service.get(Long.valueOf(jwt.getSubject()), workspaceId);
    }
}
