package com.taskflow.task.service;

import com.taskflow.task.entity.*;
import com.taskflow.task.repository.TaskRepository;
import org.springframework.stereotype.Component;
import java.util.List;

@Component
public class TaskOrdering {
    private final TaskRepository tasks;

    public TaskOrdering(TaskRepository tasks) { this.tasks = tasks; }

    // All calls require workspace + project write locks. Only active tasks count.
    public long appendPosition(Long projectId, TaskStatus status) {
        return compact(column(projectId, status), null);
    }

    public void changeStatus(Task task, TaskStatus target) {
        if (task.getStatus() == target) return;
        List<Task> source = column(task.getProjectId(), task.getStatus());
        List<Task> destination = column(task.getProjectId(), target);
        compact(source, task.getId());
        long position = compact(destination, null);
        task.move(target, position);
    }

    public void compactAfterRemoval(Task task) {
        compact(column(task.getProjectId(), task.getStatus()), task.getId());
    }

    private List<Task> column(Long projectId, TaskStatus status) {
        return tasks.findAllByProjectIdAndStatusAndDeletedAtIsNullOrderByPositionAscIdAsc(projectId, status);
    }

    private long compact(List<Task> rows, Long excluded) {
        long position = 0;
        for (Task row : rows) {
            if (row.getId().equals(excluded)) continue;
            row.setPosition(position++);
        }
        return position;
    }
}
