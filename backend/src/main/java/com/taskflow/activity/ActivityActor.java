package com.taskflow.activity;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Component
public class ActivityActor {
    private final JdbcTemplate db;
    public ActivityActor(JdbcTemplate db) { this.db = db; }

    public void bind(Long actorId) {
        if (!TransactionSynchronizationManager.isActualTransactionActive() ||
            TransactionSynchronizationManager.isCurrentTransactionReadOnly())
            throw new IllegalStateException("Audit identity requires a write transaction");
        db.queryForObject("SELECT set_config('taskflow.audit_actor', ?, true)",String.class,actorId.toString());
    }

    public void reorder(long workspaceId,long projectId,long taskId,int before,int after) {
        if (before==after) return;
        db.query("SELECT tf_audit_emit(?,?,?,'TASK','REORDERED','POSITION',?,?)",
            (rs,row)->0,workspaceId,projectId,taskId,Integer.toString(before+1),Integer.toString(after+1));
    }
}
