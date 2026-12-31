package com.taskflow.files;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/files")
public class ProjectFilesController {
    private final AttachmentService service;
    public ProjectFilesController(AttachmentService service){this.service=service;}
    @GetMapping
    public AttachmentService.ProjectFiles list(@PathVariable long projectId,@AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue="") String q,@RequestParam(defaultValue="0") int page,
            @RequestParam(defaultValue="30") int size) {
        return service.projectFiles(projectId,Long.parseLong(jwt.getSubject()),q,page,size);
    }
}
