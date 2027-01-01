package com.taskflow.task.repository;

import com.taskflow.task.dto.TaskFilter;
import com.taskflow.organization.TaskLabelLink;
import com.taskflow.task.entity.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.*;
import org.springframework.stereotype.Repository;
import java.util.*;

@Repository
public class TaskSearchRepository {
    private final EntityManager em;

    public TaskSearchRepository(EntityManager em) { this.em = em; }

    public record Result(List<Task> items, long total) {}

    public Result search(Long projectId, TaskFilter filter) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Task> query = cb.createQuery(Task.class);
        Root<Task> t = query.from(Task.class);
        query.select(t).where(predicates(cb, query, t, projectId, filter));
        List<Order> orders = new ArrayList<>();
        Expression<?> key;
        if ("priority".equals(filter.sortBy())) {
            key = cb.<Integer>selectCase()
                    .when(cb.equal(t.get("priority"), TaskPriority.URGENT), 4)
                    .when(cb.equal(t.get("priority"), TaskPriority.HIGH), 3)
                    .when(cb.equal(t.get("priority"), TaskPriority.MEDIUM), 2)
                    .otherwise(1);
        } else {
            key = t.get(filter.sortBy());
            if ("dueDate".equals(filter.sortBy())) {
                // Undated tasks always go last, regardless of direction.
                orders.add(cb.asc(cb.<Integer>selectCase().when(cb.isNull(key), 1).otherwise(0)));
            }
        }
        orders.add("asc".equals(filter.direction()) ? cb.asc(key) : cb.desc(key));
        orders.add(cb.asc(t.get("id")));
        query.orderBy(orders);

        CriteriaQuery<Long> count = cb.createQuery(Long.class);
        Root<Task> ct = count.from(Task.class);
        count.select(cb.count(ct)).where(predicates(cb, count, ct, projectId, filter));

        long total = em.createQuery(count).getSingleResult();
        List<Task> rows = em.createQuery(query).setFirstResult(filter.page() * filter.size())
                .setMaxResults(filter.size()).getResultList();
        return new Result(rows, total);
    }

    private Predicate[] predicates(CriteriaBuilder cb, AbstractQuery<?> query, Root<Task> t, Long projectId, TaskFilter f) {
        List<Predicate> result = new ArrayList<>();
        result.add(cb.equal(t.get("projectId"), projectId));
        result.add(cb.isNull(t.get("deletedAt")));
        if (!f.q().isEmpty()) {
            Expression<String> term = cb.lower(cb.literal(f.q()));
            result.add(cb.or(cb.gt(cb.locate(cb.lower(t.<String>get("title")), term), 0),
                    cb.gt(cb.locate(cb.lower(cb.coalesce(t.<String>get("description"), "")), term), 0)));
        }
        if (f.status() != null) result.add(cb.equal(t.get("status"), f.status()));
        if (f.priority() != null) result.add(cb.equal(t.get("priority"), f.priority()));
        if (f.assigneeId() != null) result.add(cb.equal(t.get("assigneeId"), f.assigneeId()));
        if (f.unassigned()) result.add(cb.isNull(t.get("assigneeId")));
        if (f.labelId() != null) {
            Subquery<Long> linked = query.subquery(Long.class);
            Root<TaskLabelLink> l = linked.from(TaskLabelLink.class);
            linked.select(l.get("id")).where(cb.equal(l.get("taskId"), t.get("id")),
                    cb.equal(l.get("projectId"), projectId), cb.equal(l.get("labelId"), f.labelId()));
            result.add(cb.exists(linked));
        }
        return result.toArray(Predicate[]::new);
    }
}
