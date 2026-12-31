package com.taskflow.comment.service;

import com.taskflow.comment.dto.*;
import com.taskflow.comment.entity.Comment;
import com.taskflow.comment.repository.CommentRepository;
import com.taskflow.project.service.ProjectAccess;
import com.taskflow.task.service.TaskAccess;
import com.taskflow.user.entity.User;
import com.taskflow.user.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import com.taskflow.notification.NotificationService;
import java.util.stream.Collectors;

@Service
public class CommentService {
    private final CommentRepository comments;
    private final TaskAccess tasks;
    private final ProjectAccess projects;
    private final UserRepository users;
    private final NotificationService notifications;

    public CommentService(CommentRepository comments, TaskAccess tasks, ProjectAccess projects, UserRepository users, NotificationService notifications) {
        this.comments = comments;
        this.tasks = tasks;
        this.projects = projects;
        this.users = users;
        this.notifications = notifications;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<CommentResponse> list(Long taskId, Long actorId) {
        var ctx = tasks.forRead(taskId, actorId);
        var rows = comments.findAllByTaskIdAndDeletedAtIsNullOrderByCreatedAtAscIdAsc(taskId);
        if (rows.isEmpty()) return List.of();
        var names = users.findAllById(rows.stream().map(Comment::getAuthorId).distinct().toList())
                .stream().collect(Collectors.toMap(User::getId, User::getFullName));
        return rows.stream().map(c -> response(c, names.get(c.getAuthorId()), actorId, ctx.project())).toList();
    }

    @Transactional
    public CommentResponse add(Long taskId, Long actorId, CommentRequest request) {
        var ctx = tasks.forWrite(taskId, actorId);
        projects.requireWritable(ctx.project());
        Comment c = comments.saveAndFlush(new Comment(taskId, actorId, request.content().strip()));
        notifications.taskActivity(ctx.task(), ctx.project().project().getWorkspaceId(), actorId, "TASK_COMMENTED", null);
        return response(c, name(actorId), actorId, ctx.project());
    }

    @Transactional
    public CommentResponse edit(Long taskId, Long commentId, Long actorId, CommentRequest request) {
        var ctx = tasks.forWrite(taskId, actorId);
        projects.requireWritable(ctx.project());
        Comment c = find(taskId, commentId);
        if (!c.getAuthorId().equals(actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the comment author can edit it");
        }
        c.edit(request.content().strip());
        comments.flush();
        return response(c, name(actorId), actorId, ctx.project());
    }

    @Transactional
    public void delete(Long taskId, Long commentId, Long actorId) {
        var ctx = tasks.forWrite(taskId, actorId);
        projects.requireWritable(ctx.project());
        Comment c = find(taskId, commentId);
        if (!c.getAuthorId().equals(actorId) && !tasks.isAdministrator(ctx.project())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You cannot delete this comment");
        }
        c.softDelete();
        comments.flush();
    }

    private Comment find(Long taskId, Long commentId) {
        return comments.findByIdAndTaskIdAndDeletedAtIsNull(commentId, taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Comment not found"));
    }

    private String name(Long userId) { return users.findById(userId).orElseThrow().getFullName(); }

    private CommentResponse response(Comment c, String name, Long actorId, ProjectAccess.Context ctx) {
        boolean own = c.getAuthorId().equals(actorId);
        boolean writable = tasks.writable(ctx);
        return new CommentResponse(c.getId(), c.getTaskId(), c.getAuthorId(), name,
                c.getContent(), c.getCreatedAt(), c.getUpdatedAt(),
                writable && own, writable && (own || tasks.isAdministrator(ctx)));
    }
}
