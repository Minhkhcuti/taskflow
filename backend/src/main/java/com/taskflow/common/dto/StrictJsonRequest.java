package com.taskflow.common.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;

public interface StrictJsonRequest {
    @JsonAnySetter
    default void rejectUnknown(String property, Object value) {
        throw new IllegalArgumentException("Unsupported request property: " + property);
    }
}
