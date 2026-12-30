package com.taskflow.project.dto;

import java.math.BigDecimal;
import java.math.RoundingMode;

public record ProjectProgressResponse(Long projectId, long totalTasks, long completedTasks,
                                      BigDecimal progressPercent) {
    public static ProjectProgressResponse of(Long projectId, long total, long completed) {
        BigDecimal percent = total == 0 ? BigDecimal.ZERO :
                BigDecimal.valueOf(completed).multiply(BigDecimal.valueOf(100))
                        .divide(BigDecimal.valueOf(total), 2, RoundingMode.HALF_UP);
        return new ProjectProgressResponse(projectId, total, completed, percent);
    }
}
