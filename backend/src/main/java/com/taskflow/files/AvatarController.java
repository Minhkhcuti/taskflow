package com.taskflow.files;

import com.taskflow.user.dto.ProfileResponse;
import com.taskflow.user.repository.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/users")
public class AvatarController {
    private final JdbcTemplate db;
    private final UserRepository users;
    public AvatarController(JdbcTemplate db,UserRepository users){this.db=db;this.users=users;}

    @PutMapping(value="/me/avatar",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ProfileResponse upload(@AuthenticationPrincipal Jwt jwt,@RequestParam("file") MultipartFile file) {
        var user=users.findForUpdate(actor(jwt)).orElseThrow(AvatarController::notFound);
        if(!user.isEnabled()) throw notFound();
        byte[] data=FileValidation.avatar(file);
        db.update("INSERT INTO user_avatars(user_id,content) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET content=excluded.content",user.getId(),data);
        user.setAvatarRevision(UUID.randomUUID().toString());
        users.flush();
        return ProfileResponse.from(user);
    }
    @DeleteMapping("/me/avatar")
    @Transactional
    public ProfileResponse remove(@AuthenticationPrincipal Jwt jwt) {
        var user=users.findForUpdate(actor(jwt)).orElseThrow(AvatarController::notFound);
        if(!user.isEnabled()) throw notFound();
        db.update("DELETE FROM user_avatars WHERE user_id=?",user.getId());
        user.setAvatarRevision(null);
        users.flush();
        return ProfileResponse.from(user);
    }
    @GetMapping("/{id}/avatar")
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public ResponseEntity<byte[]> download(@AuthenticationPrincipal Jwt jwt,@PathVariable long id) {
        long actor=actor(jwt);
        var data=db.query("""
            SELECT a.content FROM user_avatars a JOIN users u ON u.id=a.user_id
            WHERE a.user_id=? AND u.enabled AND (?=a.user_id OR EXISTS(
              SELECT 1 FROM workspace_members x JOIN workspace_members y ON y.workspace_id=x.workspace_id
              WHERE x.user_id=? AND y.user_id=a.user_id))
            """,(rs,row)->rs.getBytes(1),id,actor,actor).stream().findFirst().orElseThrow(AvatarController::notFound);
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).cacheControl(CacheControl.noStore())
            .header("X-Content-Type-Options","nosniff").body(data);
    }
    private static long actor(Jwt jwt){return Long.parseLong(jwt.getSubject());}
    private static ResponseStatusException notFound(){return new ResponseStatusException(HttpStatus.NOT_FOUND,"Avatar not found");}
}
