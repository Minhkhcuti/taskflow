package com.taskflow.task.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;

// Reject protected and unknown properties even if global JSON configuration ignores them.
public interface StrictTaskRequest {
    @JsonAnySetter
    default void rejectUnknown(String property, Object value) {
        throw new IllegalArgumentException("Unsupported task request property: " + property);
    }
}
