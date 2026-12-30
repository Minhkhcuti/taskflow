package com.taskflow.board.dto;

import com.taskflow.task.dto.TaskResponse;
import com.taskflow.task.entity.TaskStatus;
import java.util.List;

public record BoardResponse(Long projectId, boolean readOnly, String revision, List<Column> columns) {
    public record Column(TaskStatus status, List<TaskResponse> tasks) {}
}
