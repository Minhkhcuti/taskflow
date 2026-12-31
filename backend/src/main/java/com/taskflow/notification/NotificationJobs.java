package com.taskflow.notification;

import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@EnableScheduling
public class NotificationJobs {
    private final NotificationService notifications;
    public NotificationJobs(NotificationService notifications) { this.notifications=notifications; }

    @Scheduled(initialDelayString = "${taskflow.notifications.reminder-initial-delay-ms:10000}",
               fixedDelayString = "${taskflow.notifications.reminder-interval-ms:300000}")
    public void reminders() { notifications.reminders(); }
}
