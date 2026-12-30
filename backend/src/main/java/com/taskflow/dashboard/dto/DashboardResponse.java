package com.taskflow.dashboard.dto;

import com.taskflow.task.entity.TaskStatus;
import java.math.BigDecimal;
import java.util.Map;

public record DashboardResponse(
        Long workspaceId, long workspaces, long activeWorkspaces, long projects, long activeProjects,
        long totalTasks, long completedTasks, BigDecimal progressPercent,
        long myOpenTasks, long overdueTasks, Map<TaskStatus, Long> tasksByStatus
) {}
