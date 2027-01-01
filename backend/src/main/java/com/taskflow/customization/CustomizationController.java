package com.taskflow.customization;

import com.taskflow.project.dto.ProjectRequest;
import com.taskflow.project.dto.ProjectResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class CustomizationController {
    private final CustomFieldService fields;
    private final ProjectTemplateService templates;
    public CustomizationController(CustomFieldService fields,ProjectTemplateService templates){this.fields=fields;this.templates=templates;}
    public record CreateField(@NotBlank @Size(max=60) String name,@NotNull CustomFieldService.Kind kind,@Size(max=20) List<String> options){}
    public record Rename(@NotBlank @Size(max=60) String name,@NotNull @PositiveOrZero Long version){}
    public record SetValue(@Size(max=1000) String value,@NotNull @PositiveOrZero Long version){}
    public record SaveTemplate(@NotBlank @Size(max=100) String name){}
    private long actor(Jwt jwt){return Long.parseLong(jwt.getSubject());}
    @GetMapping("/projects/{pid}/custom-fields")
    public ResponseEntity<CustomFieldService.DefinitionList> definitions(@PathVariable long pid,@AuthenticationPrincipal Jwt jwt){
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(fields.project(pid,actor(jwt)));
    }
    @PostMapping("/projects/{pid}/custom-fields") @ResponseStatus(HttpStatus.CREATED)
    public CustomFieldService.Field create(@PathVariable long pid,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody CreateField input){
        return fields.create(pid,actor(jwt),input.name(),input.kind(),input.options());
    }
    @PutMapping("/projects/{pid}/custom-fields/{id}")
    public CustomFieldService.Field rename(@PathVariable long pid,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Rename input){
        return fields.rename(pid,actor(jwt),id,input.name(),input.version());
    }
    @DeleteMapping("/projects/{pid}/custom-fields/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long pid,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@RequestParam long version){
        fields.delete(pid,actor(jwt),id,version);
    }
    @GetMapping("/tasks/{tid}/custom-fields")
    public ResponseEntity<CustomFieldService.TaskFields> values(@PathVariable long tid,@AuthenticationPrincipal Jwt jwt){
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(fields.task(tid,actor(jwt)));
    }
    @PutMapping("/tasks/{tid}/custom-fields/{id}")
    public CustomFieldService.Value value(@PathVariable long tid,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody SetValue input){
        return fields.setValue(tid,actor(jwt),id,input.value(),input.version());
    }
    @GetMapping("/workspaces/{wid}/project-templates")
    public ResponseEntity<List<ProjectTemplateService.Template>> templates(@PathVariable long wid,@AuthenticationPrincipal Jwt jwt){
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(templates.list(wid,actor(jwt)));
    }
    @PostMapping("/projects/{pid}/project-templates") @ResponseStatus(HttpStatus.CREATED)
    public ProjectTemplateService.Template save(@PathVariable long pid,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody SaveTemplate input){
        return templates.save(pid,actor(jwt),input.name());
    }
    @PostMapping("/workspaces/{wid}/project-templates/{id}/instantiate") @ResponseStatus(HttpStatus.CREATED)
    public ProjectResponse instantiate(@PathVariable long wid,@PathVariable long id,@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody ProjectRequest input){
        return templates.instantiate(wid,id,actor(jwt),input);
    }
    @DeleteMapping("/workspaces/{wid}/project-templates/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@PathVariable long wid,@PathVariable long id,@AuthenticationPrincipal Jwt jwt){
        templates.delete(wid,id,actor(jwt));
    }
}
