package com.taskflow.organization;

import jakarta.persistence.*;

/** Read mapping for the task-list Criteria API. Mutations use the organization service. */
@Entity
@Table(name = "task_label_links")
public class TaskLabelLink {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "project_id", nullable = false)
    private Long projectId;
    @Column(name = "task_id", nullable = false)
    private Long taskId;
    @Column(name = "label_id", nullable = false)
    private Long labelId;
    protected TaskLabelLink() {}
}
