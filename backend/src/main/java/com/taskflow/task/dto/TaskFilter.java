package com.taskflow.task.dto;

import com.taskflow.task.entity.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.Set;

public record TaskFilter(String q, TaskStatus status, TaskPriority priority, Long assigneeId,
                         boolean unassigned, int page, int size, String sortBy, String direction, Long labelId) {
    private static final Set<String> SORTS = Set.of("createdAt", "updatedAt", "dueDate", "priority");

    public TaskFilter {
        q = q == null ? "" : q.strip();
        if ((labelId != null && labelId <= 0) || q.length() > 200 || (assigneeId != null && assigneeId <= 0)
                || (unassigned && assigneeId != null) || page < 0 || size < 1 || size > 100
                || (long) page * size > Integer.MAX_VALUE || !SORTS.contains(sortBy)
                || !Set.of("asc", "desc").contains(direction)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid task filter or pagination");
        }
    }
}
